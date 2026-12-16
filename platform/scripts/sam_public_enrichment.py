"""Bounded public SAM.gov enrichment; never request or persist restricted fields.

Public individual API keys generally allow ten requests per day. Only the exact
UEI, public-display registration, listed organization website, and public
government-business POC name/title are retained. No raw responses, addresses,
phone numbers, or emails are copied from this API.
"""
from __future__ import annotations

import os
import re
from urllib.parse import urlsplit, urlunsplit

import psycopg
import requests
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

SOURCE = "sam_public_entity"
API = "https://api.sam.gov/entity-information/v3/entities"
UEI = re.compile(r"^[A-Z0-9]{12}$")
DAILY_LIMIT = 10
BATCH_SIZE = 10


def clean_text(value, limit=160):
    return value.strip()[:limit] if isinstance(value, str) else ""


def listed_website(value):
    value = clean_text(value, 1000)
    if not value or any(ch.isspace() or ch in "<>\\" for ch in value):
        return None
    if "://" not in value:
        value = "https://" + value
    try:
        parsed = urlsplit(value)
        host = parsed.hostname or ""
        if (parsed.scheme not in ("http", "https") or parsed.username or parsed.password
                or not re.fullmatch(r"[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", host)
                or parsed.port not in (None, 80, 443)):
            return None
        return urlunsplit((parsed.scheme, parsed.netloc, parsed.path, parsed.query, ""))
    except ValueError:
        return None


def extract_public_profile(payload, uei):
    if not UEI.fullmatch(uei):
        raise ValueError("Invalid UEI")
    if not isinstance(payload, dict) or not isinstance(payload.get("entityData", payload.get("results")), list):
        raise ValueError("Invalid SAM entity response")
    matches = []
    for record in payload.get("entityData", payload.get("results", [])):
        registration = record.get("entityRegistration") or {}
        if registration.get("ueiSAM") != uei:
            continue
        if registration.get("noPublicDisplayFlag") != "N":
            return {"public_display": False}
        core = record.get("coreData") or {}
        info = core.get("entityInformation") or {}
        poc = (record.get("pointsOfContact") or {}).get("governmentBusinessPOC") or {}
        name = " ".join(filter(None, [clean_text(poc.get("firstName")), clean_text(poc.get("lastName"))]))
        matches.append({
            "public_display": True,
            "website": listed_website(info.get("entityURL")),
            "name": name or None,
            "title": clean_text(poc.get("title")) or None,
            "source_url": f"https://sam.gov/entity/{uei}/coreData",
        })
    if not matches or any(item != matches[0] for item in matches[1:]):
        return {"public_display": False}
    return matches[0]


def register_source(conn):
    conn.execute("""INSERT INTO data_sources(source_system,name,country_code,official_url,source_market,update_frequency)
        VALUES (%s,'SAM.gov public entity registration','US','https://sam.gov','US_SAM_ENTITY','daily')
        ON CONFLICT(source_system) DO NOTHING""", (SOURCE,))
    conn.commit()


def main():
    key = os.getenv("SAM_PUBLIC_API_KEY", "").strip()
    if not key:
        print("Optional SAM public enrichment skipped: SAM_PUBLIC_API_KEY is not configured.")
        return 0
    url = os.environ.get("PLATFORM_DATABASE_DIRECT_URL") or os.environ["DATABASE_URL"]
    with psycopg.connect(url, row_factory=dict_row) as conn, requests.Session() as session:
        register_source(conn)
        today = conn.execute("SELECT (now() AT TIME ZONE 'UTC')::date::text AS day").fetchone()["day"]
        prefix = f"request:{today}:"
        used = conn.execute("""SELECT count(*) AS n FROM source_checkpoints
            WHERE source_system=%s AND checkpoint_key LIKE %s""", (SOURCE, prefix+"%")).fetchone()["n"]
        remaining = max(0, DAILY_LIMIT - int(used))
        if remaining == 0:
            print("Public SAM daily request budget exhausted.")
            return 0
        targets = conn.execute("""SELECT upper(c.uei) AS uei
            FROM companies c LEFT JOIN source_checkpoints p
              ON p.source_system=%s AND p.checkpoint_key=upper(c.uei)
            WHERE NOT c.is_demo AND NOT c.is_benchmark AND upper(c.uei) ~ '^[A-Z0-9]{12}$'
              AND (p.updated_at IS NULL OR p.updated_at < now()-interval '30 days')
            GROUP BY upper(c.uei),p.updated_at
            ORDER BY p.updated_at NULLS FIRST, max(c.last_seen) DESC NULLS LAST, upper(c.uei)
            LIMIT %s""", (SOURCE, remaining * BATCH_SIZE)).fetchall()
        conn.commit()
        found = 0
        attempted = 0
        for offset in range(0, len(targets), BATCH_SIZE):
            batch = [row["uei"] for row in targets[offset:offset+BATCH_SIZE]]
            request_key = prefix+str(int(used)+attempted+1)
            # Reserve one slot per actual HTTP request; concurrent invocations cannot reuse a slot.
            reserved = conn.execute("""INSERT INTO source_checkpoints(source_system,checkpoint_key,status)
                VALUES (%s,%s,'running') ON CONFLICT DO NOTHING RETURNING checkpoint_key""",
                (SOURCE, request_key)).fetchone()
            conn.commit()
            if not reserved:
                print("SAM request budget already reserved by another run.")
                return 0
            attempted += 1
            try:
                response = session.get(API, params={"ueiSAM":"~".join(batch),
                    "includeSections":"entityRegistration,coreData,pointsOfContact","page":0,"size":10},
                    headers={"X-Api-Key":key,"Accept":"application/json"},
                    timeout=(8, 35), allow_redirects=False)
                if response.status_code != 200:
                    print(f"Public SAM returned HTTP {response.status_code}")
                    raise ValueError("SAM request failed")
                payload = response.json()
                profiles = [(uei, extract_public_profile(payload, uei)) for uei in batch]
            except (requests.RequestException, ValueError, TypeError, AttributeError):
                conn.execute("""UPDATE source_checkpoints SET status='failed',error_summary='Public SAM lookup failed'
                    WHERE source_system=%s AND checkpoint_key=%s""", (SOURCE, request_key))
                conn.commit()
                print("Public SAM request failed; stopping to respect quota and source restrictions.")
                return 2
            for uei, profile in profiles:
                usable = int(bool(profile.get("website") or profile.get("name")))
                conn.execute("""INSERT INTO source_checkpoints(source_system,checkpoint_key,status,metadata,records_seen,records_written,updated_at)
                    VALUES (%s,%s,'success',%s,1,%s,now())
                    ON CONFLICT(source_system,checkpoint_key) DO UPDATE SET status='success',metadata=EXCLUDED.metadata,
                    records_seen=1,records_written=EXCLUDED.records_written,error_summary=NULL,updated_at=now()""",
                    (SOURCE, uei, Jsonb(profile), usable))
                found += usable
            conn.execute("""UPDATE source_checkpoints SET status='success',records_seen=%s,updated_at=now()
                WHERE source_system=%s AND checkpoint_key=%s""", (len(batch), SOURCE, request_key))
            conn.execute("""UPDATE data_sources SET last_attempt_at=now(),last_success_at=now(),
                quality_status='healthy',updated_at=now() WHERE source_system=%s""", (SOURCE,))
            conn.commit()
        print(f"Public SAM entity requests: {attempted}; profiles with usable information: {found}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
