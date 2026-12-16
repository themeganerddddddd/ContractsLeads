import Link from "next/link";
import { query } from "@/lib/db";

export const dynamic="force-dynamic";
export const metadata={title:"SEC corporate filings and offering notices",description:"Explore source-linked SEC EDGAR disclosures, public offering notices and corporate filings by issuer and filing date.",alternates:{canonical:"/corporate-filings"}};
type Filing={id:string;name:string;cik:string;form:string;filed:string;source_url:string};
type Params=Record<string,string|string[]|undefined>;
const forms=["D","D/A","8-K","8-K/A","S-1","S-1/A","F-1","F-1/A","10-K","10-Q","6-K"];
export default async function CorporateFilings({searchParams}:{searchParams:Promise<Params>}){
 const raw=await searchParams;const q=typeof raw.q==="string"?raw.q.trim().slice(0,100):"";
 const form=typeof raw.form==="string"&&forms.includes(raw.form)?raw.form:"";
 const page=Math.min(500,Math.max(1,Number.parseInt(typeof raw.page==="string"?raw.page:"1",10)||1));
 let rows:Filing[]=[];let total=0;let latest:string|null=null;let available=false;
 try{
 const where=`source_system='sec_public_discovery' AND checkpoint_key LIKE 'filing:%' AND status='success' AND ($1='' OR metadata->>'form'=$1) AND ($2='' OR strpos(lower(metadata->>'name'),lower($2))>0 OR metadata->>'cik'=$2)`;
 const [count]=await query<{n:string;latest:string|null}>(`SELECT count(*)::text n,max(metadata->>'filed') latest FROM source_checkpoints WHERE ${where}`,[form,q]);
 total=Number(count?.n||0);latest=count?.latest||null;
 rows=await query<Filing>(`SELECT checkpoint_key id,metadata->>'name' name,metadata->>'cik' cik,metadata->>'form' form,metadata->>'filed' filed,metadata->>'source_url' source_url FROM source_checkpoints WHERE ${where} ORDER BY metadata->>'filed' DESC,checkpoint_key LIMIT 50 OFFSET $3`,[form,q,(page-1)*50]);available=true;
 }catch{}
 const href=(n:number)=>"/corporate-filings?"+new URLSearchParams({q,form,page:String(n)}).toString();
 return <div className="fq-research-page"><section className="page-heading"><p className="eyebrow">CORPORATE INTELLIGENCE</p><h1>Corporate filings and offering notices</h1><p>Discover public SEC disclosures by company, issuer identifier and filing type. Form D is an offering notice, not confirmed funding raised. A filing is not proof of a completed expansion or transaction.</p></section>
 <div className="fq-freshness-note"><strong>{available?total.toLocaleString()+" matching stored filings":"Filings unavailable"}</strong>{latest?<span>Latest matching filing: {latest}</span>:null}<a href="https://www.sec.gov/search-filings" target="_blank" rel="noreferrer">Official SEC search ↗</a></div>
 <form className="fq-research-search" method="get"><label>Issuer or CIK<input name="q" defaultValue={q} placeholder="Search issuer"/></label><label>Form<select name="form" defaultValue={form}><option value="">All supported forms</option>{forms.map(f=><option key={f}>{f}</option>)}</select></label><button type="submit" className="button primary">Search filings</button></form>
 <div className="official-source-section"><div className="official-source-header"><div><h2>Recent EDGAR disclosures</h2><p>Issuer names are reported by the SEC and not automatically assigned to FirmQuarry legal entities. Use the original filing to confirm terms and outcomes.</p></div></div>
 {rows.length?<div className="official-source-table-wrap"><table className="data-table official-source-table"><thead><tr><th>Filed</th><th>Issuer</th><th>CIK</th><th>Form</th><th>Original filing</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td>{row.filed}</td><td><Link href={"/companies?q="+encodeURIComponent(row.name)}>{row.name}</Link></td><td>{row.cik}</td><td>{row.form}</td><td>{row.source_url?.startsWith("https://www.sec.gov/Archives/")?<a href={row.source_url} target="_blank" rel="noreferrer">SEC filing ↗</a>:null}</td></tr>)}</tbody></table></div>:<p className="official-source-note">{available?"No stored filings match this search.":"The filing index could not be loaded."}</p>}
 <div className="official-source-pagination"><span>Page {page}</span><div>{page>1?<Link href={href(page-1)}>← Previous</Link>:null}{page*50<total?<Link href={href(page+1)}>Next →</Link>:null}</div></div></div></div>;
}
