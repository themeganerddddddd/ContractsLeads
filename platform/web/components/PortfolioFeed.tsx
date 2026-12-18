import Link from "next/link";
import { query } from "@/lib/db";
import { dateLabel, compactMoney } from "@/lib/format";
export async function PortfolioFeed({
  owner,
  since,
  limit = 10,
}: {
  owner: string;
  since?: string;
  limit?: number;
}) {
  const rows = await query(
    `SELECT c.slug,c.canonical_name,t.action_date::text,a.id,t.id AS tx,t.obligation,t.created_at>$2::timestamptz AS fresh
 FROM company_watches w JOIN companies c ON w.company_id=c.id JOIN awards a ON a.recipient_company_id=w.company_id JOIN transactions t ON t.award_id=a.id
 WHERE w.user_id=$1 AND NOT a.is_demo AND NOT a.is_benchmark AND NOT c.is_demo AND NOT c.is_benchmark AND NOT t.is_demo AND NOT t.is_benchmark
 AND t.action_date<=current_date ORDER BY fresh DESC,t.action_date DESC,t.created_at DESC LIMIT $3`,
    [owner, since || null, limit],
  );
  if (!rows.length)
    return (
      <p>
        <Link href="/companies">
          Track companies to see their contract activity here →
        </Link>
      </p>
    );
  return (
    <div className="fd-section">
      <h2>Portfolio activity</h2>
      {rows.map((r) => (
        <div className="fd-feed" key={r.tx}>
          <time>{dateLabel(r.action_date)}</time>
          <Link href={"/company/" + r.slug}>{r.canonical_name}</Link>
          {r.fresh && <b>New since your visit</b>}
          <Link href={"/contract/" + r.id}>{compactMoney(r.obligation)} ↗</Link>
        </div>
      ))}
    </div>
  );
}
