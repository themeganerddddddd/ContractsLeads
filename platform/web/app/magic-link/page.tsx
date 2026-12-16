import { notFound } from "next/navigation";
import { EmailLinkConfirmation } from "@/components/EmailAuthForm";
import { EmailAuthShell } from "@/components/EmailAuthShell";
import { magicLinkEnabled } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in with email", robots: { index: false, follow: false } };

export default function MagicLinkPage() {
  if (!magicLinkEnabled()) notFound();
  return <EmailAuthShell title="Sign in with email" description="Confirm to open your FirmQuarry workspace.">
    <EmailLinkConfirmation mode="magic" />
  </EmailAuthShell>;
}
