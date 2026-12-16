import "server-only";
import Link from "next/link";
import type { SamPublicProfile } from "@/lib/sam-public-profile";
import directory from "@/data/official-business-contacts.json";

type OfficialContact = {
  name: string;
  title: string | null;
  email: string | null;
  phone: string | null;
  contact_type: string;
  source_name: string;
  source_url: string;
  checked_date: string | null;
};

export function hasOfficialCompanyContact(uei?: string | null): boolean {
  const key=(uei||"").trim().toUpperCase();
  const item=/^[A-Z0-9]{12}$/.test(key) ? (directory.byUei as Record<string, OfficialContact>)[key] : undefined;
  return Boolean(item && /^https:\/\/(?:www\.)?(?:sam\.gov|gsaelibrary\.gsa\.gov)\//i.test(item.source_url));
}

export function CompanyContactsCard({
  uei, website, companyName, sam,
}: { uei?: string | null; website?: string | null; companyName: string; sam?: SamPublicProfile | null }) {
  const key = (uei || "").trim().toUpperCase();
  // Never infer contacts by partial company names, parent companies, or common surnames.
  const record = key && /^[A-Z0-9]{12}$/.test(key)
    ? (directory.byUei as Record<string, OfficialContact>)[key] : undefined;
  const staticContact = record && /^https:\/\/(?:www\.)?(?:sam\.gov|gsaelibrary\.gsa\.gov)\//i.test(record.source_url) ? record : undefined;
  const published: OfficialContact | undefined = staticContact?.email || staticContact?.phone ? staticContact : sam?.name ? { name:sam.name, title:sam.title, email:null, phone:null, contact_type:"governmentbusinesspoc", source_name:"SAM.gov public entity registration", source_url:sam.sourceUrl, checked_date:sam.checkedDate } : staticContact;
  const websiteLink = website && /^https?:\/\//i.test(website) ? website : sam?.website || null;
  const checkedAt = published?.checked_date && /^\d{4}-\d{2}-\d{2}$/.test(published.checked_date)
    ? published.checked_date : null;

  // No placeholder section when there is no source-backed professional contact.
  if (!published && !sam?.website) return null;
  return (
    <section id="company-contacts" className="fq-company-contacts" aria-label="Company contact information">
      <header>
        <div><span className="eyebrow">CONTACTS / OUTREACH</span><h2>Company contacts</h2></div>
        <span className="fq-contact-source-chip">Public professional records</span>
      </header>
      {published ? (
        <div className="fq-contact-item">
          <div className="fq-contact-avatar" aria-hidden="true">{published.name.split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()}</div>
          <div className="fq-contact-info">
            <h3>{published.name}</h3>
            <p>{published.title || (published.contact_type === "governmentbusinesspoc" ? "Government business point of contact" : "Published procurement contact")}</p>
            <span className="fq-contact-type">Official procurement contact · not necessarily expansion or real estate decision-maker</span>
            <div className="fq-contact-actions">
              {published.email ? <a href={`mailto:${published.email}`}>✉ {published.email}</a> : null}
              {published.phone ? <a href={`tel:${published.phone.replace(/[^+0-9]/g,"")}`}>☎ {published.phone}</a> : null}
              <a target="_blank" rel="noopener noreferrer" href={published.source_url}>Verify official record ↗</a>
            </div>
            <small className="fq-contact-foot">Source: {published.source_name}{checkedAt ? ` · Last checked ${checkedAt}` : ""}. Availability and accuracy may change.</small>
          </div>
        </div>
      ) : <p className="fq-contact-empty">No public professional contact name is listed for {companyName}.</p>}
      {websiteLink ? <p className="fq-contact-company-website">Company website: <a href={websiteLink} target="_blank" rel="noopener noreferrer">Visit listed website ↗</a>{sam && sam.website===websiteLink ? <> · <a href={sam.sourceUrl} target="_blank" rel="noopener noreferrer">SAM listing, checked {sam.checkedDate}</a></>:null}</p> : null}
      <p className="fq-contact-disclosure">Only public professional directory records matched to the company’s exact UEI appear here. Separately licensed PitchBook contacts are not republished. <Link href="/methodology">Source methodology ↗</Link></p>
    </section>
  );
}
