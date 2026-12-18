import {MarketAlerts} from "@/components/MarketAlerts";
import {SavedGroups} from "@/components/DeskTools";

import {Recent} from "@/components/DeskTools";
import {Preferences} from "@/components/Preferences";
import {PortfolioFeed} from "@/components/PortfolioFeed";
import {query} from "@/lib/db";
import {can} from "@/lib/entitlements";
import {digestAvailable} from "@/lib/config";
import {Suspense} from "react";
import {RecentBusinessEvidence,getRecentBusinessEvidence} from "@/components/RecentBusinessEvidence";
import {OfficialContractsExplorer} from "@/components/OfficialContractsExplorer";
import {assessProcurementMomentum} from "@/lib/procurement-baseline";
import {ResearchHome,type HomeSignal} from "@/components/ResearchHome";
import {parsePredictionInput,searchPredictionCompanies,type PredictionCompanyRow} from "@/lib/company-intelligence";
import {getResearchFreshness} from "@/lib/research-freshness";
import {resolveViewer} from "@/lib/plan";
type RawParams=Record<string,string|string[]|undefined>;
export const dynamic="force-dynamic";
function signal(row:PredictionCompanyRow,type:HomeSignal["type"]):HomeSignal {
 const components=type==="expansion"?row.expansion_components:type==="movement"?row.relocation_components:row.contraction_components;
 const supported=components?.destination_claim_supported===true && components.destination && typeof components.destination==="object" ? components.destination as Record<string,unknown>:null;
 const score=type==="expansion"?row.expansion_score:type==="movement"?row.relocation_score:row.contraction_score;
 const date=type==="expansion"?row.expansion_date:type==="movement"?row.relocation_date:row.contraction_date;
 const validated=row.probability_eligible===true && row.model_status==="active" && row.prediction_sufficiency==="sufficient" && row.probability!=null;
 const momentum=assessProcurementMomentum({current:row.obligations_12m,annualBaseline:row.obligations_baseline_annual,baselineSupported:row.baseline_supported});
 const cue=type==="contraction"&&row.warn_notice_count_24m>0?"Official workforce notice":type==="contraction"&&row.has_confirmed_contraction?"Documented contraction":type==="expansion"&&momentum.status==="above"?"Above-normal contracts":type==="contraction"&&momentum.status==="below"?"Below-normal contracts":type==="contraction"&&row.award_baseline_supported&&Number(row.new_awards_baseline_annual)>row.new_awards_12m?"Fewer new awards":null;
 return {id:row.id,name:row.canonical_name,slug:row.slug,sector:row.industry_name||"Industry not reported",location:row.location_label||"Not reported",
   observedState:row.location_state||"",observedCounty:row.location_county||"",signalDate:row.evidence_date||"",
   score,cue,probability:validated?row.probability:null,verifiedDestination:supported?Object.values(supported).filter(Boolean).join(", "):null,destinationState:typeof supported?.state==="string"?supported.state.toUpperCase():null,type};
}
export default async function WorkspacePage({searchParams}:{searchParams:Promise<RawParams>}){
 const [raw,freshness]=await Promise.all([searchParams,getResearchFreshness()]);const viewer=process.env.DATABASE_URL?await resolveViewer().catch(()=>null):null;
 const owner=viewer?.userId;
 const [prefs]=owner?await query("SELECT state,industry,frequency,last_visit::text FROM fq_preferences WHERE user_id=$1",[owner]).catch(()=>[]):[];
 const options=owner?await query<{slug:string;name:string}>("SELECT slug,name FROM industries ORDER BY name").catch(()=>[]):[];
 const values=parsePredictionInput({...(!Object.keys(raw).length?{state:prefs?.state,industry:prefs?.industry}:{}),...raw,rank:raw.rank??"recent"});
 let signals:HomeSignal[]=[];let hasDatabase=false;let totals={expansion:0,contraction:0};
 if(process.env.DATABASE_URL)try{
   if(!viewer)throw new Error("Viewer unavailable");
   const [expansion,contraction]=await Promise.all([
    searchPredictionCompanies("expansion",{...values,page:1},viewer.plan,viewer.userId),
    searchPredictionCompanies("contraction",{...values,page:1},viewer.plan,viewer.userId)]);
   totals={expansion:expansion.visibleTotal,contraction:contraction.visibleTotal};
   signals=[...expansion.rows.map(r=>signal(r,"expansion")),...contraction.rows.map(r=>signal(r,"contraction"))];
   if(values.rank==="recent"){
     const sourceKinds=["expansion","contraction"] as const;
     const sources=await Promise.all(sourceKinds.map(kind=>getRecentBusinessEvidence(kind,values,5,true)));
     for(const [index,{rows:notices}] of sources.entries()){
       const type=sourceKinds[index];
       signals.push(...notices.map(n=>({id:n.id,name:n.observed_name||n.title,slug:"",sector:type==="contraction"?(n.source_system==="warn_index_public"?"Indexed workforce notice":"Official workforce notice"):"Official expansion record",location:[n.city,n.state].filter(Boolean).join(", ")||"Not reported",observedState:n.state||"",observedCounty:n.county||"",signalDate:n.date,score:null,cue:type==="contraction"?(n.event_type==="non_warn"?"Indexed non-WARN · match unverified":n.source_system==="warn_index_public"?"Indexed WARN · match unverified":"Official WARN · match unverified"):"Reported expansion · match unverified",probability:null,verifiedDestination:null,destinationState:null,type,sourceNotice:true})));
     }
     signals.sort((a,b)=>b.signalDate.localeCompare(a.signalDate));
   }
   // Attraction considers companies outside the target, but only with a supported destination.
   // This is a bounded first-page research sample, not an exhaustive national candidate universe.
   if(values.state){
     const national=await searchPredictionCompanies("expansion",{...values,state:undefined,county:undefined,city:undefined,page:1},viewer.plan,viewer.userId).catch(()=>null);
     const seen=new Set(signals.filter(s=>s.type==="expansion").map(s=>s.id));
     for(const item of national?.rows||[]){
       const prospect=signal(item,"expansion");
       if(prospect.verifiedDestination && !seen.has(prospect.id)){signals.push(prospect);seen.add(prospect.id);}
     }
   }
   hasDatabase=true;
 }catch{hasDatabase=false;}
 return <><SavedGroups/><Recent/>{owner&&viewer?<><Preferences state={prefs?.state||""} industry={prefs?.industry||""} industries={options} frequency={prefs?.frequency||"none"} enabled={can(viewer.plan,"company_watches")&&digestAvailable()}/>{prefs?.state||prefs?.industry?<MarketAlerts owner={owner} limit={4}/>:null}{can(viewer.plan,"company_watches")?<PortfolioFeed owner={owner} since={prefs?.last_visit} limit={5}/>:null}</>:null}<ResearchHome values={values} signals={signals} hasDatabase={hasDatabase} totals={totals} freshness={freshness}/><div className="fq-recent-grid"><RecentBusinessEvidence kind="expansion" values={values} limit={3}/><RecentBusinessEvidence kind="contraction" values={values} limit={3}/></div><Suspense fallback={<p className="fq-freshness-note">Loading recent official federal awards…</p>}><OfficialContractsExplorer compact/></Suspense></>;
}
