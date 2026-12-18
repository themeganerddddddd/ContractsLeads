import Link from "next/link";
import { query } from "@/lib/db";
import { compactMoney, dateLabel } from "@/lib/format";

export async function MarketAlerts({
  owner,
  limit = 12,
}: {
  owner: string;
  limit?: number;
}) {
  const [pref] = await query(
    "SELECT state,industry,last_visit::text FROM fq_preferences WHERE user_id=$1",
    [owner],
  );
  if (!pref?.state && !pref?.industry)
    return (
      <p>
        <Link href="/workspace">
          Set a default market or industry for personal alerts →
        </Link>
      </p>
    );
  const rows = await query(
    `WITH matched AS (
 SELECT a.id,c.slug,c.canonical_name,a.end_date FROM awards a JOIN companies c ON c.id=a.recipient_company_id
 LEFT JOIN industries i ON i.id=c.primary_industry_id
 WHERE NOT a.is_demo AND NOT a.is_benchmark AND NOT c.is_demo AND NOT c.is_benchmark
 AND (nullif($1,'') IS NULL OR c.recipient_state=$1) AND (nullif($2,'') IS NULL OR i.slug=$2)
 ), events AS (
 SELECT m.id,m.slug,m.canonical_name,t.action_date AS day,t.obligation,t.created_at>$3::timestamptz AS fresh,
 CASE WHEN t.obligation<0 THEN 'Funding reduced' ELSE 'Funding added' END AS label,t.created_at AS observed
 FROM matched m JOIN transactions t ON t.award_id=m.id
 WHERE NOT t.is_demo AND NOT t.is_benchmark AND t.obligation<>0 AND t.action_date BETWEEN current_date-90 AND current_date
 UNION ALL
 SELECT m.id,m.slug,m.canonical_name,m.end_date,NULL,false,'Period ending',current_date-(m.end_date-current_date)
 FROM matched m WHERE m.end_date BETWEEN current_date AND current_date+90
 ) SELECT * FROM (SELECT DISTINCT ON (id,label) id,slug,canonical_name,day::text,obligation,label,fresh,observed
 FROM events ORDER BY id,label,observed DESC NULLS LAST) recent ORDER BY fresh DESC NULLS LAST,observed DESC NULLS LAST,id LIMIT $4`,
    [pref.state, pref.industry, pref.last_visit, limit],
  );
  return (
    <section className="fd-section">
      <div className="fd-tools">
        <h2>My market alerts</h2>
        <Link href="/alerts">All alerts →</Link>
        <Link href="/workspace">Market preferences →</Link>
      </div>
      <p className="fd-note">
        {[
          pref.state ? "Recipient state " + pref.state : "All recipient states",
          pref.industry?.replaceAll("-", " "),
        ]
          .filter(Boolean)
          .join(" · ")}{" "}
        · Latest increases and reductions per award in the past 90 days and
        reported end dates in the next 90 days. Coverage is partial.
      </p>
      {rows.length ? (
        rows.map((r) => (
          <div key={r.id + r.label} className="fd-feed">
            <time>{dateLabel(r.day)}</time>
            <Link href={"/company/" + r.slug}>{r.canonical_name}</Link>
            {r.fresh && <b>New since last workspace visit</b>}
            <Link href={"/contract/" + r.id}>
              {r.label} {r.obligation != null ? compactMoney(r.obligation) : ""}{" "}
              ↗
            </Link>
          </div>
        ))
      ) : (
        <p>No matching activity in this window.</p>
      )}
    </section>
  );
}
