"""Bounded official SEC index discovery; filing is not a completed transaction.

Keep CIK/accession evidence, do not match issuer names automatically to our
company records. Form D is an offering notice, not verified funds raised.
"""
from __future__ import annotations
import json
import re
import time
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo
from urllib.parse import quote
import psycopg
import requests
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from ingestion.config import Settings
from operations.capacity import CapacityGuard

SOURCE="sec_public_discovery"
FORMS={"D","D/A","8-K","8-K/A","S-1","S-1/A","F-1","F-1/A","10-K","10-Q","6-K"}
BASE="https://www.sec.gov/Archives/"
def index_url(day):
    return BASE+f"edgar/daily-index/{day.year}/QTR{(day.month-1)//3+1}/master.{day:%Y%m%d}.idx"

def parse_index(body):
    """Accept the two published SEC master-index header/date variants."""
    lines=body.splitlines()
    # Daily and quarterly SEC indexes use File Name / Filename respectively.
    # Normalize individual header cells, not the contents of filing records.
    expected=["cik","companyname","formtype","datefiled","filename"]
    header=next((i for i,line in enumerate(lines)
                 if [re.sub(r"\s+","",cell).casefold()
                     for cell in line.strip().lstrip("\ufeff").split("|")]==expected),None)
    if header is None:
        raise ValueError("SEC index format not recognized")
    rows=[]
    data_rows=0
    for line in lines[header+1:]:
        if not line.strip() or set(line.strip())=={"-"}:
            continue
        parts=line.split("|")
        if len(parts)!=5:
            raise ValueError("SEC index contains a malformed filing row")
        cik,name,form,day,file=(part.strip() for part in parts)
        if not cik.isdigit() or not name or not form:
            raise ValueError("SEC index contains an invalid filing identity")
        data_rows+=1
        if form not in FORMS: continue
        if not re.fullmatch(r"edgar/data/[0-9]+/[0-9-]+\.txt",file):
            raise ValueError("SEC index contains an invalid filing path")
        try:
            if re.fullmatch(r"\d{8}",day):
                day=f"{day[:4]}-{day[4:6]}-{day[6:]}"
            filed=date.fromisoformat(day)
        except ValueError as exc:
            raise ValueError("SEC index contains an invalid filing date") from exc
        if filed>date.today(): continue
        accession=file.rsplit("/",1)[-1].removesuffix(".txt")
        rows.append({"id":accession,"cik":cik.zfill(10),"name":name[:250],"form":form,"filed":filed.isoformat(),"source_url":BASE+quote(file,safe="/")})
    if not data_rows:
        raise ValueError("SEC index contains no filing rows")
    return rows

def fetch_index(session, day):
    """Retry only transient transport/backend failures, not access denials."""
    for attempt in range(3):
        try:
            response = session.get(index_url(day), timeout=(5, 20))
            if response.status_code == 404:
                return None
            response.raise_for_status()
            return response
        except (requests.Timeout, requests.ConnectionError, requests.HTTPError) as exc:
            if isinstance(exc, requests.HTTPError) and (
                exc.response is None or exc.response.status_code not in (500, 502, 503, 504)
            ):
                raise
            if attempt == 2:
                raise
            time.sleep(2 ** (attempt + 1))


def filing_days(now):
    # EDGAR publishes in Eastern time. UTC midnight can still be a filing evening.
    today = now.astimezone(ZoneInfo("America/New_York")).date()
    # https://www.sec.gov/submit-filings/edgar-news-announcements/edgar-will-be-closed-dec-24-2026-dec-25-2026
    for offset in range(1, 8):
        day = today - timedelta(days=offset)
        if day.weekday() >= 5 or day == date(2026, 12, 24):
            continue
        if (day.month, day.day) in {(12, 25), (1, 1)}:
            continue
        yield day


