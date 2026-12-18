"""Refresh a bounded batch of official USAspending contract periods."""
from datetime import date
from time import sleep
from urllib.parse import quote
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

def refresh(connection,limit=50):
    rows=connection.execute("""SELECT a.generated_award_id AS key FROM awards a
       LEFT JOIN fq_period_checks p ON p.award_id=a.id
       WHERE NOT a.is_demo AND NOT a.is_benchmark AND a.award_date<=current_date
       AND a.generated_award_id ~ '^CONT_AWD_[A-Za-z0-9_-]+$'
       AND (p.checked_at IS NULL OR p.checked_at<now()-interval '30 days')
       ORDER BY row_number() OVER (
         PARTITION BY CASE WHEN a.end_date IS NOT NULL THEN 'recheck'
           WHEN a.award_date>=current_date-interval '30 days' THEN 'recent' ELSE 'backfill' END
         ORDER BY CASE WHEN a.end_date IS NOT NULL THEN abs(a.end_date-current_date) END,
           md5(a.id::text||current_date::text)),a.id LIMIT %s""",(limit,)).fetchall()
    connection.commit()
    updated=0
    for item in collect([row["key"] if isinstance(row,dict) else row[0] for row in rows]):
        connection.execute("""WITH changed AS (UPDATE awards SET start_date=COALESCE(start_date,%s::date),
          end_date=%s::date WHERE generated_award_id=%s AND NOT is_demo AND NOT is_benchmark RETURNING id)
          INSERT INTO fq_period_checks(award_id) SELECT id FROM changed
          ON CONFLICT (award_id) DO UPDATE SET checked_at=now()""",(item['start'],item['end'],item['id']))
        connection.commit()
        updated+=1
    print("Official contract periods refreshed:",updated)
