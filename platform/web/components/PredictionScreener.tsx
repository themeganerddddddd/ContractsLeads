import Link from "next/link";
import { AwardActivity, ContractAmount } from "@/components/ContractActivityCells";
import { SaveSearchButton } from "@/components/SaveSearchButton";
import { can } from "@/lib/entitlements";

import { getRecentBusinessEvidence, evidenceSourceLabel, EvidenceAttribution, type RecentEvidenceEvent } from "@/components/RecentBusinessEvidence";
import { MarketFilterBar } from "@/components/MarketFilterBar";
import { RankingsEmptyState } from "@/components/RankingsEmptyState";
import { Pagination } from "@/components/Pagination";
import { PaywallNotice } from "@/components/PaywallNotice";
import { indicationLabel } from "@/lib/change-intelligence";
import {
  getCompanyFilterOptions,
  parsePredictionInput,
  searchPredictionCompanies,
  type PredictionCompanyRow,
  type PredictionKind,
} from "@/lib/company-intelligence";
import { dateLabel, reported } from "@/lib/format";
import { assessProcurementMomentum } from "@/lib/procurement-baseline";
import { marketHref, type MarketFilterValues } from "@/lib/market-filters";
import { getResearchFreshness } from "@/lib/research-freshness";
import { ResearchFreshnessNote } from "@/components/ResearchFreshnessNote";
import { resolveViewer } from "@/lib/plan";

type RawParams = Record<string,string|string[]|undefined>;
type Config = { index: string; title: string; headline: string; purpose: string; assessment: "expansion"|"relocation"|"contraction"; signal: string };
const CONTENT: Record<PredictionKind,Config> = {
  expansion: {
    index:"01",title:"Expansion Intelligence",headline:"Expansion intelligence",
    purpose:"Surface companies showing verified indications of investment, additional capacity or a new location. Explore the evidence before making an outreach decision.",
    assessment:"expansion",signal:"Expansion",
  },
  moves: {
    index:"02",title:"Movement Intelligence",headline:"Movement intelligence",
    purpose:"Assess source-backed footprint and relocation indications. An additional operating site does not automatically mean a company is relocating.",
    assessment:"relocation",signal:"Movement",
  },
  contraction: {
    index:"02",title:"Retention Intelligence",headline:"Retention intelligence",
    purpose:"Review workforce notices, closures and firms winning fewer awards than their prior three-year annual average. A slowdown alone does not establish layoffs.",
    assessment:"contraction",signal:"Retention",
  },
};

function assessment(row:PredictionCompanyRow, kind:PredictionKind){
  if(kind==="expansion")return {score:row.expansion_score,date:row.expansion_date,
    sufficiency:row.expansion_sufficiency,components:row.expansion_components,explanation:row.expansion_explanation};
  if(kind==="moves")return {score:row.relocation_score,date:row.relocation_date,
    sufficiency:row.relocation_sufficiency,components:row.relocation_components,explanation:row.relocation_explanation};
  return {score:row.contraction_score,date:row.contraction_date,
    sufficiency:row.contraction_sufficiency,components:row.contraction_components,explanation:row.contraction_explanation};
}

function primaryEvidence(components:Record<string,unknown>|null){
  const items=(Array.isArray(components?.items)?components.items:[]).filter(item=>
    item && typeof item==="object" && typeof item.label==="string" && Number(item.points)>0);
  // The assessment stores items in chronological order, including expired zero-point records.
  // Show the strongest contributor, breaking ties by observation date, not the oldest item.
  const strongest=items.sort((a,b)=>Number(b.points)-Number(a.points)||String(b.observed_at||"").localeCompare(String(a.observed_at||"")))[0];
  if(!strongest)return {label:"Source-backed activity pattern",date:null,sourceUrl:null};
  const date=typeof strongest.observed_at==="string" && /^\d{4}-\d{2}-\d{2}/.test(strongest.observed_at)?strongest.observed_at.slice(0,10):null;
  let sourceUrl:string|null=null;
  try{const u=new URL(String(strongest.source_url||""));if(u.protocol==="https:"&&!u.username&&!u.password)sourceUrl=u.href;}catch{}
  return {label:String(strongest.label),date,sourceUrl};
}

