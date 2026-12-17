import Link from "next/link";
import { compactMoney,dateLabel } from "@/lib/format";
import { reports } from "@/lib/research-reports";
export async function ResearchList({home=false}:{home?:boolean}){
 const data=await reports();
 if(!data.length)return <p>Rankings are temporarily unavailable. <Link href="/contracts">Browse federal contract records →</Link></p>;
 return <>
 <p className="fr-period">Net obligations from {dateLabel(data[0].rows[0].start)} through {dateLabel(data[0].rows[0].finish)} in FirmQuarry’s records</p>
 <div className="fr-list">{data.slice(0,home?3:data.length).map(report=>{
 const lead=report.rows[0];
 return <Link className="fr-story" key={report.slug} href={"/research/"+report.slug}>
 <span>{report.label} <b aria-hidden="true">↗</b></span>
 <h3>{report.title}</h3>
 <strong>{compactMoney(lead.amount)}</strong>
 <p>{lead.name} leads the ranking</p>
 </Link>;
 })}</div></>;
}
