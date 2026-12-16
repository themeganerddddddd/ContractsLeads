import Link from "next/link";
import { OfficialAnnouncementFeed } from "@/components/OfficialAnnouncementFeed";
import SearchPage from "@/app/search/page";
import { OfficialContractsExplorer } from "@/components/OfficialContractsExplorer";
import { getPublicDataReadiness } from "@/lib/public-data-readiness";
type RawParams=Record<string,string|string[]|undefined>;
export const dynamic="force-dynamic";
export const metadata={title:"Government Contracts",description:"Recent official U.S. awards and searchable historical procurement records."};
export default async function ContractsPage({searchParams}:{searchParams:Promise<RawParams>}){
 const raw=await searchParams;
 const announcements=raw.view==="announcements";
 const archive=!announcements && (raw.view==="archive" || Object.keys(raw).some(k=>!["q","recipient","page","view","mode"].includes(k)));
 const q=typeof raw.q==="string"?raw.q:typeof raw.recipient==="string"?raw.recipient:"";
 const qs=q?"&q="+encodeURIComponent(q):"";
 return <>
  <nav className="terminal-radar-tabs" aria-label="Contract data views">
    <Link href={"/contracts?view=latest"+qs} className={!archive&&!announcements?"is-current":""} aria-current={!archive&&!announcements?"page":undefined}>Recent U.S. awards</Link>
    <Link href="/contracts?view=announcements" className={announcements?"is-current":""} aria-current={announcements?"page":undefined}>Agency announcements</Link>
    <Link href={"/contracts?view=archive"+qs} className={archive?"is-current":""} aria-current={archive?"page":undefined}>Historical database</Link>
  </nav>
  {announcements ? <OfficialAnnouncementFeed/> : archive ? (await getPublicDataReadiness())==="ready" ? await SearchPage({searchParams:Promise.resolve({...raw,q,mode:"contracts",view:"archive"})}) : <section className="bc-empty-market"><h2>Historical database unavailable</h2><p>Try the direct official feed instead.</p><Link href={"/contracts?view=latest"+qs}>Recent U.S. awards →</Link></section> : <OfficialContractsExplorer searchParams={raw}/>}
 </>;
}
