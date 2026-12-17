"""Reassess companies with newly collected evidence, not the same UUID prefix."""
from datetime import date
import json
from ingestion.config import Settings
from movements.repository import MovementRepository
from movements.change_intelligence import MODEL_VERSION,build_change_assessment
from operations.capacity import CapacityGuard

KINDS=("expansion","contraction","growth","relocation","closure_distress")
SQL="""WITH touched AS (
 SELECT company_id,max(created_at) changed,max(event_at) signal_at FROM procurement_events
 WHERE company_id IS NOT NULL AND created_at>=now()-interval '30 days' GROUP BY company_id
 UNION ALL
 SELECT company_id,max(created_at) changed,max(observed_at) signal_at FROM movement_indicators
 WHERE created_at>=now()-interval '30 days' GROUP BY company_id
), recent AS (SELECT company_id,max(changed) changed,max(signal_at) signal_at FROM touched GROUP BY 1),
eligible AS (
SELECT r.company_id,r.changed,r.signal_at,
  upper(coalesce(nullif(c.legal_entity_country,''),c.recipient_country,'')) IN ('US','USA','UNITED STATES') AS is_us
FROM recent r JOIN companies c ON c.id=r.company_id
WHERE NOT c.is_demo AND NOT c.is_benchmark
AND EXISTS (SELECT 1 FROM unnest(%s::text[]) kinds(kind)
 WHERE NOT EXISTS (SELECT 1 FROM movement_assessments m
 WHERE m.company_id=r.company_id AND m.model_version=%s AND m.assessment_type=kinds.kind
 AND m.generated_at>=r.changed))
), ranked AS (
SELECT *,row_number() OVER (PARTITION BY is_us ORDER BY signal_at DESC NULLS LAST,changed DESC,company_id) AS market_rank
FROM eligible
)
SELECT company_id::text AS company_id FROM ranked
ORDER BY CASE WHEN is_us AND market_rank<=25 THEN 0
              WHEN NOT is_us AND market_rank<=10 THEN 1 ELSE 2 END,
         market_rank,company_id LIMIT 35"""

def main():
 repo=MovementRepository(Settings.from_env().database_url)
 try:
    guard=CapacityGuard(repo.connection)
    if guard.thresholds.capacity_bytes is None: raise RuntimeError("Explicit storage budget required")
    candidates=repo.connection.execute(SQL,(list(KINDS),MODEL_VERSION)).fetchall()
    written=0
    for candidate in candidates:
        size=int(repo.connection.execute("SELECT pg_database_size(current_database()) AS bytes").fetchone()["bytes"])
        if size>=guard.thresholds.capacity_bytes*guard.thresholds.critical_fraction: return 2
        company=candidate["company_id"]
        signals=repo.change_signals_for_company(company,date.today())
        for kind in KINDS:
            result=build_change_assessment(company,signals,as_of_date=date.today(),assessment_type=kind)
            written+=int(repo.persist_movement_assessment(result))
    print(json.dumps({"companies_reassessed":len(candidates),"assessments_written":written}))
    return 0
 finally:
    repo.close()

if __name__=="__main__":
    raise SystemExit(main())
