import Link from "next/link";
import { PredictionScreener } from "@/components/PredictionScreener";

type RawParams = Record<string, string | string[] | undefined>;

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Company retention intelligence and contraction signals",
  description: "Source-backed company contraction signals that do not treat a lone deobligation as proof.",
};

export default function PredictedContractionPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  return <><div className="fq-freshness-note"><strong>Research published workforce notices</strong><span>Browse state filings separately from verified company-level signals.</span><Link href="/workforce-notices">Search workforce notices →</Link></div><PredictionScreener kind="contraction" searchParams={searchParams} /></>;
}