def main():
    with psycopg.connect(Settings.from_env().database_url,row_factory=dict_row) as conn,requests.Session() as session:
        conn.execute("""INSERT INTO data_sources(source_system,name,country_code,official_url,source_market,update_frequency)
          VALUES (%s,'SEC EDGAR public filing index','US','https://www.sec.gov/search-filings','US_SEC_INDEX','daily')
          ON CONFLICT(source_system) DO NOTHING""",(SOURCE,))
        conn.execute("UPDATE data_sources SET last_attempt_at=now(),updated_at=now() WHERE source_system=%s",(SOURCE,))
        conn.commit()
        guard=CapacityGuard(conn)
        if guard.thresholds.capacity_bytes is None: raise RuntimeError("Explicit storage budget required")
        session.headers.update({"User-Agent":"FirmQuarry research support@firmquarry.com","Accept-Encoding":"gzip, deflate"})
        collected=0
        checked=0
        for day in filing_days(datetime.now(ZoneInfo("America/New_York"))):
            marker="index:"+day.isoformat()
            if conn.execute("SELECT 1 FROM source_checkpoints WHERE source_system=%s AND checkpoint_key=%s AND status='success'",(SOURCE,marker)).fetchone(): continue
            conn.commit()
            try:
                response=fetch_index(session,day)
                time.sleep(1)
                if response is None: continue
                if len(response.content)>30_000_000: raise ValueError("SEC index exceeds download limit")
                rows=parse_index(response.text)
                if len(rows)>6000: raise ValueError("SEC daily index exceeds safety limit")
                size=int(conn.execute("SELECT pg_database_size(current_database()) AS bytes").fetchone()["bytes"])
                if size+len(rows)*4000>=guard.thresholds.capacity_bytes*guard.thresholds.critical_fraction:
                    raise RuntimeError("SEC import stopped at operational capacity threshold")
                conn.cursor().executemany("""INSERT INTO source_checkpoints(source_system,checkpoint_key,status,metadata,records_seen,records_written)
                  VALUES (%s,%s,'success',%s,1,1)
                  ON CONFLICT(source_system,checkpoint_key) DO UPDATE SET metadata=EXCLUDED.metadata,updated_at=now()
                  WHERE source_checkpoints.metadata IS DISTINCT FROM EXCLUDED.metadata""",
                  [(SOURCE,"filing:"+row["id"],Jsonb(row)) for row in rows])
                conn.execute("""INSERT INTO source_checkpoints(source_system,checkpoint_key,status,records_seen,records_written)
                 VALUES (%s,%s,'success',%s,%s)
                 ON CONFLICT(source_system,checkpoint_key) DO UPDATE SET status='success',
                 records_seen=EXCLUDED.records_seen,records_written=EXCLUDED.records_written,
                 error_summary=NULL,updated_at=now()""",(SOURCE,marker,len(rows),len(rows)))
                conn.commit()
                collected+=len(rows);checked+=1
            except Exception as exc:
                # Preserve completed dates, record a real failure on the date
                # that could not be imported, and retry it on a subsequent run.
                conn.rollback()
                error=type(exc).__name__
                if isinstance(exc, requests.HTTPError) and exc.response is not None:
                    error+=f": HTTP {exc.response.status_code}"
                elif isinstance(exc, (ValueError, RuntimeError)):
                    error+=f": {str(exc)[:200]}"
                conn.execute("""INSERT INTO source_checkpoints(source_system,checkpoint_key,status,error_summary)
                  VALUES (%s,%s,'failed',%s)
                  ON CONFLICT(source_system,checkpoint_key) DO UPDATE SET status='failed',
                  error_summary=EXCLUDED.error_summary,updated_at=now()
                  WHERE source_checkpoints.status <> 'success'""",(SOURCE,marker,error))
                conn.execute("""UPDATE data_sources SET quality_status=%s,
                  last_success_at=CASE WHEN %s > 0 THEN now() ELSE last_success_at END,
                  last_attempt_at=now(),updated_at=now() WHERE source_system=%s""",
                  ("partial" if checked else "degraded",checked,SOURCE))
                conn.commit()
                print(json.dumps({"source":SOURCE,"index_day":day.isoformat(),"error":error,"filings_collected":collected}))
                return 2
        if checked:
            conn.execute("""UPDATE data_sources SET last_attempt_at=now(),last_success_at=now(),quality_status='healthy',updated_at=now() WHERE source_system=%s""",(SOURCE,))
            conn.commit()
        print(json.dumps({"filings_collected":collected,"index_days_completed":checked}))
    return 0
if __name__=="__main__":
    raise SystemExit(main())

