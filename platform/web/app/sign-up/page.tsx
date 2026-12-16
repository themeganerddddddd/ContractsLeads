import Link from "next/link";
import { notFound } from "next/navigation";
import { EmailAuthForm } from "@/components/EmailAuthForm";
import { EmailAuthShell } from "@/components/EmailAuthShell";
import { ProviderSignInButton } from "@/components/ProviderSignInButton";
import { authProviderAvailability, emailAuthEnabled } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata = { title: "Create an account", robots: { index: false, follow: false } };

export default function SignUpPage() {
  if (!emailAuthEnabled()) notFound();
  return <EmailAuthShell title="Create a FirmQuarry account" description="Start on the Free plan and verify your email to sign in.">
    {authProviderAvailability().google ? <div className="provider-stack">
      <ProviderSignInButton provider="google" callbackUrl="/account" />
    </div> : null}
    <EmailAuthForm mode="register" />
    <small>By creating an account, you agree to the <Link href="/terms">Terms</Link> and acknowledge the <Link href="/privacy">Privacy Notice</Link>.</small>
  </EmailAuthShell>;
}
