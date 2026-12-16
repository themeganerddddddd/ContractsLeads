// A company row can produce both a profile and a contracts URL.
export const SITEMAP_PAGE_SIZE = 20_000;
// Six data sections, plus the public sitemap, fit within the 50,000-entry index limit.
export const MAX_SITEMAP_PAGE = 8_000;

export function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export function sitemapXml(root: "sitemapindex" | "urlset", entries: string[], cacheable = true) {
  const headers: Record<string, string> = {
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": cacheable ? "public, max-age=0, must-revalidate" : "no-store",
  };
  if (cacheable) {
    headers["Vercel-CDN-Cache-Control"] = "public, s-maxage=3600, stale-while-revalidate=3600, stale-if-error=86400";
  }
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<${root} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</${root}>\n`,
    { headers },
  );
}

export function sitemapLocation(base: string, path: string) {
  return `<loc>${escapeXml(base + path)}</loc>`;
}
