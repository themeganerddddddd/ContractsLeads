import Link from "next/link";
import { query } from "@/lib/db";
import { US_STATES } from "@/lib/us-states";

export const dynamic="force-dynamic";
export const metadata={title:"US WARN notices and layoff announcements",description:"Research published US workforce reduction and closure notices by state, employer and date. Original state sources and coverage dates included.",alternates:{canonical:"/workforce-notices"}};
type Params=Record<string,string|string[]|undefined>;
type Notice={id:string;employer:string;state:string;city:string;county:string;notice_date:string;effective_date:string|null;workers:string|null;category:string;source_url:string};
type Snapshot={count:number;states:number;latest:string;snapshot_checked:string};
export default async function WorkforceNotices({searchParams}:{searchParams:Promise<Params>}){
 const raw=await searchParams;
 const q=typeof raw.q==="string"?raw.q.trim().slice(0,100):"";
 const state=typeof raw.state==="string"&&/^[A-Z]{2}$/.test(raw.state)?raw.state:"";
 const category=typeof raw.category==="string"&&["Layoff","Closure","Non-WARN","Notice"].includes(raw.category)?raw.category:"";
 const page=Math.min(500,Math.max(1,Number.parseInt(typeof raw.page==="string"?raw.page:"1",10)||1));
 let rows:Notice[]=[];let snapshot:Snapshot|null=null;let total=0;let available=false;
 try{
  const [meta]=await query<{metadata:Snapshot}>(`SELECT metadata FROM source_checkpoints WHERE source_system='warn_index_public' AND checkpoint_key='snapshot' AND status='success'`);
  snapshot=meta?.metadata||null;
  const where=`source_system='warn_index_public' AND checkpoint_key LIKE 'notice:%' AND status='success' AND ($1='' OR metadata->>'state'=$1) AND ($2='' OR strpos(lower(metadata->>'employer'),lower($2))>0) AND ($3='' OR metadata->>'category'=$3)`;
  const [count]=await query<{n:string}>(`SELECT count(*)::text n FROM source_checkpoints WHERE ${where}`,[state,q,category]);
  total=Number(count?.n||0);
  rows=await query<Notice>(`SELECT checkpoint_key AS id,metadata->>'employer' AS employer,metadata->>'state' AS state,metadata->>'city' AS city,metadata->>'county' AS county,metadata->>'notice_date' AS notice_date,metadata->>'effective_date' AS effective_date,metadata->>'workers' AS workers,metadata->>'category' AS category,metadata->>'source_url' AS source_url FROM source_checkpoints WHERE ${where} ORDER BY metadata->>'notice_date' DESC,checkpoint_key LIMIT 50 OFFSET $4`,[state,q,category,(page-1)*50]);
  available=true;
 }catch{}
 const href=(n:number)=>"/workforce-notices?"+new URLSearchParams({q,state,category,page:String(n)}).toString();
 return <div className="fq-research-page">
  <section className="page-heading"><p className="eyebrow">WORKFORCE INTELLIGENCE</p><h1>WARN notices and workforce changes</h1><p>Investigate reported layoffs and closures. A filed notice is not proof that a reduction occurred; employer names are not automatically matched to company profiles.</p></section>
  <div className="fq-freshness-note"><strong>{snapshot? snapshot.count.toLocaleString()+" stored notices across "+snapshot.states+" jurisdictions":"Snapshot coverage not yet available"}</strong>{snapshot?<span>Latest notice: {snapshot.latest} · Snapshot checked: {snapshot.snapshot_checked}</span>:null}<Link href="/predicted-contraction">Company retention screener →</Link></div>
  <form className="fq-research-search" method="get"><label>Employer<input name="q" defaultValue={q} placeholder="Search employer name"/></label><label>State<select name="state" defaultValue={state}><option value="">All states</option>{US_STATES.map(([code,name])=><option key={code} value={code}>{name}</option>)}</select></label><label>Notice type<select name="category" defaultValue={category}><option value="">All notices</option><option>Layoff</option><option>Closure</option><option>Non-WARN</option><option value="Notice">Unspecified</option></select></label><button className="button primary" type="submit">Search notices</button></form>
  <div className="official-source-section"><div className="official-source-header"><div><h2>{available?total.toLocaleString()+" matching notices":"Notices unavailable"}</h2><p>Recent-year research snapshot, refreshed as the weekly public dataset changes. Verify revisions with the state agency before outreach.</p></div></div>
  {rows.length?<div className="official-source-table-wrap"><table className="data-table official-source-table"><thead><tr><th>Filed</th><th>Employer</th><th>Location</th><th>Notice type</th><th>Workers reported</th><th>Effective date</th><th>Source</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td>{row.notice_date}</td><td><Link href={"/companies?q="+encodeURIComponent(row.employer)}>{row.employer}</Link></td><td>{[row.city||row.county,row.state].filter(Boolean).join(", ")}</td><td>{row.category}</td><td>{row.workers===null?"Not reported":Number(row.workers).toLocaleString()}</td><td>{row.effective_date||"Not reported"}</td><td>{/^https:\/\//i.test(row.source_url)?<a href={row.source_url} target="_blank" rel="noreferrer">State source ↗</a>:null}</td></tr>)}</tbody></table></div>:<p className="official-source-note">{available&&snapshot?"No notices match these filters.":"The first verified snapshot is not available yet."}</p>}
  <div className="official-source-pagination"><span>Page {page}</span><div>{page>1?<Link href={href(page-1)}>← Previous</Link>:null}{page*50<total?<Link href={href(page+1)}>Next →</Link>:null}</div></div>
  <p className="official-source-disclaimer">Source: <a href="https://warnindex.com" target="_blank" rel="noreferrer">WARN Index</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. FirmQuarry filters, normalizes and omits estimated effective dates. This feed is separate from the directly verified company retention assessments.</p></div>
 </div>;
}
