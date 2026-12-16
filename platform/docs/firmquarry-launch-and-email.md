# FirmQuarry — rebrand, email and release notes

## Domain and business email

- **Production:** [www.firmquarry.com](https://www.firmquarry.com), served by `west-tech/federal-ledger`. The apex and both legacy hostnames permanently redirect with paths and query strings intact.
- **Customer support:** `support@firmquarry.com`, forwarded to the founder's existing personal Gmail inbox via [Forward Email](https://forwardemail.net).
- **Verified by the founder on November 17, 2026:** a test message reached the Gmail inbox.
- **Current Vercel DNS:** root MX `mx1.forwardemail.net` and `mx2.forwardemail.net` (both priority 0), and one encrypted root `forward-email=` TXT record.
- **Privacy:** do not expose or commit the private destination or encrypted forwarding value. The public address is displayed by default in the code.
- **Important:** forwarding receives messages only. Gmail replies will use the Gmail address unless a separately authenticated sending identity/mailbox is configured. Keep personal Gmail as default for unrelated messages.

## New navigation and pages (November 17, 2026)

- `/` — **public marketing homepage** with premium explanation of the product, truthful capability cards, a sign-in panel (Google/GitHub buttons only when configured), and conspicuous links to `/pricing`. Offers public exploration if sign-in is not ready.
- `/workspace` — **existing research overview**, preserved from the former `/` implementation. State/county market selection and automatic location navigation now keep visitors on `/workspace`.
- `/pricing` — existing public Free/Starter/Pro/Analyst subscription plans. It is deliberately **not linked from the research sidebar**; it appears in the public home/header and via My Account.
- `/sign-in` — public sign-in page, reachable from the public header. Account provider availability remains configuration-gated.
- Research sidebar — **My Account** with **Help & Feedback directly underneath**. Pricing no longer appears in sidebar menus. The former floating help pill has been removed.
- `/support` — centered two-column support layout with a usable form. When the Resend/Turnstile service is not configured, submitting opens a **prefilled email draft** to `support@firmquarry.com` in the visitor's mail app. The visitor reviews and sends it; no backend-delivery claim is made. When the verified backend is configured, it submits through `/api/support`.
- `/account` — account identity, subscription status, sign-out, saved work and self-service billing. Internal operations data and actions require a separate operations credential.

## Activating automatic support form delivery (optional)

The support page already provides an email-draft fallback. To send feedback automatically from the web form instead:

1. Verify an outbound **sending subdomain** (for example `notify.firmquarry.com`) in Resend, preserving the existing inbound MX records on the root domain.
2. Configure Cloudflare Turnstile for the final site hostname.
3. Set Vercel environment variables:
   ```env
   SUPPORT_INBOX_EMAIL=<private destination; server only>
   RESEND_FROM_EMAIL=FirmQuarry <feedback@notify.firmquarry.com>
   RESEND_API_KEY=<server-only API key>
   TURNSTILE_SECRET_KEY=<server-only Turnstile secret>
   NEXT_PUBLIC_TURNSTILE_SITE_KEY=<public Turnstile site key>
   ```
4. Redeploy and submit an independent test. Verify receipt before advertising automated form delivery. The backend validates same-origin POST, message size, honeypot and Turnstile, and does not persist tickets in the database.

Do not paste live secrets into repository files or chat.

## Accounts, Stripe, and release gates

### Search Console

Create a Domain property for `firmquarry.com`. In Vercel DNS for that domain, add a TXT record at `@` with the exact `google-site-verification=…` value issued by Google. Add it alongside the existing forwarding record. Verify the property in Search Console and submit `https://www.firmquarry.com/sitemap.xml`.

### Google sign-in

In Google Auth Platform, use the FirmQuarry brand and the authorized domain `firmquarry.com`. Set the app, privacy and terms URLs to `https://www.firmquarry.com/`, `https://www.firmquarry.com/privacy` and `https://www.firmquarry.com/terms`. Create a Web application client with redirect URI `https://www.firmquarry.com/api/auth/callback/google` and, if requested by the console, JavaScript origin `https://www.firmquarry.com`. For External Testing, allowlist the designated test account.

Set the generated values directly in Vercel as `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`. Keep the existing `AUTH_SECRET`. Set `AUTH_URL` and `NEXT_PUBLIC_APP_URL` to `https://www.firmquarry.com`. After the auth migration, enable `AUTH_ENABLED` and verify registration, Free plan, session persistence, sign-out and returning sign-in. If GitHub is configured, use `https://www.firmquarry.com/api/auth/callback/github`.

### Stripe sandbox

Use the existing Stripe account and a sandbox with an isolated test database. Look up products and recurring prices before creating missing entries. Preserve compatible IDs and map Starter to `STRIPE_PRICE_LOCAL_MONTHLY` ($15) and `STRIPE_PRICE_LOCAL_ANNUAL` ($150), Pro to `STRIPE_PRICE_PRO_MONTHLY` ($39) and `STRIPE_PRICE_PRO_ANNUAL` ($390), and Analyst to `STRIPE_PRICE_ANALYST_MONTHLY` ($99). Use USD and one-month or one-year intervals with a single licensed unit.

Use `STRIPE_MODE=test` with a sandbox key, price IDs, and the sandbox webhook signing secret. Register `/api/billing/webhook` on the test deployment for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`, `invoice.paid`, and `invoice.payment_failed`. Use the endpoint's current Stripe API version. In the sandbox portal, enable invoice history, payment method updates, eligible plan switches and cancellation. Exercise renewals and payment failure using Stripe's sandbox tooling.

Keep public production billing off until the sandbox lifecycle has passed, the operator has reviewed the Terms and Privacy Notice, and the owner approves live activation.

## Release verification

1. Root home is public, shows honest sign-in availability and linked plan pricing.
2. Research overview is at `/workspace`, with market filters preserving that path.
3. Sidebar shows My Account immediately above Help & Feedback; never Plans.
4. `/support` is centered and opens a usable draft when the automated service is absent; live form works when configured.
5. Internal APIs reject unauthenticated visitors and ordinary account sessions.
6. `/pricing` and `/sign-in` use public navigation with paths back to research.
7. All customer-facing pages say FirmQuarry; original brand isn't displayed.
8. Real sign-in and payments work only after production configuration and verification.
9. Public website, search metadata, canonical URL and robots/sitemap all use `www.firmquarry.com`.
10. CI unit tests, typecheck and production build pass before release.
