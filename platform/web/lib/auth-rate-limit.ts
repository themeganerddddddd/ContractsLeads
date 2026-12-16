import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { isIP } from "node:net";
import { query } from "@/lib/db";

export async function rateLimit(
  request: Request,
  operation: string,
  subject: string | undefined,
  ipLimit: number,
  subjectLimit: number,
): Promise<boolean> {
  const forwarded = process.env.VERCEL ? request.headers.get("x-vercel-forwarded-for")?.trim() : undefined;
  const ip = forwarded && isIP(forwarded) ? forwarded : "unknown";
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("Auth rate limiting requires AUTH_SECRET");
  const hmac = (value: string) => createHmac("sha256", secret).update(`${operation}:${value}`).digest("hex");

  async function increment(bucket: string) {
    const [row] = await query<{ hits: number }>(
      `INSERT INTO auth_rate_limits (bucket,hits,expires) VALUES ($1,1,now()+interval '15 minutes')
       ON CONFLICT (bucket) DO UPDATE SET
         hits=CASE WHEN auth_rate_limits.expires<=now() THEN 1 ELSE LEAST(10000,auth_rate_limits.hits+1) END,
         expires=CASE WHEN auth_rate_limits.expires<=now() THEN EXCLUDED.expires ELSE auth_rate_limits.expires END
       RETURNING hits`,
      [bucket],
    );
    return row.hits;
  }

  if (randomInt(100) === 0) {
    await query("DELETE FROM auth_rate_limits WHERE bucket IN (SELECT bucket FROM auth_rate_limits WHERE expires <= now() LIMIT 250)");
    await query("DELETE FROM auth_email_tokens WHERE token_hash IN (SELECT token_hash FROM auth_email_tokens WHERE expires <= now() LIMIT 250)");
  }
  if (await increment(hmac(`ip:${ip}`)) > ipLimit) return false;
  return !subject || await increment(hmac(`subject:${subject}`)) <= subjectLimit;
}
