"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";

type Mode =
  "login" | "register" | "request-reset" | "request-magic" |
  "verify" | "reset" | "magic" | "change" | "link-google" |
  "google-reauth" | "google-delete" | "request-delete" | "add-password" | "delete";

const label: Record<Mode, string> = {
  login: "Sign in with email",
  register: "Create account",
  "request-reset": "Email a reset link",
  "request-magic": "Email a sign-in link",
  verify: "Verify email and sign in",
  reset: "Reset password",
  magic: "Sign in to FirmQuarry",
  change: "Update password",
  "link-google": "Confirm with Google",
  "google-reauth": "Confirm with Google",
  "google-delete": "Confirm with Google",
  "request-delete": "Email a confirmation link",
  "add-password": "Add password",
  delete: "Permanently delete my account",
};

export function EmailAuthForm({ mode, next, token }: { mode: Mode; next?: string; token?: string }) {
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();
  const current = ["change", "link-google", "request-delete"].includes(mode);
  const newPassword = ["register", "reset", "change", "add-password"].includes(mode);
  const password = newPassword || mode === "login" || mode === "verify";
  const email = ["login", "register", "request-reset", "request-magic"].includes(mode);
  const destructive = mode === "delete";
  const sent = feedback && !feedback.error && mode !== "change";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || sent) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (newPassword && fields.get("password") !== fields.get("repeatPassword")) {
      setFeedback({ text: "The passwords do not match.", error: true });
      return;
    }
    fields.delete("repeatPassword");
    setPending(true);
    setFeedback(undefined);
    try {
      const response = await fetch("/api/email-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...Object.fromEntries(fields), action: mode, next, token }),
      });
      const data = await response.json() as { error?: string; message?: string; next?: string; google?: string };
      if (!response.ok) {
        setFeedback({ text: data.error || "Please try again.", error: true });
      } else if (data.next) {
        window.location.assign(data.next);
      } else if (data.google) {
        await signIn("google", { callbackUrl: "/account" }, { prompt: "select_account" });
      } else if (data.message) {
        form.reset();
        setFeedback({ text: data.message, error: false });
      }
    } catch {
      setFeedback({ text: "Account services are temporarily unavailable. Please try again.", error: true });
    } finally {
      setPending(false);
    }
  }

  return <form className="email-auth-form" method="post" action="/api/email-auth" onSubmit={submit}>
    {mode === "register" ? <label>Name<input name="name" autoComplete="name" maxLength={100} required /></label> : null}
    {email ? <label>Email address<input name="email" type="email" autoComplete="email" autoCapitalize="none" maxLength={254} required /></label> : null}
    {current ? <label>Current password<input name="currentPassword" type="password" autoComplete="current-password" maxLength={128} required /></label> : null}
    {password ? <label>{newPassword && mode !== "register" ? "New password" : "Password"}
      <input name="password" type="password" autoComplete={newPassword ? "new-password" : "current-password"}
        minLength={newPassword ? 15 : undefined} maxLength={128} required />
    </label> : null}
    {newPassword ? <><label>Confirm password<input name="repeatPassword" type="password" autoComplete="new-password" minLength={15} maxLength={128} required /></label><small>Use at least 15 characters.</small></> : null}
    {destructive ? <label>Type DELETE to confirm<input name="confirmation" autoComplete="off" spellCheck={false} pattern="DELETE" required /></label> : null}
    <button className={destructive ? "button secondary auth-danger" : "button primary"} type="submit" disabled={pending || Boolean(sent)}>
      {pending ? "Please wait…" : label[mode]}
    </button>
    {feedback ? <p className="auth-feedback" role={feedback.error ? "alert" : "status"}>{feedback.text}</p> : null}
  </form>;
}

export function EmailLinkConfirmation({ mode }: { mode: "verify" | "reset" | "magic" | "account" }) {
  const [link, setLink] = useState<{ token: string; purpose: string } | null>();
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
    const token = hash.get("token");
    const purpose = hash.get("purpose") || "";
    setLink(token && /^[A-Za-z0-9_-]{43}$/.test(token) ? { token, purpose } : null);
  }, []);
  if (link === undefined) return <p role="status">Checking the link…</p>;
  const purpose = mode === "account" && link?.purpose === "add_password" ? "add-password"
    : mode === "account" && link?.purpose === "delete" ? "delete" : mode;
  if (!link || purpose === "account" || (mode !== "account" && link.purpose !== mode)) {
    return <p role="alert">This confirmation link is missing or invalid. Open the link in your email or <Link href="/sign-in">return to sign-in</Link>.</p>;
  }
  if (purpose === "delete") return <><h2>Delete your account</h2><p>This permanently deletes your FirmQuarry account and saved workspace data.</p><EmailAuthForm mode={purpose} token={link.token} /></>;
  if (purpose === "add-password") return <><h2>Add an email password</h2><EmailAuthForm mode={purpose} token={link.token} /></>;
  return <EmailAuthForm mode={purpose} token={link.token} />;
}
