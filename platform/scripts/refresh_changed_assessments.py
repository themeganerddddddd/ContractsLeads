"""Reassess companies with newly collected evidence, not the same UUID prefix."""
from datetime import date
import json
from ingestion.config import Settings
from movements.repository import MovementRepository
from movements.change_intelligence import MODEL_VERSION,build_change_assessment
from operations.capacity import CapacityGuard

KINDS=("expansion","contraction","growth","relocation","closure_distress")
SQL="""WITH touched AS (
 SELECT company_id,max(created_at) changed FROM procurement_events
 WHERE company_id IS NOT NULL AND created_at>=now()-interval '30 days' GROUP BY company_id
 UNION ALL
 SELECT company_id,max(created_at) changed FROM movement_indicators
 WHERE created_at>=now()-interval '30 days' GROUP BY company_id
), recent AS (SELECT company_id,max(changed) changed FROM touched GROUP BY 1)
SELECT r.company_id::text AS company_id FROM recent r JOIN companies c ON c.id=r.company_id
WHERE NOT c.is_demo AND NOT c.is_benchmark
AND EXISTS (SELECT 1 FROM unnest(%s::text[]) kinds(kind)
 WHERE NOT EXISTS (SELECT 1 FROM movement_assessments m
 WHERE m.company_id=r.company_id AND m.model_version=%s AND m.assessment_type=kinds.kind
 AND m.generated_at>=r.changed))
ORDER BY r.changed DESC,r.company_id LIMIT 35"""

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
