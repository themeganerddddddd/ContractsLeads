"""Capacity-bounded recovery of the interrupted US procurement feed.

Recent samples are deliberately separate from contiguous historical checkpoints.
No source errors or truncated days are marked as complete coverage.
"""
from __future__ import annotations

import argparse
import json
import logging
from datetime import date, datetime, timedelta, timezone

from ingestion.config import Settings
from ingestion.repository import PostgresRepository
from ingestion.service import IngestionService
from ingestion.usaspending import USAspendingClient
from operations.capacity import CapacityGuard, CapacityStop


def next_catchup_day(checkpoint: datetime | None, yesterday: date) -> date | None:
    if checkpoint is None:
        return None
    day = checkpoint.date() + timedelta(days=1)
    return day if day <= yesterday else None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=("preflight", "sample", "catchup"))
    parser.add_argument("--max-seconds", type=int, default=720)
    parser.add_argument("--max-records", type=int, default=2500)
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    settings = Settings.from_env()
    repo = PostgresRepository(settings.database_url)
    try:
        guard = CapacityGuard(repo.connection)
        if guard.thresholds.capacity_bytes is None:
            raise RuntimeError("An explicit operational database capacity is required")
        # Cheap preflight, in addition to the batch-level guard.
        size = int(repo.connection.execute("SELECT pg_database_size(current_database()) AS bytes").fetchone()["bytes"])
        cap = guard.thresholds.capacity_bytes
        print(json.dumps({"database_bytes": size, "budget_bytes": cap}))
        if size >= cap * guard.thresholds.critical_fraction:
            print("Storage threshold reached; no recovery writes attempted.")
            return 2
        if args.mode == "preflight":
            return 0
        yesterday = datetime.now(timezone.utc).date() - timedelta(days=1)
        service = IngestionService(repo, USAspendingClient(settings.usaspending_base_url, settings.page_limit, order="desc" if args.mode == "sample" else "asc"),
                                   settings.overlap_days, batch_size=min(settings.batch_size, 100), capacity_guard=guard)
        if args.mode == "sample":
            result = service.recovery_sample(yesterday, max_records=500)
            try:
                from scripts.award_periods import refresh
                refresh(repo.connection)
            except Exception as exc:
                repo.connection.rollback()
                print("Contract period refresh unavailable:",type(exc).__name__)
            print(json.dumps(result, default=str))
            return 0 if result["status"] in ("success", "partial") and not result["failed"] else 2
        checkpoint = repo.last_successful_checkpoint("usaspending")
        day = next_catchup_day(checkpoint, yesterday)
        if day is None:
            print("No contiguous completed day to process (or an explicit bootstrap is required).")
            return 0 if checkpoint is not None else 2
        result = service.recover_day(day, max_records=args.max_records, max_seconds=args.max_seconds)
        print(json.dumps(result, default=str))
        # A clean bounded slice is a healthy run, but its DB checkpoint stays partial.
        return 0 if (
            result["status"] == "success"
            or (result["status"] == "partial" and not result["failed"]
                and result["metadata"].get("bounded_recovery") is True)
        ) else 2
    finally:
        repo.close()


if __name__ == "__main__":
    raise SystemExit(main())
