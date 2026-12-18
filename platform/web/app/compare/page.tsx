import Link from "next/link";
import { resolveViewer } from "@/lib/plan";
import { can } from "@/lib/entitlements";
import { briefs, parseFirms } from "@/lib/brief";
import { BriefTable } from "@/components/BriefTable";
export const metadata = {
  title: "Compare companies",
  robots: { index: false },
};
export default async function Compare({
  searchParams,
}: {
  searchParams: Promise<{ firms?: string }>;
}) {
  const raw = (await searchParams).firms;
  const slugs = parseFirms(raw);
  const [rows, viewer] = await Promise.all([briefs(slugs), resolveViewer()]);
  return (
    <>
      <h1>Company comparison</h1>
      <Link href="/companies">
        Select up to five companies in the directory →
      </Link>
      {rows.length ? (
        <BriefTable
          rows={rows}
          allowExport={!!viewer.userId && can(viewer.plan, "csv_export")}
        />
      ) : (
        <p>
          Select companies and open Compare to see funding, customers and work
          locations together.
        </p>
      )}
    </>
  );
}
