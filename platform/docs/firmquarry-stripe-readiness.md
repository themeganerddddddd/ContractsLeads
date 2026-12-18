# FirmQuarry Stripe launch readiness

**Production payments are disabled.** The owner's Stripe sandbox has been audited and configured in Stripe Dashboard. The application was exercised with an isolated Neon branch and a separate temporary Stripe sandbox expiring December 24, 2026. The billing preview now uses the owner's Stripe sandbox and the isolated Neon branch. Keep each sandbox's customer IDs, prices, and credentials together.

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

Configure the portal to show billing invoices and payment-method updates, limit plan changes to the five prices, and cancel at the end of the period. The temporary sandbox portal uses immediate prorated plan changes. The owner's sandbox portal has invoice history, payment method updates, period-end cancellation and an allowlist for all five approved prices. A synthetic account upgraded from Starter to Pro and downgraded to Starter through the hosted portal, and then scheduled cancellation. The portal applied plan changes immediately and displayed the cancellation end date. The owner should approve plan-change proration before it is configured for live payments.

Register the snapshot webhook at `/api/billing/webhook` with the application's Stripe API version and these events.

- `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`
- `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`
- `invoice.paid`, `invoice.payment_failed`

The temporary sandbox has an isolated ten-event destination. Vercel returns a sign-in redirect to direct, unauthenticated delivery. Lifecycle testing uses Stripe CLI forwarding to the locally running application and its matching listener signing secret. For a permanent sandbox, provide routing for Stripe to reach the signed webhook without making the preview site public. Verify the receiving deployment and signing secret together. [Stripe webhooks](https://docs.stripe.com/billing/subscriptions/webhooks) · [Vercel protected webhook routing](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation)

## Evidence and remaining gates

- Hosted Starter Checkout displayed $15 per month at desktop and mobile sizes. The unclaimed sandbox did not present the hosted payment form. Signed subscription events activated the Starter entitlement when a documented Stripe test payment method was used.
- Stripe's real test events exercised plan upgrades and downgrades, scheduled and terminal cancellations, a declined first invoice, and recovery after paying that invoice. The API denied portal access to a second account, and duplicate signed events were ignored.
- The owner's sandbox initially had no products or prices. Three products and five matching test prices were created and verified as test-only. The Free plan stays in the application.
- The owner's sandbox Test Clock advanced a synthetic Starter subscription through a renewal. Stripe collected a $15 renewal in test mode. A second simulated renewal declined and moved the subscription to past due. A successful $15 retry restored active status. The hosted portal showed paid invoices and payment-method controls.
- Stripe hosted Checkout completed and activated a Starter subscription at desktop width and a Pro subscription at mobile width. Both used synthetic cards and Stripe reported both sessions as paid in test mode. These two sessions were created through the Stripe API and returned to the pricing page.
- The billing preview uses a restricted server key, five test prices, and the portal configuration from the owner's sandbox. A synthetic user signed in, started Checkout from FirmQuarry, paid the test Starter price of USD 15, and returned to FirmQuarry. Neon contained the buyer's Stripe customer mapping. The buyer stayed on Free while awaiting a signed webhook, and a second synthetic account had no customer mapping or subscription.
- Stripe Workbench recorded HTTP 200 on both deliveries of the same signed Checkout event. The isolated Neon database stored one event and granted the test buyer Starter. The second test account had no Stripe customer mapping or subscription.
- Direct subscription events switched that buyer to Pro, back to Starter, and then to canceled. A separate Test Clock subscription renewed successfully. A declined renewal set it to past due and removed the paid entitlement. A successful USD 15 retry restored its active entitlement.
- The test destination remains registered with all ten events and a signing secret scoped to the preview. During the test, a firewall rule limited both sandbox URLs to POST requests to the webhook path. External probes returned HTTP 403 for the homepage, webhook GET, and checkout POST, and HTTP 400 for a webhook POST missing a signature. After the test, the Stripe destination and temporary firewall rule were disabled and Vercel preview protection was restored.
- Review and approve the [policy drafts](firmquarry-billing-policy-drafts.md), confirm tax settings, seller details and supported markets, then give explicit approval before live activation. [Stripe billing test guidance](https://docs.stripe.com/billing/testing)
