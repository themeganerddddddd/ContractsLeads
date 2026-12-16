import { ResearchHome, type HomeSignal } from "@/components/ResearchHome";
import { parsePredictionInput, searchPredictionCompanies, type PredictionCompanyRow } from "@/lib/company-intelligence";
import { resolveViewer } from "@/lib/plan";
import { assessProcurementMomentum } from "@/lib/procurement-baseline";

type RawParams=Record<string,string|string[]|undefined>;
export const dynamic="force-dynamic";

function signal(row:PredictionCompanyRow,kind:"expansion"|"contraction"):HomeSignal {
  const score=kind==="expansion"?row.expansion_score:row.contraction_score;
  const components=kind==="expansion"?row.expansion_components:row.contraction_components;
  const first=Array.isArray(components?.items)?components.items[0]:null;
  const momentum=assessProcurementMomentum({current:row.obligations_12m,annualBaseline:row.obligations_baseline_annual,baselineSupported:row.baseline_supported});
  const warn=kind==="contraction"&&row.warn_notice_count_24m>0;
  const cue=kind==="expansion"?momentum.status==="above":momentum.status==="below";
  const calibrated=row.probability_eligible===true&&row.model_status==="active"&&row.prediction_sufficiency==="sufficient"&&row.probability!=null;
  const evidence=warn?"Official workforce notice":kind==="contraction"&&row.has_confirmed_contraction?"Documented contraction":first&&typeof first==="object"&&"label" in first?String(first.label):cue?"Contract activity vs. historical baseline":score!=null?"Source-backed assessment":"Review supporting evidence";
  return {id:row.id,name:row.canonical_name,slug:row.slug,sector:row.industry_name,location:row.location_label,date:row.latest_evidence_date,score,probability:calibrated?row.probability:null,evidence,kind};
}

export default async function WorkspacePage({searchParams}:{searchParams:Promise<RawParams>}){
  const values={...parsePredictionInput(await searchParams),rank:"recent" as const,page:1};
  let expansion:HomeSignal[]|null=null,retention:HomeSignal[]|null=null;
  let expansionTotal:number|null=null,retentionTotal:number|null=null;
  if(process.env.DATABASE_URL)try{
    const viewer=await resolveViewer();
    const [growth,risk]=await Promise.allSettled([
      searchPredictionCompanies("expansion",values,viewer.plan,viewer.userId),
      searchPredictionCompanies("contraction",values,viewer.plan,viewer.userId)
    ]);
    if(growth.status==="fulfilled"){expansion=growth.value.rows.map(r=>signal(r,"expansion"));expansionTotal=growth.value.visibleTotal;}
    if(risk.status==="fulfilled"){retention=risk.value.rows.map(r=>signal(r,"contraction"));retentionTotal=risk.value.visibleTotal;}
  }catch{/* Unavailable data is distinct from zero results. */}
  return <ResearchHome values={values} expansion={expansion} retention={retention} expansionTotal={expansionTotal} retentionTotal={retentionTotal}/>;
}
