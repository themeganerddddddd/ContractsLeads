import "server-only";
import { after } from "next/server";
import { publicAppUrl } from "@/lib/config";
import { sendResend } from "@/lib/resend";

export const authMail = {
  verify: {
    subject: "Verify your FirmQuarry email",
    body: "Welcome to FirmQuarry. Verify your email address and confirm the password you chose to finish setting up your Free account.",
    button: "Verify email",
    path: "/verify-email",
    expiry: "24 hours",
  },
  reset: {
    subject: "Reset your FirmQuarry password",
    body: "We received a request to reset the password for your FirmQuarry account.",
    button: "Reset password",
    path: "/reset-password",
    expiry: "30 minutes",
  },
  magic: {
    subject: "Your FirmQuarry sign-in link",
    body: "Use this link to sign in to your FirmQuarry workspace.",
    button: "Sign in",
    path: "/magic-link",
    expiry: "15 minutes",
  },
  add_password: {
    subject: "Add a password to your FirmQuarry account",
    body: "A password will give you another way to sign in to your existing account. Open this link in the browser where you confirmed your Google account.",
    button: "Add password",
    path: "/account/confirm",
    expiry: "30 minutes",
  },
  delete: {
    subject: "Confirm your FirmQuarry account deletion",
    body: "Open this link in the browser where you requested deletion. You will be asked to confirm before any data is deleted.",
    button: "Review deletion",
    path: "/account/confirm",
    expiry: "30 minutes",
  },
  password_changed: {
    subject: "Your FirmQuarry password changed",
    body: "Your FirmQuarry password changed and your previous sessions were signed out. If you did not make this change, reset your password or contact FirmQuarry support.",
  },
  google_linked: {
    subject: "Google sign-in was connected to FirmQuarry",
    body: "Your FirmQuarry account can now also be accessed with Google. If you did not make this change, contact FirmQuarry support.",
  },
  deleted: {
    subject: "Your FirmQuarry account was deleted",
    body: "Your FirmQuarry account and saved workspace data were deleted. If you did not request this, contact FirmQuarry support.",
  },
} as const;

export type AuthMailKind = keyof typeof authMail;

export function authEmailMessage(kind: AuthMailKind, token?: string) {
  const mail = authMail[kind];
  let link: string | undefined;
  let button: string | undefined;
  let notice = "For help, contact support@firmquarry.com.";
  if ("path" in mail && token) {
    const url = new URL(mail.path, publicAppUrl());
    url.hash = new URLSearchParams({ token, purpose: kind }).toString();
    link = url.toString();
    button = mail.button;
    notice = `This single-use link expires in ${mail.expiry}. If you did not request it, you can ignore this email.`;
  }

  return {
    subject: mail.subject,
    text: ["FirmQuarry", mail.body, link ? `${button} — ${link}` : "", notice, "FirmQuarry · Company intelligence"].filter(Boolean).join("\n\n"),
    html: `<!doctype html><html lang="en"><body style="margin:0;background:#f1f4f8;color:#17253b;font:16px/1.6 Arial,sans-serif">
<table role="presentation" width="100%"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" style="max-width:560px;background:#fff;border:1px solid #dde4ed;border-radius:12px">
<tr><td style="padding:26px 30px;background:#122039;color:#fff;font-size:22px;font-weight:bold;border-radius:12px 12px 0 0">FirmQuarry</td></tr>
<tr><td style="padding:28px 30px"><h1 style="font:normal 28px Georgia,serif;margin:0 0 12px">${mail.subject}</h1><p>${mail.body}</p>
${link ? `<p style="margin:24px 0"><a href="${link.replaceAll("&", "&amp;")}" style="display:inline-block;background:#173f7a;color:#fff;padding:12px 20px;border-radius:7px;text-decoration:none;font-weight:bold">${button}</a></p>` : ""}
<p style="font-size:14px;color:#4c5c70">${notice}</p></td></tr>
<tr><td style="padding:16px 30px;border-top:1px solid #dde4ed;color:#4c5c70;font-size:13px">FirmQuarry · Company intelligence</td></tr>
</table></td></tr></table></body></html>`,
  };
}

export function sendAuthMail(kind: AuthMailKind, to: string, token?: string) {
  after(async () => {
    const from = process.env.AUTH_EMAIL_FROM?.trim();
    const key = process.env.AUTH_RESEND_API_KEY?.trim() || process.env.RESEND_API_KEY?.trim();
    if (!from || !key) return;
    try {
      if (await sendResend({ ...authEmailMessage(kind, token), from, to, reply_to: "support@firmquarry.com" }, key)) return;
    } catch {
      // Keep recipient addresses, tokens, and provider responses out of logs.
    }
    console.error("FirmQuarry transactional email failed", kind);
  });
}
