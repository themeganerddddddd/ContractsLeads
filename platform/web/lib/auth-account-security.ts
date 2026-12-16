import "server-only";
import { withTransaction } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth-password";
import { replaceSession, tokenHash } from "@/lib/auth-session";
import {
  activeSession, consumeToken, findPasswordOwner, issueEmailToken, lockUser, readEmailToken, updatePassword,
} from "@/lib/auth-email-store";

type Viewer = { id: string; email: string; session: string };
type GoogleProof = { providerAccountId: string; email: string; verified: boolean };

export async function changePassword(viewer: Viewer, currentPassword: string, password: string) {
  const owner = await findPasswordOwner(viewer.email.trim().toLowerCase());
  if (!await verifyPassword(currentPassword, owner?.password_hash) || owner?.id !== viewer.id) return null;
  const nextHash = await hashPassword(password);
  return withTransaction(async (db) => {
    if (!await lockUser(db, viewer.id) || !await activeSession(db, viewer.id, tokenHash(viewer.session))) return null;
    const result = await db.query("SELECT 1 FROM auth_passwords WHERE user_id=$1 AND password_hash=$2", [viewer.id, owner.password_hash]);
    if (!result.rowCount) return null;
    await updatePassword(db, viewer.id, nextHash);
    return replaceSession(db, viewer.id);
  });
}

export async function startAccountConfirmation(viewer: Viewer, purpose: "google_link" | "google_reauth" | "google_delete" | "delete", password?: string) {
  const owner = await findPasswordOwner(viewer.email.trim().toLowerCase());
  if (owner?.id !== viewer.id) return null;
  const oauthProof = purpose === "google_reauth" || purpose === "google_delete";
  if (!oauthProof && !await verifyPassword(password ?? "", owner.password_hash)) return null;
  if (oauthProof && owner.password_hash) return null;
  const sessionHash = tokenHash(viewer.session);
  return withTransaction(async (db) => {
    const email = (await lockUser(db, viewer.id))?.email.trim().toLowerCase();
    if (email !== viewer.email.trim().toLowerCase() || !await activeSession(db, viewer.id, sessionHash)) return null;
    if (oauthProof) {
      const methods = await db.query("SELECT 1 FROM auth_accounts WHERE user_id=$1 AND provider='google'", [viewer.id]);
      const password = await db.query("SELECT 1 FROM auth_passwords WHERE user_id=$1", [viewer.id]);
      if (!methods.rowCount || password.rowCount) return null;
    } else {
      const confirmed = await db.query("SELECT 1 FROM auth_passwords WHERE user_id=$1 AND password_hash=$2", [viewer.id, owner.password_hash]);
      if (!confirmed.rowCount) return null;
    }
    await db.query("DELETE FROM auth_email_tokens WHERE user_id=$1 AND purpose=$2 AND session_hash=$3", [viewer.id, purpose, sessionHash]);
    return issueEmailToken(db, purpose, email, viewer.id, sessionHash);
  });
}

export async function confirmGoogle(viewer: Viewer, intent: string, google: GoogleProof) {
  if (!google.verified || google.email.trim().toLowerCase() !== viewer.email.trim().toLowerCase()) return null;
  const pending = await readEmailToken(intent, ["google_link", "google_reauth", "google_delete"]);
  const sessionHash = tokenHash(viewer.session);
  if (pending?.user_id !== viewer.id || pending.session_hash !== sessionHash) return null;
  return withTransaction(async (db) => {
    const owner = await lockUser(db, viewer.id);
    if (owner?.email.trim().toLowerCase() !== pending.email || !await activeSession(db, viewer.id, sessionHash) ||
      !await consumeToken(db, intent, pending.purpose)) return null;
    const linked = await db.query<{ provider_account_id: string }>(
      "SELECT provider_account_id FROM auth_accounts WHERE user_id=$1 AND provider='google'",
      [viewer.id],
    );
    if (pending.purpose === "google_link") {
      if (linked.rowCount) return null;
      const inserted = await db.query(
        "INSERT INTO auth_accounts (provider,provider_account_id,user_id) VALUES ('google',$1,$2) ON CONFLICT DO NOTHING",
        [google.providerAccountId, viewer.id],
      );
      return inserted.rowCount ? { kind: "linked" as const, email: owner.email } : null;
    }
    if (linked.rows[0]?.provider_account_id !== google.providerAccountId) return null;
    const password = await db.query("SELECT 1 FROM auth_passwords WHERE user_id=$1", [viewer.id]);
    if (password.rowCount) return null;
    const kind = pending.purpose === "google_delete" ? "delete" as const : "add_password" as const;
    const token = await issueEmailToken(db, kind, pending.email, viewer.id, sessionHash);
    return { kind, email: owner.email, token };
  });
}

export async function finishAccountConfirmation(
  viewer: Viewer, purpose: "add_password" | "delete", token: string, password?: string,
) {
  const sessionHash = tokenHash(viewer.session);
  const pending = await readEmailToken(token, [purpose]);
  if (pending?.user_id !== viewer.id || pending.session_hash !== sessionHash) return "invalid";
  const nextHash = password !== undefined ? await hashPassword(password) : null;
  return withTransaction(async (db) => {
    if (purpose === "delete") {
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`stripe-checkout:${viewer.id}`]);
    }
    const owner = await lockUser(db, viewer.id);
    if (owner?.email.trim().toLowerCase() !== pending.email || !await activeSession(db, viewer.id, sessionHash) ||
      !await consumeToken(db, token, purpose)) return "invalid";
    if (nextHash && purpose === "add_password") {
      const result = await db.query(
        "INSERT INTO auth_passwords (user_id,password_hash) VALUES ($1,$2) ON CONFLICT DO NOTHING",
        [viewer.id, nextHash],
      );
      if (!result.rowCount) return "invalid";
      await db.query("DELETE FROM auth_sessions WHERE user_id=$1", [viewer.id]);
      await db.query("DELETE FROM auth_email_tokens WHERE user_id=$1", [viewer.id]);
      return replaceSession(db, viewer.id);
    }
    if (purpose !== "delete") return "invalid";
    // Billing history and open Checkout sessions need operator review before removing the account.
    const hold = await db.query(
      `SELECT 1 FROM stripe_customers WHERE user_id=$1
       UNION ALL SELECT 1 FROM subscriptions WHERE user_id=$1 AND (
         provider_customer_id IS NOT NULL OR provider_subscription_id IS NOT NULL
         OR status NOT IN ('canceled','incomplete_expired')
       ) LIMIT 1`,
      [viewer.id],
    );
    if (hold.rowCount) return "billing";
    await db.query("DELETE FROM users WHERE id=$1", [viewer.id]);
    return "deleted";
  });
}
