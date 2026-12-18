import Link from "next/link";
import {resolveViewer} from "@/lib/plan";
import {briefs} from "@/lib/brief";
import {BriefTable} from "@/components/BriefTable";
import {can} from "@/lib/entitlements";
import {Recent} from "@/components/DeskTools";
export const dynamic="force-dynamic";
export const metadata={title:"My portfolio",robots:{index:false}};
export default async function Portfolio(){
 const {userId,plan}=await resolveViewer();
 const list=userId&&can(plan,"company_watches")?await briefs([],userId):[];
 return <><h1>My portfolio</h1><Recent/>
 {list.length?<><div className="fd-tools"><strong>{list.length} tracked companies</strong><Link href="/alerts">Latest activity →</Link><Link href="/companies">Add companies →</Link><Link href="/workspace">Preferences →</Link></div><BriefTable rows={list} allowExport={can(plan,"csv_export")} portfolio/></>:
 <div className="empty-panel">{!userId?<Link href="/sign-in?next=/tracked-companies">Sign in to see your tracked companies →</Link>:!can(plan,"company_watches")?<Link href="/pricing#pro">Company tracking is available with Pro →</Link>:<Link href="/companies">Choose Track beside a company to add it here →</Link>}</div>}
 <p className="fd-note"><Link href="/coverage">Sources with errors and coverage details</Link></p></>
}
