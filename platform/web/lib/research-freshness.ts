import "server-only";
import { query } from "@/lib/db";

export type ResearchFreshness = {
  lastContractAction: string | null;
  lastContractImport: string | null;
  lastAssessment: string | null;
  lastExpansionAssessment?: string | null;
  lastRetentionAssessment?: string | null;
  lastUSExpansionAssessment?: string | null;
  lastUSRetentionAssessment?: string | null;
  lastSuccessfulSync: string | null;
};

export async function getResearchFreshness(): Promise<ResearchFreshness | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const [row] = await query<ResearchFreshness>(`
      SELECT
        (SELECT max(action_date)::text FROM transactions WHERE NOT is_demo AND NOT is_benchmark) AS "lastContractAction",
        (SELECT max(GREATEST(created_at,updated_at))::date::text FROM transactions WHERE NOT is_demo AND NOT is_benchmark) AS "lastContractImport",
        (SELECT max(as_of_date)::text FROM movement_assessments WHERE model_version='company-change-indication-v2' AND score IS NOT NULL) AS "lastAssessment",
        (SELECT max(as_of_date)::text FROM movement_assessments WHERE model_version='company-change-indication-v2' AND score IS NOT NULL AND assessment_type='expansion') AS "lastExpansionAssessment",
        (SELECT max(as_of_date)::text FROM movement_assessments WHERE model_version='company-change-indication-v2' AND score IS NOT NULL AND assessment_type IN ('contraction','closure_distress')) AS "lastRetentionAssessment",
        (SELECT max(m.as_of_date)::text FROM movement_assessments m JOIN companies c ON c.id=m.company_id WHERE m.model_version='company-change-indication-v2' AND m.score IS NOT NULL AND m.assessment_type='expansion' AND NOT c.is_demo AND NOT c.is_benchmark AND upper(coalesce(nullif(c.legal_entity_country,''),c.recipient_country)) IN ('US','USA','UNITED STATES')) AS "lastUSExpansionAssessment",
        (SELECT max(m.as_of_date)::text FROM movement_assessments m JOIN companies c ON c.id=m.company_id WHERE m.model_version='company-change-indication-v2' AND m.score IS NOT NULL AND m.assessment_type IN ('contraction','closure_distress') AND NOT c.is_demo AND NOT c.is_benchmark AND upper(coalesce(nullif(c.legal_entity_country,''),c.recipient_country)) IN ('US','USA','UNITED STATES')) AS "lastUSRetentionAssessment",
        (SELECT max(completed_at)::date::text FROM ingestion_runs WHERE status='success' AND source='usaspending') AS "lastSuccessfulSync"
    `);
    return row || null;
  } catch {
    return null;
  }
}
