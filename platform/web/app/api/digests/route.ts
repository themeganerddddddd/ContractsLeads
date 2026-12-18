import { timingSafeEqual } from "node:crypto";
import { alertEmailEnabled, publicAppUrl } from "@/lib/config";
import { query } from "@/lib/db";
import { money } from "@/lib/format";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const token = Buffer.from(req.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + secret);
  if (
    !secret ||
    expected.length !== token.length ||
    !timingSafeEqual(expected, token)
  )
    return new Response(null, { status: 401 });
  const key = process.env.RESEND_API_KEY || process.env.AUTH_RESEND_API_KEY;
  const from = process.env.AUTH_EMAIL_FROM;
  if (!alertEmailEnabled() || !key || !from)
    return new Response(null, { status: 503 });
  const due =
    await query(`SELECT p.user_id,p.frequency,p.opted_at,u.email,current_date::text AS day,now() AS stop,
 greatest(p.opted_at,p.delivered_at) AS since_time
 FROM fq_preferences p JOIN users u ON u.id=p.user_id
 WHERE p.frequency IN ('daily','weekly') AND p.opted_at IS NOT NULL
 AND (p.delivered_at IS NULL OR p.delivered_at::date<=current_date-CASE WHEN p.frequency='daily' THEN 1 ELSE 7 END)
 AND EXISTS(SELECT 1 FROM subscriptions s WHERE s.user_id=p.user_id AND s.provider='stripe'
 AND s.status IN ('trialing','active') AND (s.period_end IS NULL OR s.period_end>now()) AND s.plan IN ('pro','analyst','organization'))
 ORDER BY p.delivered_at NULLS FIRST,p.opted_at LIMIT 25`);
  let sent = 0,
    failed = 0;
  for (const user of due) {
    const rows = await query(
      `SELECT c.canonical_name,a.id,t.action_date::text,t.obligation FROM company_watches w
 JOIN companies c ON c.id=w.company_id JOIN awards a ON a.recipient_company_id=c.id JOIN transactions t ON t.award_id=a.id
 WHERE w.user_id=$1 AND t.created_at>greatest(w.created_at,$2::timestamptz) AND t.created_at<=$3 AND t.action_date<=current_date
 AND NOT a.is_demo AND NOT a.is_benchmark AND NOT c.is_demo AND NOT c.is_benchmark AND NOT t.is_demo AND NOT t.is_benchmark
 ORDER BY t.created_at DESC,t.id LIMIT 15`,
      [user.user_id, user.since_time, user.stop],
    );
    if (rows.length) {
      const base = publicAppUrl();
      const text = [
        "Recent federal contract activity in your portfolio (up to 15 actions)",
        ...rows.map(
          (r) =>
            r.canonical_name +
            " · " +
            r.action_date +
            " · " +
            money(r.obligation) +
            "\n" +
            base +
            "/contract/" +
            r.id,
        ),
        "View all activity: " + base + "/alerts",
        "Turn off portfolio emails in your workspace: " + base + "/workspace",
      ].join("\n\n");
      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + key,
            "Content-Type": "application/json",
            "Idempotency-Key": "portfolio-" + user.user_id + "-" + user.day,
          },
          body: JSON.stringify({
            from,
            to: [user.email],
            subject:
              "FirmQuarry | Your " + user.frequency + " portfolio update",
            text,
          }),
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) {
          failed++;
          continue;
        }
        sent++;
        await new Promise((resolve) => setTimeout(resolve, 550));
      } catch {
        failed++;
        continue;
      }
    }
    await query(
      "UPDATE fq_preferences SET delivered_at=$2 WHERE user_id=$1 AND frequency=$3 AND date_trunc('milliseconds',opted_at)=$4",
      [user.user_id, user.stop, user.frequency, user.opted_at],
    );
  }
  return Response.json({ sent, failed }, { status: failed ? 503 : 200 });
}
