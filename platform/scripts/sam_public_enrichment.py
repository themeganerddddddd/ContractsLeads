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
API = "https://api.sam.gov/entity-information/v2/entities"
UEI = re.compile(r"^[A-Z0-9]{12}$")
DAILY_LIMIT = 10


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
    if not isinstance(payload, dict) or not isinstance(payload.get("entityData"), list):
        raise ValueError("Invalid SAM entity response")
    matches = []
    for record in payload["entityData"]:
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


def main():
    key = os.getenv("SAM_PUBLIC_API_KEY", "").strip()
    if not key:
        print("Optional SAM public enrichment skipped: SAM_PUBLIC_API_KEY is not configured.")
        return 0
    url = os.environ.get("PLATFORM_DATABASE_DIRECT_URL") or os.environ["DATABASE_URL"]
    with psycopg.connect(url, row_factory=dict_row) as conn, requests.Session() as session:
        used = conn.execute("""SELECT count(*) AS n FROM source_checkpoints
            WHERE source_system=%s AND updated_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'""",
                            (SOURCE,)).fetchone()["n"]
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
            LIMIT %s""", (SOURCE, remaining)).fetchall()
        conn.commit()
        found = 0
        attempted = 0
        for row in targets:
            uei = row["uei"]
            attempted += 1
            # Reserve the daily slot before the request. Never log an exception
            # or URL containing an API key.
            conn.execute("""INSERT INTO source_checkpoints(source_system,checkpoint_key,status,updated_at)
                VALUES (%s,%s,'running',now())
                ON CONFLICT(source_system,checkpoint_key) DO UPDATE SET status='running',updated_at=now()""",
                         (SOURCE, uei))
            conn.commit()
            try:
                response = session.get(API, params={"api_key":key,"ueiSAM":uei,
                    "includeSections":"entityRegistration,coreData,pointsOfContact"},
                    timeout=(8, 25), allow_redirects=False)
                if response.status_code != 200:
                    raise ValueError(f"HTTP {response.status_code}")
                profile = extract_public_profile(response.json(), uei)
            except (requests.RequestException, ValueError, TypeError, AttributeError):
                conn.execute("""UPDATE source_checkpoints SET status='failed',error_summary='Public SAM lookup failed'
                    WHERE source_system=%s AND checkpoint_key=%s""", (SOURCE, uei))
                conn.commit()
                print("Public SAM request failed; stopping to respect quota and source restrictions.")
                return 2
            conn.execute("""UPDATE source_checkpoints SET status='success',metadata=%s,
                records_seen=1,records_written=%s,error_summary=NULL,updated_at=now()
                WHERE source_system=%s AND checkpoint_key=%s""",
                (Jsonb(profile), int(bool(profile.get("website") or profile.get("name"))), SOURCE, uei))
            conn.commit()
            found += int(bool(profile.get("website") or profile.get("name")))
        print(f"Public SAM entity requests: {attempted}; profiles with usable information: {found}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
