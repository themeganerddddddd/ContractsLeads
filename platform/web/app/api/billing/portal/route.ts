import { currentUser, ensureDatabaseUser } from "@/lib/auth-user";
import {
  billingEnabled,
  developmentMockEnabled,
  publicAppUrl,
} from "@/lib/config";
import { query } from "@/lib/db";
import { stripeClient } from "@/lib/stripe";

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user)
    return Response.json({ error: "Sign in required" }, { status: 401 });
  const origin = publicAppUrl();
  if (request.headers.get("origin") !== origin)
    return Response.json({ error: "Invalid origin" }, { status: 403 });
  if (!billingEnabled() && !developmentMockEnabled("DEV_STRIPE"))
    return Response.json({ error: "Billing is not enabled" }, { status: 503 });
  const stripe = stripeClient();
  if (!stripe && developmentMockEnabled("DEV_STRIPE"))
    return Response.json({ url: `${origin}/pricing?mock_portal=true` });
  if (!stripe)
    return Response.json(
      { error: "Stripe is not configured" },
      { status: 503 },
    );
  const id = await ensureDatabaseUser(user);
  try {
    const live = process.env.STRIPE_MODE === "live";
    const [mapped] = await query<{ customer_id: string }>(
      "SELECT customer_id FROM stripe_customers WHERE user_id = $1 AND livemode = $2",
      [id, live],
    );
    const [legacy] = !mapped && live ? await query<{ customer_id: string }>(
      `SELECT provider_customer_id AS customer_id FROM subscriptions WHERE user_id = $1 AND provider = 'stripe'
       AND provider_customer_id IS NOT NULL ORDER BY updated_at DESC LIMIT 1`,
      [id],
    ) : [];
    const customer = mapped?.customer_id ?? legacy?.customer_id;
    if (!customer) return Response.json({ error: "No Stripe customer found" }, { status: 404 });
    const configuration = process.env.STRIPE_PORTAL_CONFIGURATION_ID?.trim();
    const session = await stripe.billingPortal.sessions.create({ customer, configuration, return_url: `${origin}/account` });
    return Response.json({ url: session.url }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Subscription management is temporarily unavailable" }, { status: 503 });
  }
}
