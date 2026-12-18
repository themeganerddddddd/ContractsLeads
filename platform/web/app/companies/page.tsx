import { redirect } from "next/navigation";
import { question } from "@/lib/intent";
import { CompanyDirectory } from "@/components/CompanyDirectory";
type RawParams = Record<string, string | string[] | undefined>;
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Companies",
  description:
    "Screen companies by U.S. state, county, industry, and verified government business. Search by company or legal name.",
};
export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<RawParams>;
}) {
  const params = await searchParams;
  const target =
    typeof params.q === "string" && Object.keys(params).length === 1
      ? question(params.q)
      : null;
  if (target) redirect(target);
  return <CompanyDirectory searchParams={searchParams} />;
}
