import type Stripe from "stripe";
import { withTransaction } from "@/lib/db";
import { planForStripePrice, stripeClient } from "@/lib/stripe";

function subscriptionId(event: Stripe.Event): string | null {
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      return event.data.object.id;
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.async_payment_failed":
    case "invoice.paid":
    case "invoice.payment_failed": {
      const object = event.data.object;
      const subscription = "mode" in object
        ? object.subscription
        : object.parent?.subscription_details?.subscription ??
          (object as typeof object & { subscription?: string | Stripe.Subscription }).subscription;
      return typeof subscription === "string" ? subscription : subscription?.id ?? null;
    }
    default:
      return null;
  }
}

export async function POST(request: Request) {
  const stripe = stripeClient();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return Response.json({ error: "Billing disabled" }, { status: 503 });
  const signature = request.headers.get("stripe-signature");
  let event: Stripe.Event;
  try {
    if (!signature) throw new Error("Missing signature");
    event = stripe.webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }
  const live = process.env.STRIPE_MODE === "live";
  if (event.livemode !== live) return Response.json({ error: "Unexpected Stripe mode" }, { status: 400 });
  const id = subscriptionId(event);
  if (!id) return Response.json({ received: true, processed: false });

  try {
    const processed = await withTransaction(async (db) => {
      const inserted = await db.query(
        "INSERT INTO stripe_events (id, event_type) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id",
        [event.id, event.type],
      );
      if (!inserted.rowCount) return false;

      // Stripe can deliver events out of order. Serialize updates and fetch the current state.
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [id]);
      const subscription = await stripe.subscriptions.retrieve(id);
      if (subscription.livemode !== live) return false;
      const customer = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
      const provider = live ? "stripe" : "stripe_test";
      const owner = await db.query<{ user_id: string }>(
        `SELECT user_id FROM stripe_customers WHERE customer_id = $1 AND livemode = $2
         UNION SELECT user_id FROM subscriptions
         WHERE provider = $3 AND provider_subscription_id = $4 AND provider_customer_id = $1`,
        [customer, live, provider, id],
      );
      if (owner.rows.length !== 1) return false;
      const item = subscription.items.data.length === 1 && !subscription.items.has_more
        ? subscription.items.data[0]
        : undefined;
      const plan = item?.quantity === 1 && item.current_period_end ? planForStripePrice(item.price.id) : "free";
      const applied = await db.query(
        `INSERT INTO subscriptions (user_id, provider, provider_customer_id, provider_subscription_id, plan, status, period_start, period_end)
         VALUES ($1, $2, $3, $4, $5, $6, to_timestamp($7), to_timestamp($8))
         ON CONFLICT (provider, provider_subscription_id) DO UPDATE SET
           plan = EXCLUDED.plan, status = EXCLUDED.status, period_start = EXCLUDED.period_start, period_end = EXCLUDED.period_end
         WHERE subscriptions.user_id = EXCLUDED.user_id AND subscriptions.provider_customer_id = EXCLUDED.provider_customer_id
         RETURNING id`,
        [owner.rows[0].user_id, provider, customer, id, plan,
          subscription.status, item?.current_period_start ?? null, item?.current_period_end ?? null],
      );
      return Boolean(applied.rowCount);
    });
    return Response.json({ received: true, processed });
  } catch {
    console.error("Stripe subscription reconciliation failed");
    return Response.json({ error: "Subscription reconciliation failed" }, { status: 503 });
  }
}