function destinationLabel(components:Record<string,unknown>|null){
  if(!components?.destination_claim_supported) return "Destination unknown";
  const destination=components.destination;
  if(!destination || typeof destination!=="object")return "Destination unknown";
  const v=Object.values(destination).filter(Boolean).map(String);
  return v.length?v.join(", "):"Destination unknown";
}

function evidenceBand(score:string|null){
  if(score==null || !Number.isFinite(Number(score)))return "No score";
  const v=Number(score);
  return v>=70?"Strong":v>=40?"Developing":"Early";
}

function RankedSignalsTable({kind,rows,notices}:{kind:PredictionKind;rows:PredictionCompanyRow[];notices:RecentEvidenceEvent[]}){
  if(!rows.length && !notices.length) return <section className="terminal-empty">
    <div className="terminal-empty-symbol">—</div>
    <h2>No ranked signals match these filters.</h2>
    <p>No source-backed assessments were returned for this category and geography. This does not prove that no companies will {kind === "moves" ? "relocate" : kind === "contraction" ? "contract" : "expand"}. Try a broader market or see recorded business events instead.</p>
    <Link className="fq-empty-fallback-link" href={kind === "moves" ? "/business-change?tab=moving" : kind === "contraction" ? "/business-change?tab=shrinking" : "/business-change?tab=growing"}>Browse documented {kind === "moves" ? "moves" : kind === "contraction" ? "contractions" : "growth"} instead ↗</Link>
  </section>;
  // Source notices enter only the latest-activity first page and never receive a model rank.
  const entries = [
    ...rows.map(row=>({type:"ranked" as const,row,date:row.evidence_date||""})),
    ...notices.map(notice=>({type:"notice" as const,notice,date:notice.date})),
  ];
  if(notices.length) entries.sort((a,b)=>b.date.localeCompare(a.date));
  return <div className="terminal-table-scroll fq-ranking-scroll"><table className={`terminal-table terminal-ranking-table fq-fit-ranking${kind==="contraction"?" fq-fit-retention":""}`} role="table">
    <colgroup><col className="fq-col-company"/><col className="fq-col-contract"/>{kind==="contraction"?<col className="fq-col-warn"/>:null}<col className="fq-col-indication"/><col className="fq-col-evidence"/><col className="fq-col-date"/></colgroup>
    <thead role="rowgroup"><tr role="row">
      <th role="columnheader" scope="col">Company / employer</th>
      <th scope="col">Contract funding</th>
      {kind==="contraction"?<th scope="col">WARN / retention alerts</th>:null}
      <th scope="col">New awards vs. normal</th><th scope="col">Key evidence</th>
      <th scope="col">Signal date</th>
    </tr></thead>
    <tbody role="rowgroup">{entries.map(entry=>{
      if(entry.type==="notice"){
        const {notice}=entry;
        const name=notice.observed_name||notice.title;
        return <tr key={`notice-${notice.id}`} className="fq-source-notice-row" role="row">
          <td className="terminal-company" data-label="Company / employer" role="cell">
            <strong>{name}</strong><small>{[notice.city||notice.county,notice.state].filter(Boolean).join(", ") || "Location not reported"}</small>
            <small>{kind==="contraction"?"Reported employer":"Reported company"} · match unverified</small>
            {notice.observed_name?<Link className="fq-table-action" href={"/companies?q="+encodeURIComponent(notice.observed_name)}>Find company ↗</Link>:null}
          </td>
          <td className="fq-momentum-table-cell" data-label="Contract funding" role="cell"><span className="fq-no-warn">Not linked</span></td>
          {kind==="contraction"?<td className="fq-warn-column" data-label="WARN / retention alerts" role="cell"><strong className="fq-warn-alert">{notice.event_type==="non_warn"?"Non-WARN notice":notice.source_system==="warn_index_public"?"Indexed WARN":"Official WARN"}</strong><small>{notice.jobs_affected!=null?`${Number(notice.jobs_affected).toLocaleString()} reported affected jobs`:"Jobs not reported"}</small></td>:null}
          <td data-label="New awards vs. normal" role="cell"><span className="fq-no-warn">Not linked</span></td>
          <td data-label="Key evidence" role="cell"><small>Not a ranked assessment</small><strong>{kind==="expansion"?notice.title:notice.event_type==="closure"?"Reported closure":notice.event_type==="layoff"?"Reported layoff":notice.event_type==="furlough"?"Reported furlough":"Workforce notice"}</strong><small>{evidenceSourceLabel(notice)}</small><a className="fq-table-action" href={notice.source_url} target="_blank" rel="noopener noreferrer">Original source ↗</a></td>
          <td data-label="Signal date" role="cell"><time dateTime={notice.date}>{dateLabel(notice.date)}</time><small>{kind==="expansion"?"Source published":"Notice published"}</small></td>
        </tr>;
      }
      const {row}=entry;
      const item=assessment(row,kind);
      const evidence=primaryEvidence(item.components);
      const calibrated =
        row.probability_eligible === true &&
        row.model_status === "active" &&
        row.prediction_sufficiency === "sufficient" &&
        row.probability != null;
      const band=evidenceBand(item.score);
      const contract = assessProcurementMomentum({current:row.obligations_12m,annualBaseline:row.obligations_baseline_annual,baselineSupported:row.baseline_supported});
      const fewer=kind==="contraction"&&row.award_baseline_supported&&Number(row.new_awards_baseline_annual)>row.new_awards_12m;
      const procurementCue = fewer || ( kind === "moves" ? row.new_work_states_12m > 0 : kind === "expansion" ? contract.status === "above" : contract.status === "below");
      const officialWorkforceCue = kind === "contraction" && (row.warn_notice_count_24m>0 || row.has_confirmed_contraction);
      const cueLabel = fewer ? "Fewer new awards" : kind === "moves" ? "New contract work geography" : kind === "expansion" ? "Above-normal contracts" : "Below-normal contracts";
      const cueExplanation = fewer ? "Award count fell below the prior three-year annual average. Check procurement cycles and reporting delays before outreach." : kind === "moves"
        ? `${row.new_work_states_12m} newly observed out-of-state work-performance market(s), not verified relocation destinations`
        : contract.relativeChangePct === null ? "No company-specific baseline" :
          `${contract.relativeChangePct > 0 ? "+" : ""}${contract.relativeChangePct.toFixed(0)}% net obligations vs own prior 3-year annual normal`;
      return <tr key={row.id} role="row">
        <td className="terminal-company" data-label="Company / employer" role="cell"><Link href={`/company/${row.slug}?focus=${kind==="moves"?"relocation":kind}`}>{row.canonical_name}</Link>
          <small>{reported(row.location_label)} · {reported(row.industry_name)}</small>{row.legal_name !== row.canonical_name?<small>{row.legal_name}</small>:null}</td>
        <td className="fq-momentum-table-cell fq-primary-contract-cell" data-label="Contract funding" role="cell"><ContractAmount row={row}/></td>
        {kind==="contraction"?<td className="fq-warn-column" data-label="WARN / retention alerts" role="cell">{row.warn_notice_count_24m>0?<>
          <strong className="fq-warn-alert">Official WARN · {row.warn_notice_count_24m}</strong>
          <small>{row.warn_jobs_affected_24m>0?`${row.warn_jobs_affected_24m.toLocaleString()} reported affected jobs`:"Workforce notice recorded"}</small>
          {row.latest_warn_source_url ? <a href={row.latest_warn_source_url} target="_blank" rel="noopener noreferrer">Official notice ↗</a> : null}
        </>:row.has_confirmed_contraction?<strong className="fq-confirmed-risk">Verified location contraction</strong>:<span className="fq-no-warn">No linked WARN</span>}</td>:null}
        <td data-label="New awards vs. normal" role="cell">{fewer?<small>Fewer awards</small>:null}<AwardActivity row={row}/></td>
        <td data-label="Key evidence" role="cell"><div className="terminal-indication">
          {calibrated?
            <strong className="terminal-probability">{Math.round(Number(row.probability)*100)}% <span>validated {kind==="contraction"?"contraction":kind==="moves"?"relocation":"expansion"} likelihood</span></strong> :
            <strong className={`terminal-band terminal-band-${band.toLowerCase().replaceAll(" ","-")}`}>{item.score == null && officialWorkforceCue ? (row.warn_notice_count_24m>0?"WARN workforce notice":"Verified contraction") : item.score == null && procurementCue ? cueLabel : indicationLabel(item.score,item.sufficiency||undefined)}</strong>}
          <small>{calibrated?`${row.horizon_days||180}-day validated model`:item.score!=null?`Evidence score ${Number(item.score).toFixed(0)}/100 · not a probability`:officialWorkforceCue?"Source-verified workforce or closure evidence · not a probability":procurementCue?"Procurement research cue · not a probability":"Prediction not yet available"}</small>
        </div><strong className="terminal-evidence-label">{item.score == null && officialWorkforceCue ? (row.warn_notice_count_24m>0?"Official workforce notice":"Verified contraction") : item.score == null && procurementCue ? cueLabel : evidence.label}</strong>
          {item.score!=null && evidence.date?<small>Evidence observed {dateLabel(evidence.date)}</small>:null}
          {item.score!=null && evidence.sourceUrl?<a className="fq-table-action" href={evidence.sourceUrl} target="_blank" rel="noopener noreferrer">Original source ↗</a>:null}
          {item.explanation && item.explanation.length>140?<details className="fq-evidence-details"><summary>View evidence</summary><small>{item.explanation}</small></details>:<small>{item.explanation||(officialWorkforceCue?"Company-linked verified WARN, closure, or contraction evidence. Investigate locally." :procurementCue?cueExplanation:"Open company dossier for supporting sources.")}</small>}</td>
        <td data-label="Signal date" role="cell">{dateLabel(row.evidence_date)}<small>{row.evidence_date && row.evidence_date===row.latest_award_date && fewer?"Last award":row.evidence_date && row.evidence_date===row.latest_warn_date?"Notice published":row.evidence_date && row.evidence_date===row.supporting_evidence_date?"Supporting evidence":row.evidence_date && row.evidence_date===row.latest_transaction_date && procurementCue?"Contract action":calibrated?"Latest validated model record":"Evidence date not reported"}</small>{item.score!=null && item.date?<small>Assessed {dateLabel(item.date)}</small>:null}</td>
      </tr>;
    })}</tbody>
  </table></div>;
}

