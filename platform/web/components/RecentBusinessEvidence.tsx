import Link from "next/link";
import { querySitemap } from "@/lib/sitemap-db";
import type { MarketFilterValues } from "@/lib/market-filters";

type Kind = "expansion" | "contraction";
type Event = { id:string; title:string; date:string; state:string|null; city:string|null; source_url:string; source_system:string; company_slug:string|null; observed_name:string|null };

export async function RecentBusinessEvidence({kind,values,limit=5}:{kind:Kind;values:MarketFilterValues;limit?:number}){
 if(values.country && !["US","ALL"].includes(values.country)) return null;
 let rows:Event[]=[];
 let available=true;
 try{
  rows=await querySitemap<Event>(`SELECT e.id::text,e.title,COALESCE(e.announced_date,e.event_date)::text AS date,e.primary_state AS state,e.primary_city AS city,s.original_url AS source_url,e.source_system, matched.slug AS company_slug, CASE WHEN e.source_system IN ('maryland_warn','virginia_warn') THEN NULLIF(split_part(e.title, ':', 1),'') END AS observed_name
   FROM company_events e
   JOIN LATERAL (SELECT original_url FROM company_event_sources WHERE event_id=e.id AND original_url IS NOT NULL ORDER BY is_primary DESC,collected_at DESC LIMIT 1) s ON true
   LEFT JOIN LATERAL (
     SELECT min(c.slug) AS slug FROM company_event_companies ec JOIN companies c ON c.id=ec.company_id
     WHERE ec.event_id=e.id AND ec.review_status='approved' AND ec.is_primary AND NOT c.is_demo AND NOT c.is_benchmark
     HAVING count(DISTINCT c.id)=1
   ) matched ON true
   WHERE e.verification_status='source_verified' AND e.source_system=ANY($1::text[]) AND e.event_type=ANY($2::text[])
   AND COALESCE(e.announced_date,e.event_date) BETWEEN current_date - 90 AND current_date
   AND ($3='' OR upper(e.primary_state)=upper($3))
   AND ($4='' OR lower(e.primary_county)=lower($4))
   AND ($5='' OR strpos(lower(e.title),lower($5))>0)
   ORDER BY COALESCE(e.announced_date,e.event_date) DESC,e.id LIMIT $6`,
    [kind==="expansion"?["maryland_commerce_press"]:["maryland_warn","virginia_warn"],kind==="expansion"?["expansion","facility_expansion","new_facility"]:["layoff","closure"],values.state||"",values.county||"",values.q||"",limit],3000);
 }catch{available=false;}
 rows=rows.filter(row=>{try{const u=new URL(row.source_url);return u.protocol==="https:"&&!u.username&&!u.password&&["commerce.maryland.gov","labor.maryland.gov","www.labor.maryland.gov","virginiaworks.gov","www.virginiaworks.gov"].includes(u.hostname);}catch{return false;}});
 const href=kind==="contraction"?"/workforce-notices":"/business-change?tab=growing";
 return <section className="fq-recent-evidence" aria-label={kind==="expansion"?"Latest expansion-related announcements":"Latest official workforce notices"}>
  <div className="fq-recent-heading"><div><p className="eyebrow">LATEST FROM OFFICIAL SOURCES</p><h2>{kind==="expansion"?"Recent expansion-related announcements":"Recent workforce notices"}</h2><p>{kind==="expansion"?"Official economic development news for review; not every announcement establishes a company expansion.":"Reported workforce notices, including future scheduled reductions."} These records are not necessarily matched to a verified company profile.</p></div><Link href={href}>Explore more →</Link></div>
  {rows.length?<div className="fq-recent-rows">{rows.map(row=><article key={row.id} className="fq-evidence-row"><time dateTime={row.date}>{row.date}</time><span><strong>{row.title}</strong><small>{[row.city,row.state,row.source_system==="maryland_commerce_press"?"Maryland Commerce":row.source_system==="maryland_warn"?"Maryland WARN":"Virginia WARN"].filter(Boolean).join(" · ")}</small></span><div className="fq-evidence-actions">{row.company_slug?<Link href={"/company/"+row.company_slug}>Company profile →</Link>:row.observed_name?<Link href={"/companies?q="+encodeURIComponent(row.observed_name)}>Find company →</Link>:null}<a href={row.source_url} target="_blank" rel="noopener noreferrer">Original source ↗</a>{!row.company_slug?<small>Company match unverified</small>:null}</div></article>)}</div>:<p className="fq-recent-empty">{available?"No recent direct-source notices match this market. Broader coverage may be available in the research pages.":"Recent source records could not be loaded."}</p>}
 </section>;
}
