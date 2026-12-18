"""Refresh a bounded batch of official USAspending contract periods."""
from datetime import date
from time import sleep
from urllib.parse import quote
import json
import requests

def period(record,key):
    if not isinstance(record, dict):
        return None
    if record.get("generated_unique_award_id") != key or record.get("category") != "contract":
        return None
    dates=record.get("period_of_performance") or {}
    try:
        start=date.fromisoformat(dates["start_date"])
        end=date.fromisoformat(dates["end_date"])
    except (KeyError,ValueError,TypeError):
        return None
    if end<start:return None
    return dict(id=key,start=start.isoformat(),end=end.isoformat())

def collect(keys):
    with requests.Session() as s:
        s.headers["User-Agent"]="FirmQuarry research support@firmquarry.com"
        for key in keys:
            sleep(.35)
            try:
                response=s.get("https://api.usaspending.gov/api/v2/awards/"+quote(key,safe="")+"/",timeout=8)
                if response.status_code in (403,429):break
                response.raise_for_status()
                value=period(response.json(),key)
                if value:yield value
            except (requests.RequestException,ValueError):
                continue

def refresh(connection,limit=1500):
    rows=connection.execute("""SELECT a.generated_award_id AS key FROM awards a
       LEFT JOIN fq_period_checks p ON p.award_id=a.id
       WHERE NOT a.is_demo AND NOT a.is_benchmark AND a.award_date<=current_date
       AND a.generated_award_id ~ '^CONT_AWD_[A-Za-z0-9_-]+$'
       AND (p.checked_at IS NULL OR p.checked_at<now()-interval '30 days')
       ORDER BY row_number() OVER (
         PARTITION BY CASE WHEN a.end_date IS NOT NULL THEN 'recheck'
           WHEN a.award_date>=current_date-interval '30 days' THEN 'recent' ELSE 'backfill' END
         ORDER BY CASE WHEN a.end_date IS NOT NULL THEN abs(a.end_date-current_date) END,
           random()),a.id LIMIT %s""",(limit,)).fetchall()
    connection.commit()
    keys = [row["key"] if isinstance(row, dict) else row[0] for row in rows]
    items = list(bulk_collect(keys))
    if not items:
        print("No matching official contract periods returned for", len(keys), "candidates")
        return
    result = connection.execute("""WITH confirmed AS (
        SELECT * FROM jsonb_to_recordset(%s::jsonb) AS x(id text,"start" date,"end" date)
    ), changed AS (
        UPDATE awards a SET start_date=COALESCE(a.start_date,x."start"),end_date=x."end"
        FROM confirmed x WHERE a.generated_award_id=x.id AND NOT a.is_demo AND NOT a.is_benchmark
        AND x."end">=COALESCE(a.start_date,x."start") RETURNING a.id
    ) INSERT INTO fq_period_checks(award_id) SELECT id FROM changed
      ON CONFLICT (award_id) DO UPDATE SET checked_at=now()""", (json.dumps(items),))
    connection.commit()
    print("Official contract periods refreshed", result.rowcount, "of", len(keys))


def bulk_collect(keys, batch=75):
    """Match only complete generated IDs, since PIIDs alone are not unique."""
    with requests.Session() as session:
        session.headers["User-Agent"] = "FirmQuarry research support@firmquarry.com"
        for index in range(0, len(keys), batch):
            requested = set(keys[index:index+batch])
            ids = sorted({key.split("_")[2] for key in requested})
            sleep(.6)
            try:
                response = session.post(
                    "https://api.usaspending.gov/api/v2/search/spending_by_award/",
                    json={"filters": {"award_type_codes": list("ABCD"), "award_ids": ids},
                          "fields": ["Award ID", "Start Date", "End Date"], "limit": 100,
                          "page": 1, "sort": "End Date", "order": "desc"}, timeout=35)
                if response.status_code in (403, 429):
                    break
                response.raise_for_status()
                for row in response.json()["results"]:
                    key = row.get("generated_internal_id")
                    if key not in requested:
                        continue
                    item = period({"generated_unique_award_id": key, "category": "contract",
                                   "period_of_performance": {"start_date": row.get("Start Date"),
                                                             "end_date": row.get("End Date")}}, key)
                    if item:
                        requested.remove(key)
                        yield item
            except (requests.RequestException, KeyError, ValueError, TypeError, AttributeError):
                continue
