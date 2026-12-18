"""Import recent state WARN notices from the licensed WARN Index weekly snapshot.

This is a separate discovery feed: a published employer string is not a verified
legal-entity match, and estimated effective dates are not official dates.
Keep attribution and original agency links. Do not sum this with direct WARN.
"""
from __future__ import annotations

import csv
import gzip
import io
import json
import re
from datetime import date, timedelta
from urllib.parse import urlsplit

import psycopg
import requests
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from ingestion.config import Settings
from operations.capacity import CapacityGuard

SOURCE="warn_index_public"
DATASET="https://huggingface.co/datasets/warn-index/us-warn-layoffs"
URL=DATASET+"/resolve/main/warn_dataset.csv.gz"
LICENSE="https://creativecommons.org/licenses/by/4.0/"
REQUIRED={"notice_id","state","employer","notice_date","effective_date","layoff_count","closure_category","city","county","source_url","raw_notice_url","effective_date_estimated"}
MAX_ROWS=12000
MAX_DOWNLOAD=30_000_000

def text(value, limit=250):
    return str(value or "").strip()[:limit]

def date_value(value):
    try:
        return date.fromisoformat(str(value)[:10])
    except (ValueError,TypeError):
        return None

def https_url(value):
    value=text(value,1500)
    try:
        u=urlsplit(value)
        return value if u.scheme=="https" and u.hostname and not u.username and not u.password else None
    except ValueError:
        return None

def normalize(row, today):
    notice=date_value(row.get("notice_date"))
    state=text(row.get("state"),2).upper()
    employer=text(row.get("employer"))
    identifier=text(row.get("notice_id"),40)
    source=https_url(row.get("raw_notice_url")) or https_url(row.get("source_url"))
    if (not notice or not today-timedelta(days=365)<=notice<=today or not re.fullmatch("[A-Z]{2}",state)
            or not employer or not source or not re.fullmatch("[a-f0-9]{32}",identifier)):
        return None
    category=text(row.get("closure_category"),40)
    if category.casefold()=="non-warn":
        category="Non-WARN"
    estimated=text(row.get("effective_date_estimated")).lower() in ("true","1","yes")
    effective=date_value(row.get("effective_date"))
    try:
        affected=int(row["layoff_count"]) if row.get("layoff_count") else None
        if affected is not None and affected<0: affected=None
    except (ValueError,TypeError):
        affected=None
    return {"id":identifier,"employer":employer,"state":state,"notice_date":notice.isoformat(),
        "effective_date":effective.isoformat() if effective and not estimated else None,
        "workers":affected,"category":category or "Notice","city":text(row.get("city")),"county":text(row.get("county")),
        "source_url":source,"attribution":"WARN Index (CC BY 4.0); normalized and filtered by FirmQuarry"}

