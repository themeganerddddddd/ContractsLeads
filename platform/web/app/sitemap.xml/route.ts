import { publicAppUrl } from "@/lib/config";
import { querySitemap } from "@/lib/sitemap-db";
import { MAX_SITEMAP_PAGE, SITEMAP_PAGE_SIZE, sitemapLocation, sitemapXml } from "@/lib/sitemap";

// The fallback must never become a build artifact or replace the full index in cache.
export const dynamic = "force-dynamic";

const SOURCES = [
  ["companies", "SELECT count(*)::text AS count FROM companies WHERE NOT is_demo AND NOT is_benchmark"],
  ["contracts", "SELECT count(*)::text AS count FROM awards WHERE NOT is_demo AND NOT is_benchmark"],
  ["processes", "SELECT count(*)::text AS count FROM procurement_processes WHERE NOT is_demo"],
  ["industries", "SELECT count(*)::text AS count FROM industries"],
  ["agencies", "SELECT count(*)::text AS count FROM agencies"],
  ["locations", "SELECT count(*)::text AS count FROM (SELECT DISTINCT lower(performance_state),performance_county_fips FROM awards WHERE performance_state IS NOT NULL AND performance_county_fips IS NOT NULL AND NOT is_demo AND NOT is_benchmark) t"],
] as const;

const COUNTS_SQL = SOURCES.map(([section, count]) =>
  `SELECT '${section}' AS section, (${count}) AS count`,
).join(" UNION ALL ");

export async function GET() {
  const base = publicAppUrl();
  const publicEntry = `<sitemap>${sitemapLocation(base, "/sitemaps/public/0.xml")}</sitemap>`;
  try {
    const counts = await querySitemap<{ section: string; count: string }>(COUNTS_SQL, [], 2000);
    const entries = [publicEntry];
    for (const [section] of SOURCES) {
      const count = Number(counts.find((row) => row.section === section)?.count);
      if (!Number.isSafeInteger(count) || count < 0) throw new Error("Invalid sitemap count");
      const pageCount = Math.min(Math.ceil(count / SITEMAP_PAGE_SIZE), MAX_SITEMAP_PAGE + 1);
      for (let page = 0; page < pageCount; page++) {
        entries.push(`<sitemap>${sitemapLocation(base, `/sitemaps/${section}/${page}.xml`)}</sitemap>`);
      }
    }
    return sitemapXml("sitemapindex", entries);
  } catch {
    console.warn(JSON.stringify({ event: "sitemap_index_fallback" }));
    return sitemapXml("sitemapindex", [publicEntry], false);
  }
}
