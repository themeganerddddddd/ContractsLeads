import Link from "next/link";

import { RecentBusinessEvidence } from "@/components/RecentBusinessEvidence";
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
import { compactMoney, dateLabel, reported } from "@/lib/format";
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
    purpose:"Prioritize retention outreach using supported contraction, closure and workforce-change indicators—not an isolated contract reduction.",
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

function evidenceLabel(components:Record<string,unknown>|null){
  const items=Array.isArray(components?.items)?components.items:[];
  const first=items[0];
  if(first && typeof first==="object" && "label" in first) return String(first.label);
  return "Source-backed activity pattern";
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

function RankedSignalsTable({kind,rows,page}:{kind:PredictionKind;rows:PredictionCompanyRow[];page:number}){
  if(!rows.length) return <section className="terminal-empty">
    <div className="terminal-empty-symbol">—</div>
    <h2>No ranked signals match these filters.</h2>
    <p>No source-backed assessments were returned for this category and geography. This does not prove that no companies will {kind === "moves" ? "relocate" : kind === "contraction" ? "contract" : "expand"}. Try a broader market or see recorded business events instead.</p>
    <Link className="fq-empty-fallback-link" href={kind === "moves" ? "/business-change?tab=moving" : kind === "contraction" ? "/business-change?tab=shrinking" : "/business-change?tab=growing"}>Browse documented {kind === "moves" ? "moves" : kind === "contraction" ? "contractions" : "growth"} instead ↗</Link>
  </section>;
  return <div className="terminal-table-scroll"><table className="terminal-table terminal-ranking-table">
    <thead><tr>
      <th scope="col">Rank</th><th scope="col">Company</th><th scope="col">Industry</th>
      <th scope="col">Contracts vs. normal</th>
      {kind==="contraction"?<th scope="col">WARN / retention alerts</th>:null}
      <th scope="col">Likelihood / indication</th><th scope="col">Key evidence</th>
      <th scope="col">12M obligations</th><th scope="col">Latest recorded signal</th><th scope="col" aria-label="Open company"/>
    </tr></thead>
    <tbody>{rows.map((row,index)=>{
      const item=assessment(row,kind);
      const calibrated =
        row.probability_eligible === true &&
        row.model_status === "active" &&
        row.prediction_sufficiency === "sufficient" &&
        row.probability != null;
      const band=evidenceBand(item.score);
      const contract = assessProcurementMomentum({current:row.obligations_12m,annualBaseline:row.obligations_baseline_annual,baselineSupported:row.baseline_supported});
      const procurementCue = kind === "moves" ? row.new_work_states_12m > 0 : kind === "expansion" ? contract.status === "above" : contract.status === "below";
      const officialWorkforceCue = kind === "contraction" && (row.warn_notice_count_24m>0 || row.has_confirmed_contraction);
      const cueLabel = kind === "moves" ? "New contract work geography" : kind === "expansion" ? "Above-normal contracts" : "Below-normal contracts";
      const cueExplanation = kind === "moves"
        ? `${row.new_work_states_12m} newly observed out-of-state work-performance market(s), not verified relocation destinations`
        : contract.relativeChangePct === null ? "No company-specific baseline" :
          `${contract.relativeChangePct > 0 ? "+" : ""}${contract.relativeChangePct.toFixed(0)}% net obligations vs own prior 3-year annual normal`;
      return <tr key={row.id}>
        <td className="terminal-rank">#{String((page-1)*25+index+1).padStart(2,"0")}</td>
        <td className="terminal-company"><Link href={`/company/${row.slug}?focus=${kind==="moves"?"relocation":kind}`}>{row.canonical_name}</Link>
          <small>{row.legal_name !== row.canonical_name ? row.legal_name : "Company dossier"} · {reported(row.location_label)}</small></td>
        <td>{reported(row.industry_name)}</td>
        <td className="fq-momentum-table-cell fq-primary-contract-cell">{(() => {
          const baseline=assessProcurementMomentum({current:row.obligations_12m,annualBaseline:row.obligations_baseline_annual,baselineSupported:row.baseline_supported});
          return <>
            <strong className={`fq-momentum-label fq-momentum-${baseline.status}`}>{baseline.status==="insufficient"?"History limited":baseline.relativeChangePct==null?"—":`${baseline.relativeChangePct>0?"+":""}${baseline.relativeChangePct.toFixed(0)}%`}</strong>
            <small>12M {compactMoney(row.obligations_12m)} · 3Y annual normal {baseline.status==="insufficient"?"unknown":compactMoney(row.obligations_baseline_annual)}</small>
          </>;
        })()}</td>
        {kind==="contraction"?<td className="fq-warn-column">{row.warn_notice_count_24m>0?<>
          <strong className="fq-warn-alert">Official WARN · {row.warn_notice_count_24m}</strong>
          <small>{row.warn_jobs_affected_24m>0?`${row.warn_jobs_affected_24m.toLocaleString()} reported affected jobs`:"Workforce notice recorded"}</small>
          {row.latest_warn_source_url ? <a href={row.latest_warn_source_url} target="_blank" rel="noopener noreferrer">Official notice ↗</a> : null}
        </>:row.has_confirmed_contraction?<strong className="fq-confirmed-risk">Verified location contraction</strong>:<span className="fq-no-warn">No verified WARN</span>}</td>:null}
        <td><div className="terminal-indication">
          {calibrated?
            <strong className="terminal-probability">{Math.round(Number(row.probability)*100)}% <span>calibrated</span></strong> :
            <strong className={`terminal-band terminal-band-${band.toLowerCase().replaceAll(" ","-")}`}>{item.score == null && officialWorkforceCue ? (row.warn_notice_count_24m>0?"WARN workforce notice":"Verified contraction") : item.score == null && procurementCue ? cueLabel : indicationLabel(item.score,item.sufficiency||undefined)}</strong>}
          <small>{calibrated?`${row.horizon_days||180}-day validated model`:item.score!=null?`Evidence score ${Number(item.score).toFixed(0)}/100 · not a probability`:officialWorkforceCue?"Source-verified workforce or closure evidence · not a probability":procurementCue?"Procurement research cue · not a probability":"Prediction not yet available"}</small>
        </div></td>
        <td><strong className="terminal-evidence-label">{item.score == null && officialWorkforceCue ? (row.warn_notice_count_24m>0?"Official workforce notice":"Verified contraction") : item.score == null && procurementCue ? cueLabel : evidenceLabel(item.components)}</strong>
          <small>{item.explanation||(officialWorkforceCue?"Company-linked verified WARN, closure, or contraction evidence. Investigate locally." :procurementCue?cueExplanation:"Open company dossier for supporting sources.")}</small></td>
        <td className="terminal-money">{compactMoney(row.obligations_12m)}<small>Net in previous 12 months</small></td>
        <td>{dateLabel(row.evidence_date || item.date || (procurementCue ? row.latest_transaction_date : null))}</td><td className="terminal-chevron"><Link href={`/company/${row.slug}?focus=${kind==="moves"?"relocation":kind}`} aria-label={`View ${row.canonical_name}`}>↗</Link></td>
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
      <span className="terminal-tab-index">{t.index}</span>{t.label}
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
  let unavailable=!process.env.DATABASE_URL;
  if(!unavailable)try {
    const [viewer,options]=await Promise.all([
      resolveViewer(),getCompanyFilterOptions(input.country==="ALL"?undefined:input.country,input.state,input.county),
    ]);
    const r=await searchPredictionCompanies(kind,input,viewer.plan,viewer.userId);
    data=r;
    industries=options.industries;
    counties=options.counties;
    states=options.states;
  } catch {unavailable=true;}

  const title = copy.title;
  return <div className={`terminal-view bc-intelligence-view${dashboard?" bc-dashboard-mode":""}`}>
    {!dashboard ? <section className="terminal-heading">
      <div className="terminal-heading-main">
        <p className="terminal-eyebrow"><span className="terminal-greenline"/> INTELLIGENCE / {copy.index}</p>
        <h1>{copy.headline}</h1>
        <p>{copy.purpose}</p>
      </div>
      <div className="terminal-heading-right">
        <span className="terminal-scope-label">CURRENT MARKET</span>
        <strong>{input.county ? `${input.county}${input.state?`, ${input.state}`:""}` : input.state? `${input.state} · all counties`:input.country==="US"?"United States":input.country==="ALL"?"All countries":input.country}</strong>
      </div>
    </section> : null}
    <Tabs kind={kind} values={values}/>
    <ResearchFreshnessNote freshness={freshness}/>
    <MarketFilterBar action={path} values={values} industries={industries} knownCounties={counties} otherStates={states} mode="radar" />
    {kind!=="moves" ? <RecentBusinessEvidence kind={kind} values={values}/> : null}
    <section className="terminal-result-pane">
      <div className="terminal-result-head">
        <div><p className="terminal-eyebrow">{copy.index} / RANKED {copy.signal.toUpperCase()} INTELLIGENCE</p>
        <h2>{dashboard ? "Expansion watchlist" : title + " · ranked companies"}</h2>
        <p>{unavailable
          ?"No unverified company or likelihood data is substituted while the source is disconnected."
          :input.rank==="recent"?"Newest recorded signal dates first. Change the sort to compare evidence strength or validated likelihood where available. A procurement cue is not a prediction.":"Validated probabilities appear first when available; other rows can show descriptive evidence or material changes in company-specific contract activity. A procurement cue is not a prediction."}</p></div>
        {!unavailable ? <div className="terminal-result-meta">
          <strong>{(data?.visibleTotal||0).toLocaleString()}</strong>
          <span>visible signals</span>
        </div> : null}
      </div>
      {unavailable?<RankingsEmptyState variant={kind}/>:
        <>
          {data?.resultLimited?<PaywallNotice title={`Showing ${data.visibleTotal.toLocaleString()} ranked results`}>Additional company records and advanced analysis depend on your plan and available source coverage.</PaywallNotice>:null}
          <RankedSignalsTable kind={kind} rows={data?.rows||[]} page={data?.page||1}/>
          {data?<Pagination page={data.page} pageSize={data.pageSize} total={data.visibleTotal} params={raw}/>:null}
        </>}
    </section>
    <footer className="terminal-method-note">
      <span>Evidence standard</span>
      <p>Probability appears only for an active, validated model; otherwise ranking reflects source-evidence strength. <Link href="/methodology">Methodology</Link></p>
    </footer>
  </div>;
}
