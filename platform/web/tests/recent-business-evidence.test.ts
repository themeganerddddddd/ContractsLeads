import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
vi.mock("next/link",()=>({default:()=>null}));
vi.mock("@/lib/sitemap-db",()=>({querySitemap:vi.fn()}));
import {querySitemap} from "@/lib/sitemap-db";
import {getRecentBusinessEvidence} from "@/components/RecentBusinessEvidence";
const mocked=vi.mocked(querySitemap);
const read=(p:string)=>readFileSync(resolve(import.meta.dirname,"..",p),"utf8");
beforeEach(()=>mocked.mockReset());
describe("Recent evidence in the responsive intelligence screeners",()=>{
  it("keeps source-only records out of company-metric and prediction filters",async()=>{
    for(const values of [{industry:"software"},{baselineTrend:"below" as const},{horizon:180},{governmentMin:0},{country:"GB"}]){
      expect((await getRecentBusinessEvidence("contraction",values,5,true)).rows).toEqual([]);
    }
    expect(mocked).not.toHaveBeenCalled();
  });
  it("uses published dates and unique approved or identifier-verified matches",async()=>{
    mocked.mockResolvedValueOnce([] as never);
    await getRecentBusinessEvidence("contraction",{state:"VA",recencyDays:30},5,true);
    const [sql,params]=mocked.mock.calls[0];
    expect(sql).toContain("ec.review_status IN ('approved','auto_verified')");
    expect(sql).toContain("HAVING count(DISTINCT c.id)=1");
    expect(sql).toContain("e.event_status NOT IN ('rescinded','cancelled')");
    expect(sql).toContain("COALESCE(e.announced_date,e.event_date) BETWEEN");
    expect(sql).toContain("source_checkpoints sc");
    expect(sql).toContain("NOT EXISTS (SELECT 1 FROM direct");
    expect(params).toEqual([["maryland_warn","virginia_warn"],["layoff","closure","furlough"],"VA","","",5,30,"",true,"warn_index_public"]);
  });
  it("rejects non-official source URLs and generic expansion summaries",async()=>{
    mocked.mockResolvedValueOnce([{source_url:"https://commerce.maryland.gov/press-room/a"},{source_url:"https://example.com/fake"}] as never);
    const {rows}=await getRecentBusinessEvidence("expansion",{country:"US"},5,true);
    expect(rows).toHaveLength(1);
    expect(mocked.mock.calls[0][0]).toContain("annual report|trade mission");
    expect(mocked.mock.calls[0][0]).toContain("strpos(lower(e.title),lower(s.raw_payload->>'company_name'))>0");
  });
  it("exposes multistate sourced records without inferring a profile",async()=>{
    mocked.mockResolvedValueOnce([
      {state:"MI",source_system:"warn_index_public",source_url:"https://www.michigan.gov/leo/warn",company_slug:null},
      {state:"OH",source_system:"warn_index_public",source_url:"https://dam.assets.ohio.gov/warn.pdf",company_slug:null},
      {source_system:"warn_index_public",source_url:"https://example.com/fake",company_slug:null}
    ] as never);
    const {rows}=await getRecentBusinessEvidence("contraction",{country:"US"},12,true);
    expect(rows.map(row=>row.state)).toEqual(["MI","OH"]);
    expect(rows.every(row=>row.company_slug===null)).toBe(true);
    expect(mocked.mock.calls[0][1]).toContain("warn_index_public");
  });
  it("uses official additional state expansion sources",async()=>{
    mocked.mockResolvedValueOnce([{state:"AL",source_system:"state_expansion_public",source_url:"https://governor.alabama.gov/newsroom/a",company_slug:null},{source_system:"state_expansion_public",source_url:"https://example.com/fake"}] as never);
    expect((await getRecentBusinessEvidence("expansion",{state:"AL"},12,true)).rows).toHaveLength(1);
    expect(mocked.mock.calls[0][1]).toContain("state_expansion_public");
  });
  it("puts the screen-fitting table before all supplementary data and does not score unmatched notices",()=>{
    const table=read("components/PredictionScreener.tsx");
    expect(table.indexOf("<RankedSignalsTable kind={kind}")).toBeLessThan(table.indexOf("<ResearchFreshnessNote"));
    expect(table).toContain('input.page===1 && input.rank==="recent"');
    expect(table).toContain("Not a ranked assessment");
    expect(table).toContain("Find company");
    expect(table).toContain("basePath={path}");
    expect(table).toContain("Number(item.points)>0");
    expect(table).toContain("Evidence observed");
    expect(table).toContain('entries.sort((a,b)=>b.date.localeCompare(a.date))');
    const css=read("app/firmquarry-refinement.css");
    expect(css).toContain("table-layout:fixed;width:100%;min-width:0");
    expect(css).toContain("@container (max-width:760px)");
    const sql=read("lib/company-intelligence.ts");
    expect(sql).toContain("jsonb_path_query_array");
    expect(sql).toContain("GREATEST(${assessmentEvidenceDate}");
    expect(sql).not.toContain("GREATEST(CASE WHEN s.${scoreColumn}_score IS NOT NULL THEN s.${scoreColumn}_date::date END");
    expect(table).toContain("Assessed {dateLabel(item.date)}");
  });
});
import {parsePredictionInput} from "@/lib/company-screener-input";
it("screens on counts independently of funding and dates the actual award",()=>{
 expect(parsePredictionInput({fewer_awards:"1"}).fewerAwards).toBe(true);
 expect(parsePredictionInput({}).fewerAwards).toBe(false);
 const sql=read("lib/company-intelligence.ts");
 expect(sql).toContain("s.award_baseline_supported AND s.new_awards_baseline_annual::numeric > s.new_awards_12m");
 expect(sql).toContain("THEN s.latest_award_date::date END");
});
