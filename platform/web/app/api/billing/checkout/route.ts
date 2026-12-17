import { z } from "zod";
import { currentUser, ensureDatabaseUser } from "@/lib/auth-user";
import {
  billingEnabled,
  developmentMockEnabled,
  publicAppUrl,
} from "@/lib/config";
import { stripeClient, stripePrice, validCheckoutPrice } from "@/lib/stripe";
import { withTransaction } from "@/lib/db";

const schema = z.object({
  plan: z.enum(["starter", "local", "pro", "analyst"]).transform((plan) => plan === "starter" ? "local" : plan),
  billing: z.enum(["monthly", "annual"]).default("monthly"),
});

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ error: "Invalid plan" }, { status: 400 });
  if (parsed.data.plan === "analyst" && parsed.data.billing === "annual")
    return Response.json({ error: "Analyst is monthly only" }, { status: 400 });
  const user = await currentUser();
  if (!user)
    return Response.json({ error: "Sign in required" }, { status: 401 });
  const origin = publicAppUrl();
  if (request.headers.get("origin") !== origin)
    return Response.json({ error: "Invalid origin" }, { status: 403 });
  if (!billingEnabled() && !developmentMockEnabled("DEV_STRIPE")) {
    return Response.json({ error: "Billing is not enabled" }, { status: 503 });
  }
  const stripe = stripeClient();
  if (!stripe && developmentMockEnabled("DEV_STRIPE"))
    return Response.json({
      url: `${origin}/pricing?mock_checkout=${parsed.data.plan}`,
    });
  const price = stripePrice(parsed.data.plan, parsed.data.billing);
  if (!stripe || !price)
    return Response.json(
      { error: "Stripe is not configured" },
      { status: 503 },
    );
  const userId = await ensureDatabaseUser(user);
  const live = process.env.STRIPE_MODE === "live";
  try {
    const configuredPrice = await stripe.prices.retrieve(price);
    if (configuredPrice.livemode !== live || !validCheckoutPrice(configuredPrice, parsed.data.plan, parsed.data.billing)) {
      return Response.json({ error: "The selected price is unavailable" }, { status: 503 });
    }
    return await withTransaction(async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`stripe-checkout:${userId}`]);
      if (!(await db.query("SELECT 1 FROM users WHERE id = $1", [userId])).rowCount) {
        return Response.json({ error: "Sign in required" }, { status: 401 });
      }
      const existing = await db.query<{ customer_id: string }>(
        "SELECT customer_id FROM stripe_customers WHERE user_id = $1 AND livemode = $2",
        [userId, live],
      );
      let customer = existing.rows[0]?.customer_id;
      if (!customer && live) {
        const legacy = await db.query<{ provider_customer_id: string }>(
          `SELECT provider_customer_id FROM subscriptions WHERE user_id = $1 AND provider = 'stripe'
           AND provider_customer_id IS NOT NULL ORDER BY updated_at DESC LIMIT 1`,
          [userId],
        );
        customer = legacy.rows[0]?.provider_customer_id;
      }
      if (!customer) {
        const created = await stripe.customers.create(
          { email: user.email, name: user.name, metadata: { firmquarryUserId: userId } },
          { idempotencyKey: `firmquarry-customer-${userId}` },
        );
        customer = created.id;
      }
      await db.query(
        "INSERT INTO stripe_customers (user_id, livemode, customer_id) VALUES ($1, $2, $3) ON CONFLICT (user_id, livemode) DO NOTHING",
        [userId, live, customer],
      );
      const subscriptions = await stripe.subscriptions.list({ customer, status: "all", limit: 100 });
      if (subscriptions.has_more || subscriptions.data.some(({ status }) => status !== "canceled" && status !== "incomplete_expired")) {
        return Response.json({ error: "Manage your existing subscription from your account." }, { status: 409 });
      }
      const openSessions = await stripe.checkout.sessions.list({ customer, status: "open", limit: 1 });
      const openSession = openSessions.data[0];
      if (openSession?.url && openSession.metadata?.price === price) {
        return Response.json({ url: openSession.url }, { headers: { "Cache-Control": "private, no-store" } });
      }
      if (openSession) {
        return Response.json({ error: "Finish your open checkout or wait for it to expire." }, { status: 409 });
      }
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer,
        allowed_payment_method_types: ["card"],
        expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
        line_items: [{ price, quantity: 1 }],
        success_url: `${origin}/pricing?checkout=success&checkoutPlan=${parsed.data.plan}`,
        cancel_url: `${origin}/pricing?checkout=cancelled&checkoutPlan=${parsed.data.plan}`,
        client_reference_id: userId,
        metadata: { price },
      });
      if (!session.url) throw new Error("Checkout did not return a hosted URL");
      return Response.json({ url: session.url }, { headers: { "Cache-Control": "private, no-store" } });
    });
  } catch {
    return Response.json({ error: "Checkout is temporarily unavailable" }, { status: 503 });
  }
}
