import "server-only";
import { currentUser, ensureDatabaseUser, type AppUser } from "@/lib/auth-user";
import { developmentPlan } from "@/lib/config";
import { query } from "@/lib/db";
import { normalizePlan, type Plan } from "@/lib/entitlements";

export type ViewerContext = {
  plan: Plan;
  user: AppUser | null;
  userId: string | null;
  subscriptionStatus: string | null;
  hasBillingAccount: boolean;
};

export async function resolveViewer(): Promise<ViewerContext> {
  const configuredDevelopmentPlan = developmentPlan();
  const user = await currentUser();
  if (!user)
    return {
      plan: configuredDevelopmentPlan
        ? normalizePlan(configuredDevelopmentPlan)
        : "free",
      user: null,
      userId: null,
      subscriptionStatus: null,
      hasBillingAccount: false,
    };
  const userId = await ensureDatabaseUser(user);
  if (configuredDevelopmentPlan)
    return {
      plan: normalizePlan(configuredDevelopmentPlan),
      user,
      userId,
      subscriptionStatus: "development",
      hasBillingAccount: false,
    };
  const stripeProvider = process.env.BILLING_ENABLED === "true" && process.env.STRIPE_MODE !== "live"
    ? "stripe_test"
    : "stripe";
  const rows = await query<{
    plan: string;
    status: string;
    entitled: boolean;
    has_billing_account: boolean;
  }>(
    `SELECT plan,status,
       (status IN ('active','trialing') AND (period_end IS NULL OR period_end > now())) AS entitled,
       (provider=$2 AND provider_customer_id IS NOT NULL) AS has_billing_account
     FROM subscriptions WHERE user_id=$1 AND (provider NOT IN ('stripe','stripe_test') OR provider=$2)
     ORDER BY (status IN ('active','trialing') AND (period_end IS NULL OR period_end > now())) DESC,
       updated_at DESC LIMIT 1`,
    [userId, stripeProvider],
  );
  const subscription = rows[0];
  const [stripeCustomer] = process.env.BILLING_ENABLED === "true" ? await query<{ present: boolean }>(
    "SELECT EXISTS (SELECT 1 FROM stripe_customers WHERE user_id=$1 AND livemode=$2) AS present",
    [userId, stripeProvider === "stripe"],
  ) : [];
  return {
    plan: subscription?.entitled ? normalizePlan(subscription.plan) : "free",
    user,
    userId,
    subscriptionStatus: subscription?.status || null,
    hasBillingAccount: subscription?.has_billing_account === true || stripeCustomer?.present === true,
  };
}

export async function resolvePlan(): Promise<Plan> {
  return (await resolveViewer()).plan;
}
