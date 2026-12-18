import "server-only";
import { query } from "./db";
export type Brief = {
  id: string;
  uei: string | null;
  slug: string;
  name: string;
  state: string;
  sector: string | null;
  naics: string | null;
  funding: string | null;
  prior: string | null;
  awards: number;
  agency: string | null;
  share: string | null;
  ending: number;
  dated: number;
  total: number;
  last: string | null;
  markets: number;
  recent: string | null;
  latest_id: string | null;
};
export async function briefs(slugs: string[], owner: string | null = null) {
  if (!owner && !slugs.length) return [];
  return query<Brief>(
    `WITH selected AS (
 SELECT c.id,c.uei,c.canonical_name AS name,c.slug,c.recipient_state AS state,NULLIF(i.name,'Other') AS sector
 FROM companies c LEFT JOIN industries i ON i.id=c.primary_industry_id
 WHERE NOT c.is_demo AND NOT c.is_benchmark AND
 (($2::uuid IS NULL AND c.slug=ANY($1::text[])) OR EXISTS(SELECT 1 FROM company_watches w WHERE w.user_id=$2 AND w.company_id=c.id))
 ), contracts AS MATERIALIZED (
 SELECT a.id,a.recipient_company_id AS cid,a.naics,a.performance_state,a.award_date,a.end_date,a.awarding_agency
 FROM awards a JOIN selected s ON s.id=a.recipient_company_id
 WHERE NOT a.is_demo AND NOT a.is_benchmark
 ), totals AS (
 SELECT cid,count(*)::int total,count(end_date)::int dated,count(*) FILTER(WHERE end_date BETWEEN current_date AND current_date+180)::int ending,
 count(*) FILTER(WHERE award_date BETWEEN current_date-interval '12 months' AND current_date)::int awards,
 count(DISTINCT performance_state) FILTER(WHERE award_date BETWEEN current_date-interval '12 months' AND current_date)::int markets,
 mode() WITHIN GROUP(ORDER BY naics) AS naics FROM contracts GROUP BY cid
 ), actions AS MATERIALIZED (
 SELECT a.cid,a.id,a.awarding_agency,t.obligation,t.action_date,t.created_at,
 t.action_date>=current_date-interval '365 days' AS recent FROM contracts a JOIN transactions t ON a.id=t.award_id
 WHERE NOT t.is_demo AND NOT t.is_benchmark AND t.action_date BETWEEN current_date-interval '2 years' AND current_date
 ), money AS (
 SELECT cid,sum(obligation) FILTER(WHERE recent)::text funding,sum(obligation) FILTER(WHERE NOT recent)::text prior,
 max(action_date)::text AS last_action,max(created_at)::text AS added,
 (array_agg(id ORDER BY action_date DESC,created_at DESC,id))[1] AS latest_id FROM actions GROUP BY cid
 ), agencies AS (
 SELECT cid,awarding_agency,sum(obligation) AS positive FROM actions WHERE recent AND obligation>0
 GROUP BY cid,awarding_agency
 ), leaders AS (
 SELECT DISTINCT ON(cid) cid,awarding_agency,round(100*positive/sum(positive) OVER(PARTITION BY cid),1)::text AS share
 FROM agencies ORDER BY cid,positive DESC,awarding_agency
 )
 SELECT s.*,t.naics,coalesce(t.awards,0) awards,coalesce(t.markets,0) markets,coalesce(t.total,0) total,coalesce(t.dated,0) dated,coalesce(t.ending,0) ending,
 m.funding,m.prior,m.last_action AS last,m.added AS recent,m.latest_id,l.awarding_agency AS agency,l.share
 FROM selected s LEFT JOIN totals t ON t.cid=s.id LEFT JOIN money m ON m.cid=s.id LEFT JOIN leaders l ON l.cid=s.id
 ORDER BY array_position($1::text[],s.slug),m.added DESC NULLS LAST,s.name`,
    [slugs, owner],
  );
}
export async function peers(code: string, slug: string) {
  return query<{ name: string; slug: string }>(
    `SELECT c.slug,c.canonical_name name FROM awards a JOIN companies c ON c.id=a.recipient_company_id
 WHERE a.naics=$1 AND c.slug<>$2 AND NOT a.is_demo AND NOT a.is_benchmark AND NOT c.is_demo AND NOT c.is_benchmark
 AND a.award_date BETWEEN current_date-interval '2 years' AND current_date GROUP BY c.id ORDER BY count(*) DESC,c.slug LIMIT 4`,
    [code, slug],
  );
}

export function parseFirms(raw: unknown) {
  return typeof raw === "string"
    ? Array.from(
        new Set(raw.split(",").filter((s) => /^[\w-]{1,250}$/.test(s))),
      ).slice(0, 5)
    : [];
}
