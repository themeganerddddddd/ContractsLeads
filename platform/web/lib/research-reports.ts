import "server-only";
import {metroCounties,metroTopics} from "./metro-areas";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { querySitemap } from "./sitemap-db";
import { topics } from "./research-topics";
import { US_STATES } from "./us-states";

export type Row={topic:string;name:string;slug:string;amount:string;prior:string|null;awards:number;sample:string;source:string|null;start:string;finish:string;previous:string;latest:string};
const states=Object.fromEntries(US_STATES);
const regions=topics.flatMap(t=>"state" in t?[t.state]:[]);

// Aggregate transaction dollars once per award before ranking across geographies.
const fetchRows=unstable_cache(async()=>{
 const rows=await querySitemap<Row>(`
 WITH mapping AS MATERIALIZED (SELECT * FROM jsonb_to_recordset($3::jsonb) AS m(fips text,abbr text,metro text,code text)), dates AS (SELECT current_date AS stop,(current_date-interval '1 year')::date AS begin_date,
 (current_date-interval '2 years')::date AS prior_date),
 funding AS (
 SELECT t.award_id, sum(t.obligation) FILTER(WHERE t.action_date>=begin_date) AS amount,
 sum(t.obligation) FILTER(WHERE t.action_date<begin_date) AS prior,
 max(t.action_date) AS latest
 FROM transactions t CROSS JOIN dates
 WHERE t.action_date>=prior_date AND t.action_date<stop AND t.obligation IS NOT NULL
 AND NOT t.is_demo AND NOT t.is_benchmark GROUP BY t.award_id
 ), records AS (
 SELECT f.*,m.metro,m.code,c.canonical_name,c.slug,upper(trim(a.performance_state)) AS state,i.name AS industry,
 i.slug AS sector,a.source_url FROM funding f JOIN awards a ON a.id=f.award_id
 LEFT JOIN mapping m ON m.fips=a.performance_county_fips AND m.abbr=upper(trim(a.performance_state))
 JOIN companies c ON c.id=a.recipient_company_id LEFT JOIN industries i ON i.id=a.primary_industry_id
 WHERE NOT a.is_demo AND NOT a.is_benchmark AND NOT c.is_demo AND NOT c.is_benchmark
 ), grouped AS (
 SELECT v.topic,v.name,v.slug,sum(r.amount) AS dollars,sum(r.prior) AS previous_amount,
 count(r.amount)::int AS awards,max(r.latest) AS latest,
 (array_agg(r.award_id ORDER BY r.amount DESC NULLS LAST,r.award_id))[1] AS sample
 FROM records r CROSS JOIN LATERAL (VALUES
 ('federal-contractors',r.canonical_name,r.slug),
 ('federal-contracts-by-state',CASE WHEN r.state=ANY($1::text[]) THEN r.state END,r.state),
 ('federal-contracts-by-industry',r.industry,r.sector),
 ('federal-contracts-by-metro',r.metro,r.code),
 (CASE WHEN r.code=ANY($4::text[]) THEN 'metro-'||r.code END,r.canonical_name,r.slug),
 (CASE WHEN r.state=ANY($2::text[]) THEN lower(r.state)||'-federal-contractors' END,r.canonical_name,r.slug)
 ) v(topic,name,slug)
 WHERE v.topic IS NOT NULL AND nullif(trim(v.name),'') IS NOT NULL
 GROUP BY v.topic,v.name,v.slug HAVING sum(r.amount)>0
 ), ranked AS (
 SELECT *,row_number() OVER(PARTITION BY topic ORDER BY dollars DESC,name,slug) AS position FROM grouped
 )
 SELECT g.topic,g.name,g.slug,g.dollars::text AS amount,g.previous_amount::text AS prior,g.awards,
 g.sample::text,a.source_url AS source,begin_date::text AS start,(stop-1)::text AS finish,
 prior_date::text AS previous,g.latest::text FROM ranked g JOIN awards a ON a.id=g.sample CROSS JOIN dates
 WHERE position<=CASE WHEN g.topic='federal-contracts-by-state' THEN 51 WHEN g.topic='federal-contracts-by-metro' THEN 50 ELSE 20 END ORDER BY g.topic,g.position`,[Object.keys(states).filter(code=>!["GU","VI","PR"].includes(code)),regions,JSON.stringify(metroCounties),metroTopics.map(t=>t.metro)],10000);
 if(!rows.length)throw new Error("No reportable funding");
 return rows;
},["fq-research-rolling-v3"],{revalidate:3600});

export const reports=cache(async()=>{
 if(!process.env.DATABASE_URL)return [];
 try{
  const rows=await fetchRows();
  return topics.flatMap(topic=>{
   const ranked=rows.filter(r=>r.topic===topic.slug).map(r=>({...r,name:topic.group==="State"?states[r.name]||r.name:r.name}));
   const other=topic.group==="Industry"?ranked.find(r=>r.name.trim().toLowerCase()==="other"):undefined;
   const list=ranked.filter(r=>r!==other);
   if(list.length<3)return [];
   const latest=list.map(r=>r.latest).sort().at(-1)!;
   return [{...topic,rows:list,latest,other}];
  });
 }catch{console.warn("Federal research rankings unavailable");return [];}
});
export type Report=Awaited<ReturnType<typeof reports>>[number];
