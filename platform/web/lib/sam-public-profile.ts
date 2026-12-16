import "server-only";
import { query } from "@/lib/db";

export type SamPublicProfile = {
  name: string | null;
  title: string | null;
  website: string | null;
  sourceUrl: string;
  checkedDate: string;
};

export async function getSamPublicProfile(uei?: string | null): Promise<SamPublicProfile | null> {
  const key = (uei || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{12}$/.test(key) || !process.env.DATABASE_URL) return null;
  try {
    const [row] = await query<{ metadata: Record<string, unknown>; checked_date: string }>(
      `SELECT metadata, updated_at::date::text AS checked_date FROM source_checkpoints
        WHERE source_system='sam_public_entity' AND checkpoint_key=$1 AND status='success'
          AND updated_at >= now()-interval '90 days'`, [key]
    );
    if (!row || row.metadata?.public_display !== true) return null;
    const text = (value: unknown) => typeof value === "string" && value.trim() ? value.trim() : null;
    const rawWebsite = text(row.metadata.website);
    const website = rawWebsite && /^https?:\/\//i.test(rawWebsite) ? rawWebsite : null;
    const name = text(row.metadata.name);
    if (!name && !website) return null;
    return { name, title: text(row.metadata.title), website,
      sourceUrl: `https://sam.gov/entity/${key}/coreData`, checkedDate: row.checked_date };
  } catch {
    return null;
  }
}
