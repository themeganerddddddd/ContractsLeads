import { notFound } from "next/navigation";
import { EmailLinkConfirmation } from "@/components/EmailAuthForm";
import { EmailAuthShell } from "@/components/EmailAuthShell";
import { emailAuthEnabled } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verify your email", robots: { index: false, follow: false } };

export default function VerifyEmailPage() {
  if (!emailAuthEnabled()) notFound();
  return <EmailAuthShell title="Verify your email" description="Enter the password you chose when you created your account.">
    <EmailLinkConfirmation mode="verify" />
  </EmailAuthShell>;
}
