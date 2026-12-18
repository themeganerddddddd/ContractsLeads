import "server-only";
import Stripe from "stripe";
import { billingEnabled, stripeModeMatchesKey, validateRuntimeConfig } from "@/lib/config";

let client: Stripe | undefined;

export function stripeClient(): Stripe | null {
  validateRuntimeConfig();
  if (!billingEnabled()) return null;
  if (!stripeModeMatchesKey()) return null;
  if (!client) client = new Stripe(process.env.STRIPE_SECRET_KEY!, { timeout: 8000, maxNetworkRetries: 1 });
  return client;
}

export function stripePrice(plan: string, billing: string): string | null {
  const internalPlan = plan === "starter" ? "local" : plan;
  const key = `STRIPE_PRICE_${internalPlan.toUpperCase()}_${billing.toUpperCase()}`;
  return process.env[key]?.trim() || null;
}

export function planForStripePrice(priceId?: string): "local" | "pro" | "analyst" | "free" {
  for (const plan of ["local", "pro", "analyst"] as const) {
    if (priceId && (stripePrice(plan, "monthly") === priceId || (plan !== "analyst" && stripePrice(plan, "annual") === priceId))) return plan;
  }
  return "free";
}

const priceAmounts = {
  local: { monthly: 1500, annual: 15000 },
  pro: { monthly: 3900, annual: 39000 },
  analyst: { monthly: 9900, annual: null },
} as const;

export function validCheckoutPrice(
  price: Stripe.Price,
  plan: keyof typeof priceAmounts,
  cadence: "monthly" | "annual",
): boolean {
  const amount = priceAmounts[plan][cadence];
  return amount !== null && price.active && price.currency === "usd" && price.unit_amount === amount && price.billing_scheme === "per_unit"
    && price.recurring?.interval === (cadence === "monthly" ? "month" : "year")
    && price.recurring.interval_count === 1 && price.recurring.usage_type === "licensed";
}
