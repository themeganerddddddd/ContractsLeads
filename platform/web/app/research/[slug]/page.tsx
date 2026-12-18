import {CiteReport} from "@/components/PreviewActions";
import {StateMap} from "@/components/StateMap";
import {metroFile} from "@/lib/metro-areas";
import Link from "next/link";
import {notFound} from "next/navigation";
import {reports,type Report} from "@/lib/research-reports";
import {topics,change} from "@/lib/research-topics";
import {publicAppUrl} from "@/lib/config";
import {dateLabel,money} from "@/lib/format";
export const dynamic="force-dynamic";
type Props={params:Promise<{slug:string}>};
function summary(report:Report){
 const [first,second]=report.rows;
 return `From ${dateLabel(first.start)} through ${dateLabel(first.finish)}, ${first.name} led FirmQuarry’s ranking with ${money(first.amount)} in net federal obligations ${first.awards===1?"on one award":"across "+first.awards.toLocaleString("en-US")+" distinct awards"}. ${second.name} followed with ${money(second.amount)}.`;
}
export async function generateMetadata({params}:Props){
 const {slug}=await params;
 const report=(await reports()).find(r=>r.slug===slug);
 if(!report)return {robots:{index:false}};
 return {title:report.title,description:summary(report),alternates:{canonical:"/research/"+slug}};
}
function official(source:string|null){
 try{const url=new URL(source||"");if(url.protocol==="https:"&&url.hostname.endsWith(".gov"))return url.href;}catch{}
 return null;
}
export default async function ReportPage({params}:Props){
 const {slug}=await params;
 if(!topics.some(t=>t.slug===slug))notFound();
 const all=await reports();
 const report=all.find(r=>r.slug===slug);
 if(!report)return <section className="fr-page"><h1>Report unavailable</h1><p>There are too few records to display or the data service is unavailable.</p><Link href="/research">Browse research →</Link></section>;
 const first=report.rows[0];
 const url=publicAppUrl()+"/research/"+slug;
 const schema={"@context":"https://schema.org","@type":"Dataset",name:report.title,url,description:summary(report),creator:{"@type":"Organization",name:"FirmQuarry",url:publicAppUrl()},temporalCoverage:first.start+"/"+first.finish,variableMeasured:["Net federal obligations (USD)","Distinct awards with recorded transactions"],isBasedOn:"https://www.usaspending.gov/"};
 return <article className="fr-page">
 <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema).replace(/</g,"\\u003c")}}/>
 <Link href="/research">← All research</Link>
 <h1>{report.title}</h1>
 <p>{summary(report)}</p>
 <p className="fr-period">FirmQuarry Research · Latest transaction among these rows on {dateLabel(report.latest)} · <a href="#methods">Methodology</a></p>
 {report.other?<p className="fr-period">The ranking covers named industries. An additional {money(report.other.amount)} in net funding was classified as “Other” and excluded.</p>:null}
 {report.group==="State"&&<StateMap rows={report.rows.map(({slug,name,amount,prior,awards,sample})=>({slug,name,amount,prior,awards,sample}))} details={all.flatMap(t=>"state" in t?[t.state]:[])}/>}
 <CiteReport title={report.title} through={dateLabel(first.finish)} url={url}/>
 <div className="fr-scroll" role="region" aria-label="Contract rankings" tabIndex={0}><table>
 <thead><tr>{["Rank",report.group,"Net funding","Prior year","Change","Awards","Example award"].map(x=><th scope="col" key={x}>{x}</th>)}</tr></thead>
 <tbody>{report.rows.map((r,i)=>{
 const source=official(r.source);
 const href=report.group==="Company"?"/company/"+r.slug:report.group==="Industry"?"/industry/"+r.slug:report.group==="Metro"&&all.some(t=>t.slug==="metro-"+r.slug)?"/research/metro-"+r.slug:null;
 const delta=change(Number(r.amount),r.prior==null?null:Number(r.prior));
 return <tr key={r.slug} id={"work-"+r.slug}><td>{i+1}</td><th scope="row">{href?<Link href={href}>{r.name}</Link>:r.name}</th>
 <td><strong>{money(r.amount)}</strong><div className="fr-bar" style={{width:(100*Number(r.amount)/Number(first.amount))+"%"}}/></td>
 <td>{r.prior==null?"—":money(r.prior)}</td><td className={delta.startsWith("+")?"fr-up":delta==="—"||delta==="0%"?"":"fr-down"}>{delta}</td><td>{r.awards.toLocaleString("en-US")}</td>
 <td><Link href={"/contract/"+r.sample}>Record</Link>{source?<> · <a href={source}>Source ↗</a></>:null}</td></tr>;
 })}</tbody></table></div>
 <section id="methods"><h2>How to read the ranking</h2>
 <p>FirmQuarry ranks up to {report.group==="Metro"?"50 metropolitan areas":report.group==="State"?"50":"20"} {report.group==="Company"?"contractors":report.group==="State"?"states and DC":report.group==="Metro"?"":"industries"} with positive net funding in its federal contract records. We sum obligations and subtract deobligations by transaction date. Funding can include adjustments to older awards and differs from company revenue. Each award counts once per row. The example is the award with the largest net funding in that row.</p>
 {report.group==="Metro"||"metro" in report?<p>We match the reported work state and county code to the <a href={metroFile}>July 2023 Census metro delineations</a>. We exclude unmatched counties and work outside U.S. metro areas in the 50 states and DC. Linked metros have contractor rankings. <Link href="/research/federal-contracts-by-metro">Compare metros →</Link></p>:null}
 <p>{report.group==="Metro"||"metro" in report?"The work location may differ from the recipient address.":report.group==="Industry"?"We group contracts by the award’s primary industry and exclude unclassified awards.":report.group==="State"||"state" in report?"We use the reported state of contract performance. Company headquarters may be elsewhere. Records without a matching state are excluded.":"We group awards by recipient company in FirmQuarry."} The prior year starts {dateLabel(first.previous)} and ends immediately before {dateLabel(first.start)}. A dash indicates missing data or a nonpositive comparison base. Changes can reflect uneven reporting coverage.</p>
 <p>Rankings refresh hourly on request. Source agencies can report late or revise transactions. <Link href="/coverage">Coverage</Link> · <Link href="/methodology">Methodology</Link> · <Link href="/contracts">Explore contracts →</Link></p></section>
 </article>;
}
