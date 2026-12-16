import { notFound, redirect } from "next/navigation";
import { EmailLinkConfirmation } from "@/components/EmailAuthForm";
import { EmailAuthShell } from "@/components/EmailAuthShell";
import { auth } from "@/auth";
import { emailAuthEnabled } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata = { title: "Confirm account change", robots: { index: false, follow: false } };

export default async function ConfirmAccountPage() {
  if (!emailAuthEnabled()) notFound();
  if (!(await auth())?.user?.id) redirect("/account?security=invalid");
  return <EmailAuthShell title="Confirm an account change" description="Open the confirmation in the browser where you requested the change.">
    <EmailLinkConfirmation mode="account" />
  </EmailAuthShell>;
}
