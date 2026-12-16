from datetime import date, datetime, timezone
from pathlib import Path

import pytest
from ingestion.usaspending import USAspendingClient
from scripts.recover_daily_data import next_catchup_day


def test_catchup_never_skips_missing_days():
    assert next_catchup_day(datetime(2026,10,22,23,59,tzinfo=timezone.utc),date(2026,12,15)) == date(2026,10,23)
    assert next_catchup_day(None,date(2026,12,15)) is None
    assert next_catchup_day(datetime(2026,12,15,tzinfo=timezone.utc),date(2026,12,15)) is None


@pytest.mark.parametrize("payload", [{}, {"results":[]}, {"results":[], "page_metadata":{"hasNext":True}}])
def test_malformed_source_cannot_look_like_a_complete_empty_day(payload):
    class Response:
        def raise_for_status(self): pass
        def json(self): return payload
    class Session:
        def post(self, *args, **kwargs): return Response()
    client = USAspendingClient()
    client.session = Session()
    with pytest.raises(ValueError):
        list(client.iter_transactions(date(2026,12,15),date(2026,12,15)))


def test_recovery_runs_only_on_main_push_or_scheduled_manual_runs():
    workflow = (Path(__file__).resolve().parents[2] / ".github/workflows/platform-data-recovery.yml").read_text()
    assert "branches: [main]" in workflow
    assert "production-procurement-ingestion" in workflow
    assert "50000000000" in workflow
    assert 'DATABASE_CAPACITY_CRITICAL_FRACTION: "0.90"' in workflow
    assert "recover_daily_data preflight" in workflow
    assert "recover_daily_data catchup" in workflow
