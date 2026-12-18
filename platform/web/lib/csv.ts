import type { ContractRow } from "@/lib/search";

export const exportHeaders = [
  "company", "legal company name", "UEI", "parent company", "recipient city", "recipient county", "recipient state",
  "recipient ZIP", "award ID", "PIID", "agency", "subagency", "award date", "action date", "obligation",
  "current value", "potential value", "description", "NAICS", "PSC", "industry", "performance city",
  "performance county", "performance state", "performance ZIP", "source URL"
] as const;

export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text=String(value);
  // Avoid evaluating source-provided text as a spreadsheet formula.
  const literal=/^\s*[=+@-]/.test(text)&&!/^[-+]?\d+(?:\.\d+)?$/.test(text)?"'"+text:text;
  return '"'+literal.replaceAll('"','""')+'"';
}

export function contractsToCsv(rows: Array<ContractRow & Record<string, unknown>>): string {
  const lines = rows.map((row) => [
    row.canonical_name, row.legal_name, row.uei, row.parent_company, row.recipient_city, row.recipient_county,
    row.recipient_state, row.recipient_zip, row.generated_award_id, row.piid, row.awarding_agency, row.awarding_subagency,
    row.award_date, row.action_date, row.obligation, row.current_value, row.potential_value, row.description, row.naics,
    row.psc, row.industry_name, row.performance_city, row.performance_county, row.performance_state, row.performance_zip,
    row.source_url
  ].map(csvEscape).join(","));
  return [exportHeaders.map(csvEscape).join(","), ...lines].join("\r\n");
}

import type {Brief} from "./brief";

export function companyCsv(rows:Brief[],base:string){
 const headers=["Company","UEI","Recipient state","Industry","Most frequent award NAICS","12M obligations USD","Prior 12M obligations USD","New awards 12M","Work states 12M","Leading agency","Positive funding share (%)","Known end dates","Ending within 180 days","Latest action within two years","Profile URL","Latest award URL"];
 const data=rows.map(r=>[r.name,r.uei,r.state,r.sector,r.naics,r.funding,r.prior,r.awards,r.markets,r.agency,r.share,r.dated,r.dated?r.ending:null,r.last,base+"/company/"+encodeURIComponent(r.slug),r.latest_id?base+"/contract/"+r.latest_id:null]);
 return [headers,...data].map(line=>line.map(csvEscape).join(",")).join("\r\n");
}
