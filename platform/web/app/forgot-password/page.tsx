import { notFound } from "next/navigation";
import { EmailAuthForm } from "@/components/EmailAuthForm";
import { EmailAuthShell } from "@/components/EmailAuthShell";
import { emailAuthEnabled } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata = { title: "Forgot password", robots: { index: false, follow: false } };

export default function ForgotPasswordPage() {
  if (!emailAuthEnabled()) notFound();
  return <EmailAuthShell title="Forgot your password?" description="Enter the email address on your FirmQuarry account.">
    <EmailAuthForm mode="request-reset" />
  </EmailAuthShell>;
}
