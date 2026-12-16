import Link from "next/link";
import { query } from "@/lib/db";

type Announcement = { id:string; recipient:string|null; announced_amount:string|null; title:string; source:string; source_url:string; published_date:string };
export async function OfficialAnnouncementFeed(){
  let rows:Announcement[]=[];
  try {
    rows=await query<Announcement>(`SELECT checkpoint_key AS id,metadata->>'recipient' AS recipient,metadata->>'announced_amount' AS announced_amount,metadata->>'title' AS title,metadata->>'source' AS source,
      metadata->>'source_url' AS source_url,metadata->>'published_date' AS published_date
      FROM source_checkpoints WHERE source_system='official_award_news' AND status='success'
      AND metadata->>'published_date' >= (current_date-90)::text
      ORDER BY metadata->>'published_date' DESC,checkpoint_key LIMIT 60`);
  } catch {}
  rows=rows.filter(row=>row.title && /^https:\/\/(?:[a-z0-9-]+\.)*(?:war\.gov|defense\.gov|diu\.mil)\//i.test(row.source_url));
  return <section className="official-source-section"><div className="official-source-header"><div>
    <h2>Official procurement announcements</h2><p>Direct agency announcements that may precede structured award data. Where an official article is accessible, named recipients and announced values appear separately. These are not additional obligations or verified expansion forecasts.</p>
    </div></div>{rows.length?<div className="official-source-table-wrap"><table className="data-table official-source-table"><thead><tr><th>Published</th><th>Announcement</th><th>Recipient</th><th>Announced value</th><th>Agency</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td>{row.published_date}</td><td><a href={row.source_url} target="_blank" rel="noreferrer">{row.title} ↗</a></td><td>{row.recipient?<Link href={"/companies?q="+encodeURIComponent(row.recipient)}>{row.recipient}</Link>:"See announcement"}</td><td>{row.announced_amount!=null&&Number.isFinite(Number(row.announced_amount))?Number(row.announced_amount).toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}):"Not listed"}</td><td>{row.source}</td></tr>)}</tbody></table></div>:<p className="official-source-note">No recently collected announcement links are available. Check the <a href="https://www.war.gov/news/contracts/" target="_blank" rel="noreferrer">official contracts index</a> or browse <Link href="/contracts?view=latest">recent federal awards</Link>.</p>}</section>;
}
