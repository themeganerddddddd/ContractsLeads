import "server-only";
import { unstable_cache } from "next/cache";
import { querySitemap } from "@/lib/sitemap-db";

export type PublicResearchSummary = { companies:string; transactions:string; latest:string|null; profiles:{name:string;slug:string;state:string|null;industry:string|null}[] };

const cached = unstable_cache(async ():Promise<PublicResearchSummary>=>{
 const [counts] = await querySitemap<{companies:string;transactions:string;latest:string|null}>(`
  SELECT (SELECT count(*)::text FROM companies WHERE NOT is_demo AND NOT is_benchmark) companies,
   (SELECT count(*)::text FROM transactions WHERE NOT is_demo AND NOT is_benchmark) transactions,
   (SELECT max(action_date)::text FROM transactions WHERE NOT is_demo AND NOT is_benchmark) latest`,[],2500);
 const profiles=await querySitemap<{name:string;slug:string;state:string|null;industry:string|null}>(`
  SELECT c.canonical_name name,c.slug,c.recipient_state state,i.name industry
  FROM companies c LEFT JOIN industries i ON i.id=c.primary_industry_id
  WHERE NOT c.is_demo AND NOT c.is_benchmark AND c.uei IS NOT NULL
  AND EXISTS(SELECT 1 FROM awards a WHERE a.recipient_company_id=c.id AND NOT a.is_demo AND NOT a.is_benchmark)
  ORDER BY c.last_seen DESC NULLS LAST,c.slug LIMIT 6`,[],2500);
 return {...counts,profiles};
},["public-research-summary-v1"],{revalidate:900});

export async function publicResearchSummary():Promise<PublicResearchSummary|null>{
 if(!process.env.DATABASE_URL)return null;
 try{return await cached();}catch{return null;}
}
