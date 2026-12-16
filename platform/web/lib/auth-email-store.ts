import "server-only";
import type { PoolClient } from "pg";
import { query, withTransaction } from "@/lib/db";
import { opaqueToken, replaceSession, tokenHash } from "@/lib/auth-session";
import { hashPassword, verifyPassword } from "@/lib/auth-password";

export type Purpose = "verify" | "reset" | "magic" | "google_link" | "google_reauth" | "google_delete" | "add_password" | "delete";
type EmailToken = {
  purpose: Purpose;
  email: string;
  user_id: string | null;
  session_hash: string | null;
  pending_name: string | null;
  pending_password_hash: string | null;
};
type PasswordOwner = { id: string; email: string; password_hash: string | null };

const minutes: Record<Purpose, number> = {
  verify: 1440, reset: 30, magic: 15, google_link: 10, google_reauth: 10, google_delete: 10, add_password: 30, delete: 30,
};

export async function issueEmailToken(
  db: Pick<PoolClient, "query">,
  purpose: Purpose,
  email: string,
  userId: string | null = null,
  sessionHash: string | null = null,
  pending?: { name: string; passwordHash: string },
) {
  const token = opaqueToken();
  await db.query(
    `INSERT INTO auth_email_tokens (token_hash,purpose,email,user_id,session_hash,pending_name,pending_password_hash,expires)
     VALUES ($1,$2,$3,$4,$5,$6,$7,now()+$8::int*interval '1 minute')`,
    [tokenHash(token), purpose, email, userId, sessionHash, pending?.name ?? null, pending?.passwordHash ?? null, minutes[purpose]],
  );
  return token;
}

export async function readEmailToken(token: string, purposes: Purpose[]) {
  const [row] = await query<EmailToken>(
    "SELECT * FROM auth_email_tokens WHERE token_hash=$1 AND purpose=ANY($2::text[]) AND expires>now()",
    [tokenHash(token), purposes],
  );
  return row;
}

export async function consumeToken(db: PoolClient, token: string, purpose: Purpose) {
  const result = await db.query<EmailToken>(
    "DELETE FROM auth_email_tokens WHERE token_hash=$1 AND purpose=$2 AND expires>now() RETURNING *",
    [tokenHash(token), purpose],
  );
  return result.rows[0];
}

export async function findPasswordOwner(email: string) {
  const [owner] = await query<PasswordOwner>(
    `SELECT u.id::text,u.email,p.password_hash FROM users u LEFT JOIN auth_passwords p ON p.user_id=u.id
     WHERE lower(btrim(u.email))=$1`,
    [email],
  );
  return owner;
}

export async function lockUser(db: PoolClient, userId: string) {
  const result = await db.query<{ email: string }>("SELECT email FROM users WHERE id=$1 FOR UPDATE", [userId]);
  return result.rows[0];
}

export async function activeSession(db: PoolClient, userId: string, sessionHash: string) {
  const result = await db.query(
    "SELECT 1 FROM auth_sessions WHERE user_id=$1 AND token_hash=$2 AND expires>now() FOR UPDATE",
    [userId, sessionHash],
  );
  return Boolean(result.rowCount);
}

export async function register(email: string, name: string, password: string) {
  const passwordHash = await hashPassword(password);
  return withTransaction(async (db) => {
    if ((await db.query("SELECT id FROM users WHERE lower(btrim(email))=$1", [email])).rowCount) return null;
    return issueEmailToken(db, "verify", email, null, null, { name, passwordHash });
  });
}

export async function verifyRegistration(token: string, password: string, previousSession?: string) {
  const pending = await readEmailToken(token, ["verify"]);
  if (!await verifyPassword(password, pending?.pending_password_hash) || !pending?.pending_name) return null;
  return withTransaction(async (db) => {
    if (!await consumeToken(db, token, "verify")) return null;
    const result = await db.query<{ id: string }>(
      "INSERT INTO users (email,name) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id::text",
      [pending.email, pending.pending_name],
    );
    const owner = result.rows[0];
    if (!owner) return null;
    await db.query("INSERT INTO auth_passwords (user_id,password_hash) VALUES ($1,$2)", [owner.id, pending.pending_password_hash]);
    return replaceSession(db, owner.id, previousSession);
  });
}

export async function passwordSignIn(email: string, password: string, previousSession?: string) {
  const owner = await findPasswordOwner(email);
  if (!await verifyPassword(password, owner?.password_hash) || !owner?.password_hash) return null;
  return withTransaction(async (db) => {
    if (!await lockUser(db, owner.id)) return null;
    const result = await db.query("SELECT 1 FROM auth_passwords WHERE user_id=$1 AND password_hash=$2", [owner.id, owner.password_hash]);
    return result.rowCount ? replaceSession(db, owner.id, previousSession) : null;
  });
}

export async function requestSignInLink(purpose: "reset" | "magic", email: string) {
  return withTransaction(async (db) => {
    // Serializes issuance with password changes and prevents resetting OAuth-only accounts.
    const result = await db.query<{ id: string }>(
      "SELECT u.id::text FROM users u JOIN auth_passwords p ON p.user_id=u.id WHERE lower(btrim(u.email))=$1 FOR UPDATE OF u",
      [email],
    );
    const owner = result.rows[0];
    return owner ? issueEmailToken(db, purpose, email, owner.id) : null;
  });
}

export async function redeemSignInLink(token: string, purpose: "reset" | "magic", password: string | undefined, previousSession?: string) {
  const pending = await readEmailToken(token, [purpose]);
  if (!pending?.user_id) return null;
  const userId = pending.user_id;
  const nextHash = password !== undefined ? await hashPassword(password) : null;
  return withTransaction(async (db) => {
    const user = await lockUser(db, userId);
    if (user?.email.trim().toLowerCase() !== pending.email || !await consumeToken(db, token, purpose)) return null;
    if (!nextHash) return { session: await replaceSession(db, userId, previousSession), email: user.email };
    await updatePassword(db, userId, nextHash);
    return { session: null, email: user.email };
  });
}

export async function updatePassword(db: PoolClient, userId: string, nextHash: string) {
  await db.query("UPDATE auth_passwords SET password_hash=$2 WHERE user_id=$1", [userId, nextHash]);
  await db.query("DELETE FROM auth_sessions WHERE user_id=$1", [userId]);
  await db.query("DELETE FROM auth_email_tokens WHERE user_id=$1", [userId]);
}

export async function accountSignInMethods(userId: string) {
  const [row] = await query<{ password: boolean; google: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM auth_passwords WHERE user_id=$1) AS password,
            EXISTS (SELECT 1 FROM auth_accounts WHERE user_id=$1 AND provider='google') AS google`,
    [userId],
  );
  return row;
}
