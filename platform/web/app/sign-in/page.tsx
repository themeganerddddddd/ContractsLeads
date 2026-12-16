import Link from "next/link";

import { ProviderSignInButton } from "@/components/ProviderSignInButton";
import { EmailAuthForm } from "@/components/EmailAuthForm";
import { safeAuthNext } from "@/lib/auth-navigation";
import { authProviderAvailability, emailAuthEnabled, magicLinkEnabled } from "@/lib/config";

type RawParams = Record<string, string | string[] | undefined>;

export const metadata = {
  title: "Sign in",
  description: "Sign in to FirmQuarry to save, track, subscribe, and manage your account.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<RawParams>;
}) {
  const raw = await searchParams;
  const callbackUrl = safeAuthNext(raw.next);
  const providers = authProviderAvailability();
  const email = emailAuthEnabled();
  const anyProvider = providers.google || providers.github || email;
  return (
    <section className="auth-shell">
      <div className="auth-card">
        <Link className="auth-brand" href="/">
          <span className="brand-mark" aria-hidden="true">FQ</span>
          FirmQuarry
        </Link>
        <p className="eyebrow">Your company intelligence workspace</p>
        <h1>Sign in to FirmQuarry</h1>
        <p>
          Save searches, track companies, manage alerts, and continue to your
          subscription without losing your place.
        </p>
        <div className="provider-stack">
          {providers.google ? (
            <ProviderSignInButton provider="google" callbackUrl={callbackUrl} />
          ) : null}
          {providers.github ? (
            <ProviderSignInButton provider="github" callbackUrl={callbackUrl} />
          ) : null}
        </div>
        {raw.password === "reset" ? <p role="status">Password reset. Sign in with your new password.</p> : null}
        {raw.account === "deleted" ? <p role="status">Your FirmQuarry account was deleted.</p> : null}
        {raw.error === "OAuthAccountNotLinked" ? <p role="alert">Sign in with the method you already use, then manage sign-in methods from your account.</p> : null}
        {email ? <>
          <EmailAuthForm mode="login" next={callbackUrl} />
          <div className="email-auth-links"><Link href="/sign-up">Create a FirmQuarry account</Link><Link href="/forgot-password">Forgot password?</Link></div>
          {magicLinkEnabled() ? <details className="email-auth-details"><summary>Sign in with an email link</summary><EmailAuthForm mode="request-magic" /></details> : null}
        </> : null}
        {!anyProvider ? (
          <div className="auth-unavailable">
            <strong>Sign-in is not configured yet.</strong>
            <p>You can still search public company intelligence while access is prepared.</p>
          </div>
        ) : null}
        <small>
          By continuing, you agree to the <Link href="/terms">Terms</Link> and
          acknowledge the <Link href="/privacy">Privacy notice</Link>.
        </small>
        <Link className="text-action" href="/companies">Continue browsing without signing in →</Link>
      </div>
    </section>
  );
}

