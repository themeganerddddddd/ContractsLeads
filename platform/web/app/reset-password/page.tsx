import { notFound } from "next/navigation";
import { EmailLinkConfirmation } from "@/components/EmailAuthForm";
import { EmailAuthShell } from "@/components/EmailAuthShell";
import { emailAuthEnabled } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reset your password", robots: { index: false, follow: false } };

export default function ResetPasswordPage() {
  if (!emailAuthEnabled()) notFound();
  return <EmailAuthShell title="Reset your password" description="Choose a new password. Your existing sessions will end.">
    <EmailLinkConfirmation mode="reset" />
  </EmailAuthShell>;
}