function Tabs({kind,values}:{kind:PredictionKind;values:MarketFilterValues}){
  const tabs: {kind:PredictionKind;href:string;label:string;index:string}[]=[
    {kind:"expansion",href:"/predicted-expansion",label:"Expansion intelligence",index:"01"},
    {kind:"contraction",href:"/predicted-contraction",label:"Retention intelligence",index:"02"},
  ];
  return <nav className="terminal-radar-tabs" aria-label="Intelligence categories">
    {tabs.map(t=><Link key={t.kind} href={marketHref(t.href,values)} className={kind===t.kind?"is-current":""}
      aria-current={kind===t.kind?"page":undefined}>
      {t.label}
      {kind===t.kind?<span className="terminal-tab-active" aria-hidden="true">●</span>:null}
    </Link>)}
    <Link href={marketHref("/companies",values)} className="terminal-radar-all">Company directory <span aria-hidden="true">↗</span></Link>
  </nav>;
}

export async function PredictionScreener({kind,searchParams,dashboard=false}:{
  kind:PredictionKind;searchParams:Promise<RawParams>;dashboard?:boolean;
}){
  const [raw,freshness]=await Promise.all([searchParams,getResearchFreshness()]);
  const input=parsePredictionInput({...raw,rank:raw.rank??"recent"});
  const copy=CONTENT[kind];
  const path=kind==="expansion"?"/predicted-expansion":kind==="moves"?"/predicted-moves":"/predicted-contraction";
  const values={...input};

  let data:Awaited<ReturnType<typeof searchPredictionCompanies>>|null=null;
  let industries:{slug:string;name:string}[]=[];
  let counties:string[]=[];
  let states:string[]=[];
  let canSave=false;
  let unavailable=!process.env.DATABASE_URL;
  if(!unavailable)try {
    const [viewer,options]=await Promise.all([
      resolveViewer(),getCompanyFilterOptions(input.country==="ALL"?undefined:input.country,input.state,input.county),
    ]);
    const r=await searchPredictionCompanies(kind,input,viewer.plan,viewer.userId);
    data=r;
    canSave=Boolean(viewer.user)&&can(viewer.plan,"saved_searches");
    industries=options.industries;
    counties=options.counties;
    states=options.states;
  } catch {unavailable=true;}

  const notices = !unavailable && kind!=="moves" && !(kind==="contraction"&&input.fewerAwards) && input.page===1 && input.rank==="recent" ? (await getRecentBusinessEvidence(kind,values,kind==="contraction"?25:12,true)).rows : [];
  const title = copy.title;
  const searchQuery=Object.fromEntries(Object.entries(raw).filter(([key,value])=>key!=="page" && typeof value==="string"));
  const awardParams=new URLSearchParams(searchQuery as Record<string,string>);
  if(input.fewerAwards)awardParams.delete("fewer_awards");else awardParams.set("fewer_awards","1");
  const sortHref=(rank:string)=>{const params=new URLSearchParams({...searchQuery,rank});return path+"?"+params.toString();};
  return <div className={`terminal-view bc-intelligence-view${dashboard?" bc-dashboard-mode":""}`}>
    {!dashboard ? <section className="terminal-heading">
      <div className="terminal-heading-main">
        <h1>{copy.headline}</h1>
        <p>{copy.purpose}</p>
      </div>
      <div className="terminal-heading-right">
        <span className="terminal-scope-label">CURRENT MARKET</span>
        <strong>{input.county ? `${input.county}${input.state?`, ${input.state}`:""}` : input.state? `${input.state} · all counties`:input.country==="US"?"United States":input.country==="ALL"?"All countries":input.country}</strong>
      </div>
    </section> : null}
    <Tabs kind={kind} values={values}/>
    <MarketFilterBar action={path} values={values} industries={industries} knownCounties={counties} otherStates={states} mode="radar" />
    <section className="terminal-result-pane">
      <div className="terminal-result-head">
        <div>
        <h2>{dashboard ? "Expansion watchlist" : title + " results"}</h2>
        <p>{unavailable
          ?"No unverified company or likelihood data is substituted while the source is disconnected."
          :input.rank==="recent"?"Newest source evidence first. Assessment dates are shown separately; unmatched source notices never receive a score.":"Validated probabilities appear first when available; other rows can show descriptive evidence or material changes in company-specific contract activity. A procurement cue is not a prediction."}</p></div>
        {!unavailable ? <div className="terminal-result-meta">
          <strong>{(data?.visibleTotal||0).toLocaleString()}</strong>
          <span>ranked companies</span>{notices.length?<small>+ {notices.length} source notices</small>:null}
        </div> : null}
      </div>
      {unavailable?<RankingsEmptyState variant={kind}/>:
        <>
          {data?.resultLimited?<PaywallNotice title={`Showing ${data.visibleTotal.toLocaleString()} ranked results`}>Additional company records and advanced analysis depend on your plan and available source coverage.</PaywallNotice>:null}
          <div className="fq-result-tools"><nav aria-label="Sort results" className="fq-result-sort">
            {kind==="contraction"?<><Link href={path+"?"+awardParams} aria-current={input.fewerAwards?"page":undefined}>{input.fewerAwards?"Fewer awards ×":"Fewer awards"}</Link><Link href={"/workforce-notices?"+new URLSearchParams({state:values.state||"",q:values.q||""})}>Workforce notices ↗</Link></>:null}
            <Link href={sortHref("recent")} aria-current={input.rank==="recent"?"page":undefined}>Newest</Link>
            <Link href={sortHref("evidence")} aria-current={input.rank==="evidence"?"page":undefined}>Strongest evidence</Link>
            <Link href={sortHref("likelihood")} aria-current={input.rank==="likelihood"?"page":undefined}>Validated likelihood</Link>
          </nav>{canSave?<SaveSearchButton query={{...searchQuery,_path:path}}/>:null}</div>
          <p className="fq-table-legend">Funding and new award counts compare the latest 12 months with the previous three-year annual average. Award-count changes are observed activity, not win probabilities.</p>
          <RankedSignalsTable kind={kind} rows={data?.rows||[]} notices={notices}/>
          {data?<Pagination page={data.page} pageSize={data.pageSize} total={data.visibleTotal} params={raw} basePath={path}/>:null}
        </>}
    </section>
    {notices.some(n=>n.source_system==="warn_index_public")?<p className="fq-workforce-link"><EvidenceAttribution/></p>:null}
    <ResearchFreshnessNote freshness={freshness} kind={kind} country={input.country}/>
    {kind==="expansion" ? <p className="fq-workforce-link"><Link href="/business-change?tab=growing">Browse documented business expansion →</Link></p> : kind==="contraction" ? <p className="fq-workforce-link"><Link href="/workforce-notices">Browse nationwide WARN notices →</Link></p> : null}
    <footer className="terminal-method-note">
      <span>Evidence standard</span>
      <p>Probability appears only for an active, validated model; otherwise ranking reflects source-evidence strength. <Link href="/methodology">Methodology</Link></p>
    </footer>
  </div>;
}
