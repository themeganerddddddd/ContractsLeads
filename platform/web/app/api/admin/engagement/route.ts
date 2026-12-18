import { digestAvailable } from "@/lib/config";
import { internalRequestAuthorized } from "@/lib/internal-auth";
import { query } from "@/lib/db";
export async function GET(req: Request) {
  if (!process.env.INTERNAL_HEALTH_TOKEN || !internalRequestAuthorized(req))
    return new Response(null, { status: 401 });
  const [counts] = await query(`SELECT (SELECT count(*) FROM users) "Accounts",
 (SELECT count(*) FROM users WHERE created_at>=now()-interval '30 days') "New accounts · 30d",
 count(DISTINCT user_id) FILTER (WHERE day=current_date) "Active today",
 count(DISTINCT user_id) FILTER (WHERE day>=current_date-6) "Active · 7d",
 count(DISTINCT user_id) "Active · 30d",
 sum(hits) FILTER(WHERE action='profile') "Profile views · 30d",
 sum(hits) FILTER(WHERE action='search') "Searches · 30d",
 (SELECT count(*) FROM company_watches) "Watches",
 (SELECT count(*) FROM saved_searches) "Saved searches",
 (SELECT count(DISTINCT user_id) FROM subscriptions WHERE provider='stripe' AND status='active' AND (period_end IS NULL OR period_end>now())) "Active Stripe subscribers",
 (SELECT count(*) FROM fq_preferences WHERE frequency!='none') "Digest opt-ins",
 (SELECT count(*) FROM awards WHERE NOT is_demo AND NOT is_benchmark AND end_date IS NOT NULL) "Dated awards"
 FROM fq_activity WHERE day>=current_date-29`);
  counts["Portfolio email configuration"] = digestAvailable()
    ? "Configured"
    : "Disabled or incomplete";
  const metrics = await query(`WITH events AS (
  SELECT action,hits,NULL::uuid AS account FROM fq_public_counts WHERE day>=current_date-29
  UNION ALL SELECT action,hits,user_id FROM fq_activity WHERE day>=current_date-29
  ) SELECT action,sum(hits) AS clicks,count(DISTINCT account) AS accounts FROM events GROUP BY action`);
  const labels: Record<string, string> = {
    home: "Homepage views",
    research: "Research views",
    companies: "Directory views",
    profile: "Company page views",
    calendar: "Calendar views",
    pricing: "Pricing views",
    citation: "Citations copied",
    report_link: "Report links copied",
    interest_local: "Starter interest",
    interest_pro: "Pro interest",
    interest_analyst: "Analyst interest",
  };
  const activity: Record<string, string> = {};
  for (const [key, label] of Object.entries(labels)) {
    const row = metrics.find((m) => m.action === key);
    activity[label] = String(row?.clicks || 0);
    if (key.startsWith("interest_") || key === "pricing")
      counts[label + " · accounts · 30d"] = row?.accounts || 0;
  }
  const [returns] =
    await query(`WITH first_seen AS (SELECT user_id,min(day) first_day FROM fq_activity GROUP BY user_id)
   SELECT count(*) eligible,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM fq_activity a WHERE a.user_id=f.user_id AND a.day BETWEEN f.first_day+1 AND f.first_day+7)) returned
   FROM first_seen f WHERE f.first_day+7<current_date`);
  counts["Returned within 7 days"] = Number(returns.eligible)
    ? returns.returned + " / " + returns.eligible
    : "Awaiting data";
  const cohorts =
    await query(`WITH first_seen AS (SELECT user_id,min(day) first_day FROM fq_activity GROUP BY user_id)
 SELECT n,count(*) eligible,count(a.user_id) returned FROM first_seen CROSS JOIN (VALUES(7),(30)) AS windows(n)
 LEFT JOIN (SELECT DISTINCT user_id,day FROM fq_activity) a ON a.user_id=first_seen.user_id AND a.day=first_day+n
 WHERE first_day+n<current_date GROUP BY n`);
  for (const row of cohorts)
    counts["Day " + row.n + " returns"] = row.returned + " / " + row.eligible;
  return Response.json(
    { counts, activity },
    {
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
