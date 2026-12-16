import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { publicAppUrl } from "@/lib/config";

export const SESSION_MAX_AGE = 30 * 24 * 60 * 60;
export const GOOGLE_INTENT_MAX_AGE = 10 * 60;
export const opaqueToken = () => randomBytes(32).toString("base64url");
export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

function cookie(secureName: string, localName: string) {
  const secure = publicAppUrl().startsWith("https://");
  return {
    name: secure ? secureName : localName,
    options: { secure, httpOnly: true, sameSite: "lax" as const, path: "/" },
  };
}

export const sessionCookie = () => cookie("__Secure-authjs.session-token", "authjs.session-token");
export const googleIntentCookie = () => cookie("__Host-fq.google-intent", "fq.google-intent");

export async function replaceSession(db: PoolClient, userId: string, oldToken?: string) {
  const token = opaqueToken();
  const expires = new Date(Date.now() + SESSION_MAX_AGE * 1000);
  if (oldToken) await db.query("DELETE FROM auth_sessions WHERE token_hash = $1", [tokenHash(oldToken)]);
  await db.query("DELETE FROM auth_sessions WHERE user_id = $1 AND expires <= now()", [userId]);
  await db.query("INSERT INTO auth_sessions (token_hash,user_id,expires) VALUES ($1,$2,$3)", [tokenHash(token), userId, expires]);
  return { token, expires };
}
