# FirmQuarry Stripe launch readiness

**Production payments are disabled.** The existing Stripe account still needs to be connected and audited. This implementation was exercised with an isolated Neon branch and a temporary Stripe sandbox expiring December 24, 2026. Keep sandbox customers and prices in that environment.

## Catalog and entitlements

| Plan | Monthly | Annual | Access |
| --- | ---: | ---: | --- |
| Free | $0 | $0 | Basic company and location search. 20 results and 30 days of history when billing is enabled. |
| Starter | $15 | $150 | Up to 1,000 results, five years of history, saved searches and weekly alerts. |
| Pro | $39 | $390 | Up to 10,000 results, full supported history, daily alerts, company tracking and 25,000 CSV rows per month. |
| Analyst | $99 | Unavailable | Up to 100,000 results and 250,000 CSV rows per month. |

The account's canonical Neon user ID owns the Stripe customer mapping. Stripe's current subscription status and single recognized recurring price determine the entitlement. Active and trialing subscriptions must be within their recorded period. A failed or ended subscription loses paid access. Portal access remains available to customers with a Stripe mapping so they can change payment methods, view invoices, or manage the subscription. Billing never grants administrative roles. Review supported export formats and API access before marketing those capabilities. The checkout prices here are for one workspace seat and the portal disallows quantity changes.

## Environment variables

Use Vercel Sensitive variables for `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. Under Preview, scope all billing settings to `codex/firmquarry-stripe-sandbox`. A test Stripe key belongs with `STRIPE_MODE=test` and an isolated database. For production use independently verified live credentials only after owner approval. Keep billing disabled during configuration.

| Variable | Purpose |
| --- | --- |
| `BILLING_ENABLED` | `true` for the isolated sandbox only. Production stays `false` until approved. |
| `STRIPE_PRICE_LOCAL_MONTHLY` | Starter, $15 USD monthly |
| `STRIPE_PRICE_LOCAL_ANNUAL` | Starter, $150 USD annually |
| `STRIPE_PRICE_PRO_MONTHLY` | Pro, $39 USD monthly |
| `STRIPE_PRICE_PRO_ANNUAL` | Pro, $390 USD annually |
| `STRIPE_PRICE_ANALYST_MONTHLY` | Analyst, $99 USD monthly |
| `STRIPE_PORTAL_CONFIGURATION_ID` | Account-specific portal configuration for invoices, payment methods, and subscription management |
| `AUTH_ENABLED`, `DEV_AUTH`, `DEV_STRIPE` | Real Auth.js sessions only. Keep `AUTH_ENABLED=true`, both development flags `false`, and `DEV_PLAN` unset. |

## Stripe configuration

Inventory the selected Stripe account's products and prices before creating anything. Match exact plan, currency, amount, recurrence, and licensed billing. Reuse compatible products and prices. Resolve ambiguous matches with the account owner before making changes.

Configure the portal to show billing invoices and payment-method updates, limit plan changes to the five prices, and cancel at the end of the period. The sandbox uses immediate prorated plan changes. The owner should approve that behavior before repeating it in live settings.

Register the snapshot webhook at `/api/billing/webhook` with the application's Stripe API version and these events.

- `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`
- `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`
- `invoice.paid`, `invoice.payment_failed`

The temporary sandbox has an isolated ten-event destination. Vercel returns a sign-in redirect to direct, unauthenticated delivery. Lifecycle testing uses Stripe CLI forwarding to the locally running application and its matching listener signing secret. For a permanent sandbox, provide routing for Stripe to reach the signed webhook without making the preview site public. Verify the receiving deployment and signing secret together. [Stripe webhooks](https://docs.stripe.com/billing/subscriptions/webhooks) · [Vercel protected webhook routing](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation)

## Evidence and remaining gates

- Hosted Starter Checkout displayed $15 per month at desktop and mobile sizes. The unclaimed sandbox did not present the hosted payment form. Signed subscription events activated the Starter entitlement when a documented Stripe test payment method was used.
- Stripe's real test events exercised plan upgrades and downgrades, scheduled and terminal cancellations, a declined first invoice, and recovery after paying that invoice. The API denied portal access to a second account, and duplicate signed events were ignored.
- The temporary account's limited API key blocked test-clock creation. Complete clock-driven successful and failed renewals, hosted test-card entry, portal changes through the customer UI, and direct webhook delivery with the connected sandbox.
- Review and approve the [policy drafts](firmquarry-billing-policy-drafts.md), confirm tax settings, seller details and supported markets, then give explicit approval before live activation. [Stripe billing test guidance](https://docs.stripe.com/billing/testing)
