import Link from "next/link";
import { querySitemap } from "@/lib/sitemap-db";
import type { MarketFilterValues } from "@/lib/market-filters";

type Kind = "expansion" | "contraction";
export type RecentEvidenceEvent = { id:string; title:string; date:string; state:string|null; city:string|null; county:string|null; source_url:string; source_system:string; company_slug:string|null; observed_name:string|null; jobs_affected:number|null; event_type:string };

export async function getRecentBusinessEvidence(kind:Kind,values:MarketFilterValues,limit=5,unmatchedOnly=false){
 if(values.country && !["US","ALL"].includes(values.country)) return {rows:[] as RecentEvidenceEvent[],available:true};
 // Direct-source records have no supported industry or procurement metrics. Do not bypass those filters.
 if(values.industry || values.horizon || values.baselineTrend || values.governmentMin != null || values.obligations12mMin != null || values.baselineAnnualMin != null) return {rows:[] as RecentEvidenceEvent[],available:true};
 let rows:RecentEvidenceEvent[]=[];
 let available=true;
 try{
  rows=await querySitemap<RecentEvidenceEvent>(`SELECT e.id::text,e.title,COALESCE(e.announced_date,e.event_date)::text AS date,e.primary_state AS state,e.primary_city AS city,e.primary_county AS county,s.original_url AS source_url,e.source_system,e.jobs_affected,e.event_type, matched.slug AS company_slug, CASE WHEN e.source_system IN ('maryland_warn','virginia_warn') THEN COALESCE(NULLIF(s.raw_payload->>'company_name',''),NULLIF(split_part(e.title, ':', 1),'')) WHEN e.source_system='maryland_commerce_press' AND strpos(lower(e.title),lower(s.raw_payload->>'company_name'))>0 AND e.title !~* '(annual report|trade mission)' THEN NULLIF(s.raw_payload->>'company_name','') END AS observed_name
   FROM company_events e
   JOIN LATERAL (SELECT original_url,raw_payload FROM company_event_sources WHERE event_id=e.id AND original_url IS NOT NULL ORDER BY is_primary DESC,collected_at DESC LIMIT 1) s ON true
   LEFT JOIN LATERAL (
     SELECT min(c.slug) AS slug FROM company_event_companies ec JOIN companies c ON c.id=ec.company_id
     WHERE ec.event_id=e.id AND ec.review_status IN ('approved','auto_verified') AND ec.relationship_type IN ('subject','affected_employer','employer','operator') AND ec.is_primary AND NOT c.is_demo AND NOT c.is_benchmark
     HAVING count(DISTINCT c.id)=1
   ) matched ON true
   WHERE e.verification_status IN ('source_verified','corroborated') AND e.event_status NOT IN ('rescinded','cancelled') AND e.source_system=ANY($1::text[]) AND e.event_type=ANY($2::text[])
   AND COALESCE(e.announced_date,e.event_date) BETWEEN current_date - $7::integer AND current_date
   AND ($3='' OR upper(e.primary_state)=upper($3))
   AND ($4='' OR lower(e.primary_county)=lower($4))
   AND ($5='' OR strpos(lower(e.title),lower($5))>0)
   AND ($8='' OR lower(e.primary_city)=lower($8))
   AND (NOT $9::boolean OR matched.slug IS NULL)
   AND (NOT $9::boolean OR e.source_system<>'maryland_commerce_press' OR (NULLIF(s.raw_payload->>'company_name','') IS NOT NULL AND strpos(lower(e.title),lower(s.raw_payload->>'company_name'))>0 AND e.title !~* '(annual report|trade mission)'))
   ORDER BY COALESCE(e.announced_date,e.event_date) DESC,e.id LIMIT $6`,
    [kind==="expansion"?["maryland_commerce_press"]:["maryland_warn","virginia_warn"],kind==="expansion"?["expansion","facility_expansion","new_facility"]:["layoff","closure"],values.state||"",values.county||"",values.q||"",limit,Math.min(values.recencyDays||90,90),values.city||"",unmatchedOnly],3000);
 }catch{available=false;}
 rows=rows.filter(row=>{try{const u=new URL(row.source_url);return u.protocol==="https:"&&!u.username&&!u.password&&["commerce.maryland.gov","labor.maryland.gov","www.labor.maryland.gov","virginiaworks.gov","www.virginiaworks.gov"].includes(u.hostname);}catch{return false;}});
 return {rows,available};
}

export async function RecentBusinessEvidence({kind,values,limit=5}:{kind:Kind;values:MarketFilterValues;limit?:number}){
 if(values.country && !["US","ALL"].includes(values.country)) return null;
 const {rows,available}=await getRecentBusinessEvidence(kind,values,limit);
 const href=kind==="contraction"?"/workforce-notices":"/business-change?tab=growing";
 return <section className="fq-recent-evidence" aria-label={kind==="expansion"?"Latest expansion-related announcements":"Latest official workforce notices"}>
  <div className="fq-recent-heading"><div><h2>{kind==="expansion"?"Recent expansion-related announcements":"Recent workforce notices"}</h2><p>{kind==="expansion"?"Official economic development news for review; not every announcement establishes a company expansion.":"Reported workforce notices, including future scheduled reductions."} These records are not necessarily matched to a verified company profile.</p></div><Link href={href}>Explore more →</Link></div>
  {rows.length?<div className="fq-recent-rows">{rows.map(row=><article key={row.id} className="fq-evidence-row"><time dateTime={row.date}>{row.date}</time><span><strong>{row.title}</strong><small>{[row.city,row.state,row.source_system==="maryland_commerce_press"?"Maryland Commerce":row.source_system==="maryland_warn"?"Maryland WARN":"Virginia WARN"].filter(Boolean).join(" · ")}</small></span><div className="fq-evidence-actions">{row.company_slug?<Link href={"/company/"+row.company_slug}>Company profile →</Link>:row.observed_name?<Link href={"/companies?q="+encodeURIComponent(row.observed_name)}>Find company →</Link>:null}<a href={row.source_url} target="_blank" rel="noopener noreferrer">Original source ↗</a>{!row.company_slug?<small>Company match unverified</small>:null}</div></article>)}</div>:<p className="fq-recent-empty">{available?"No recent direct-source notices match this market. Broader coverage may be available in the research pages.":"Recent source records could not be loaded."}</p>}
 </section>;
}