def main():
    today=date.today()
    settings=Settings.from_env()
    with psycopg.connect(settings.database_url,row_factory=dict_row) as conn:
        guard=CapacityGuard(conn)
        if guard.thresholds.capacity_bytes is None:
            raise RuntimeError("Explicit storage budget required")
        size=int(conn.execute("SELECT pg_database_size(current_database()) AS bytes").fetchone()["bytes"])
        if size>=guard.thresholds.capacity_bytes*guard.thresholds.critical_fraction:
            return 2
        conn.execute("""INSERT INTO data_sources(source_system,name,country_code,official_url,source_market,update_frequency,license_name)
          VALUES (%s,'WARN Index public state-notice snapshot','US',%s,'US_WARN_INDEX','weekly','CC BY 4.0')
          ON CONFLICT(source_system) DO NOTHING""",(SOURCE,DATASET))
        conn.commit()
        cached=conn.execute("SELECT metadata FROM source_checkpoints WHERE source_system=%s AND checkpoint_key='snapshot'",(SOURCE,)).fetchone()
        previous=(cached or {}).get("metadata") or {}
        headers={"User-Agent":"FirmQuarry public data collection (support@firmquarry.com)"}
        if previous.get("etag") and previous.get("workforce_version")==2:
            headers["If-None-Match"]=previous["etag"]
        with requests.get(URL,headers=headers,stream=True,timeout=(15,120)) as response:
            if response.status_code==304:
                if previous.get('latest') and date.fromisoformat(previous['latest'])<today-timedelta(days=21):
                    raise ValueError('WARN snapshot remains stale')
                conn.execute("UPDATE source_checkpoints SET metadata=metadata || %s,updated_at=now() WHERE source_system=%s AND checkpoint_key='snapshot'",(Jsonb({'snapshot_checked':today.isoformat()}),SOURCE))
                conn.commit()
                print("WARN Index snapshot unchanged")
                return 0
            response.raise_for_status()
            etag=response.headers.get("ETag")
            buffer=io.BytesIO()
            for chunk in response.iter_content(65536):
                buffer.write(chunk)
                if buffer.tell()>MAX_DOWNLOAD: raise ValueError("Snapshot exceeds download safety limit")
            buffer.seek(0)
        selected={}
        with gzip.GzipFile(fileobj=buffer) as gz,io.TextIOWrapper(gz,encoding="utf-8-sig",newline="") as stream:
            reader=csv.DictReader(stream)
            if not REQUIRED.issubset(reader.fieldnames or []):
                raise ValueError("WARN Index schema changed")
            for row in reader:
                record=normalize(row,today)
                if record: selected[record["id"]]=record
        records=sorted(selected.values(),key=lambda row:(row["notice_date"],row["id"]),reverse=True)[:MAX_ROWS]
        if not records: raise ValueError("No valid recent WARN records; refusing empty replacement")
        latest=max(row["notice_date"] for row in records)
        if date.fromisoformat(latest)<today-timedelta(days=21):
            raise ValueError("WARN snapshot is stale; refusing to label it current")
        # Atomic upserts, with a second headroom test immediately before writes.
        size=int(conn.execute("SELECT pg_database_size(current_database()) AS bytes").fetchone()["bytes"])
        if size+len(records)*4500>=guard.thresholds.capacity_bytes*guard.thresholds.critical_fraction:
            raise RuntimeError("Insufficient operational headroom for WARN snapshot")
        conn.cursor().executemany("""INSERT INTO source_checkpoints(source_system,checkpoint_key,status,metadata,records_seen,records_written)
          VALUES (%s,%s,'success',%s,1,1)
          ON CONFLICT(source_system,checkpoint_key) DO UPDATE SET status='success',metadata=EXCLUDED.metadata,updated_at=now()
          WHERE source_checkpoints.metadata IS DISTINCT FROM EXCLUDED.metadata OR source_checkpoints.status<>'success'""",
          [(SOURCE,"notice:"+row["id"],Jsonb(row)) for row in records])
        # Keep revised/rescinded notices out of the current snapshot view.
        conn.execute("""UPDATE source_checkpoints SET status='partial',updated_at=now()
          WHERE source_system=%s AND checkpoint_key LIKE 'notice:%%' AND status='success'
          AND NOT (checkpoint_key=ANY(%s))""",(SOURCE,["notice:"+row["id"] for row in records]))
        conn.execute("""INSERT INTO source_checkpoints(source_system,checkpoint_key,status,metadata)
          VALUES (%s,'snapshot','success',%s) ON CONFLICT(source_system,checkpoint_key)
          DO UPDATE SET status='success',metadata=EXCLUDED.metadata,updated_at=now()""",
          (SOURCE,Jsonb({"workforce_version":2,"etag":etag,"latest":latest,"count":len(records),"states":len({r["state"] for r in records}),
                        "snapshot_checked":today.isoformat(),"dataset":DATASET,"license":LICENSE})))
        conn.execute("""UPDATE data_sources SET quality_status='healthy',last_success_at=now(),last_attempt_at=now(),
          coverage_end=%s,last_record_count=%s,updated_at=now() WHERE source_system=%s""",(latest,len(records),SOURCE))
        conn.commit()
        print(json.dumps({"source":SOURCE,"records":len(records),"latest_notice":latest,"states":len({r["state"] for r in records})}))
    return 0

if __name__=="__main__":
    raise SystemExit(main())
