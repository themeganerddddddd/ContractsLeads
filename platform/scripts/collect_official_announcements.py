"""Recollect public national announcement links from the original tracker methods.

Announcement records are separate from financial transactions. We do not copy
MoCoLeads records or assume a commercial license for third-party fallback data.
"""
from __future__ import annotations

import hashlib
import json
import re
from datetime import date, timedelta
from urllib.parse import urlsplit

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from collectors import war_contracts, diu
from ingestion.config import Settings

SOURCES = {
    "war": ("War.gov", "https://www.war.gov/news/contracts/", ("war.gov", "defense.gov")),
    "diu": ("Defense Innovation Unit", "https://www.diu.mil/latest", ("diu.mil",)),
}
SOURCE = "official_award_news"


def clean_record(item, source):
    label, _, hosts = SOURCES[source]
    url = str(item.get("url") or item.get("source_url") or "")
    parsed = urlsplit(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        return None
    if not any(parsed.hostname == h or parsed.hostname.endswith("." + h) for h in hosts):
        return None
    try:
        published = date.fromisoformat(str(item.get("announcement_date") or ""))
    except ValueError:
        return None
    if published < date.today()-timedelta(days=90) or published > date.today()+timedelta(days=1):
        return None
    title = re.sub(r"\s+", " ", str(item.get("title") or "")).strip()[:250]
    if not title:
        return None
    result = {"source":label,"source_url":url,"published_date":published.isoformat(),"title":title}
    recipient = str(item.get("recipient_name") or "").strip()[:220]
    if recipient:
        result["recipient"] = recipient
        result["contract_number"] = str(item.get("contract_number") or "")[:100]
        result["modification"] = str(item.get("modification_number") or "")[:100]
        amount = item.get("award_amount")
        if isinstance(amount,(int,float)) and not isinstance(amount,bool) and 0 <= amount <= 1e15:
            result["announced_amount"] = amount
    return result


def collect(source):
    if source == "war":
        # Use the existing official index/RSS discovery; do not attempt to
        # bypass a blocked article or reuse third-party structured data.
        with war_contracts._http_session() as session:
            rows, _ = war_contracts._discover_with_fallback(session, {})
            records = list(rows)
            for announcement in rows[:8]:
                try:
                    response = session.get(announcement["url"],timeout=(5,12))
                    if response.status_code != 200:
                        continue
                    for award in war_contracts.parse_article(response.text,announcement["url"],announcement["announcement_date"],announcement["title"]):
                        if award.get("recipient_name"):
                            records.append({**award,"title":announcement["title"]})
                except Exception:
                    continue
            return records
    response = diu.get(diu.INDEX_URL)
    return diu.discover_announcements(response.text)


def main():
    failed = 0
    with psycopg.connect(Settings.from_env().database_url,row_factory=dict_row) as conn:
        conn.execute("""INSERT INTO data_sources(source_system,name,country_code,official_url,source_market,update_frequency)
          VALUES (%s,'Official procurement announcement index','US','https://www.war.gov/news/contracts/','US_FEDERAL_NEWS','six-hourly')
          ON CONFLICT(source_system) DO NOTHING""",(SOURCE,))
        conn.commit()
        for source in SOURCES:
            try:
                rows = [record for item in collect(source) if (record:=clean_record(item,source))]
                for item in rows[:100]:
                    identity = "|".join(str(item.get(field,"")) for field in ("source_url","recipient","contract_number","modification","announced_amount"))
                    key = "news:"+hashlib.sha256(identity.encode()).hexdigest()
                    conn.execute("""INSERT INTO source_checkpoints(source_system,checkpoint_key,status,metadata,records_seen,records_written)
                      VALUES (%s,%s,'success',%s,1,1)
                      ON CONFLICT(source_system,checkpoint_key) DO UPDATE SET metadata=EXCLUDED.metadata,updated_at=now()""",
                      (SOURCE,key,Jsonb(item)))
                conn.commit()
                print(json.dumps({"source":source,"official_links":len(rows[:100])}))
            except Exception as exc:
                conn.rollback()
                failed+=1
                print(json.dumps({"source":source,"error_type":type(exc).__name__}))
        conn.execute("""UPDATE data_sources SET last_attempt_at=now(),quality_status=%s,
            last_success_at=CASE WHEN %s < 2 THEN now() ELSE last_success_at END,updated_at=now()
            WHERE source_system=%s""",("healthy" if not failed else "partial" if failed<2 else "degraded",failed,SOURCE))
        conn.commit()
    return 2 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
