"""Bounded discovery of named, announced state expansion projects.

Reviewed seed records preserve their original publication dates. The automated
collector is deliberately conservative: only configured official publishers, a
named company in a specific expansion/new-facility headline, and a source
publication date qualify. Never infer an entity match, actual job creation or
a probability. Unsupported or unparseable articles are skipped.
"""
from __future__ import annotations

import hashlib
import json
import re
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import urljoin, urlsplit, urlunsplit

import psycopg
import requests
from bs4 import BeautifulSoup
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from ingestion.config import Settings

SOURCE = "state_expansion_public"
SEED = Path(__file__).with_name("state_expansion_seed.json")
# Host/path allowlists are intentionally narrow. Additional state publishers
# can be configured here after their published article templates are tested.
PUBLISHERS = {
    "SC": ("https://governor.sc.gov/news", r"/news/\d{4}-\d{2}/[^/]+/?"),
    "LA": ("https://www.opportunitylouisiana.gov/news", r"/news/[^/]+/?"),
    "NC": ("https://governor.nc.gov/press-release-terms/economic-opportunity", r"/news/press-releases/\d{4}/\d{2}/\d{2}/[^/]+/?"),
    "UT": ("https://business.utah.gov/category/tax-credits/", r"/tax-credits/[^/]+/?"),
    "AZ": ("https://www.azcommerce.com/news-events/", r"/news-events/news/\d{4}/\d{2}/[^/]+/?"),
}
HOSTS = {
    "SC": {"governor.sc.gov", "www.governor.sc.gov"},
    "LA": {"opportunitylouisiana.gov", "www.opportunitylouisiana.gov"},
    "NC": {"governor.nc.gov", "commerce.nc.gov", "www.commerce.nc.gov"},
    "AL": {"governor.alabama.gov"}, "GA": {"georgia.org", "www.georgia.org"},
    "KY": {"newkentuckyhome.ky.gov"}, "PA": {"dced.pa.gov"},
    "OH": {"governor.ohio.gov"}, "UT": {"business.utah.gov"},
    "AZ": {"azcommerce.com", "www.azcommerce.com"}, "MI": {"michiganbusiness.org", "www.michiganbusiness.org"},
}
HEADLINE = re.compile(r"^(.{2,100}?)\s+(expands?|expanding|selects?|chooses?|establishes?|opens?|plans?|to invest|invests?|adds?|announces?|grows?)\b", re.I)
PROJECT = re.compile(r"\b(expan\w*|manufactur\w*|facilit\w*|operations?|production|headquarters|distribution center|capacity)\b", re.I)
NEGATIVE = re.compile(r"\b(annual report|trade mission|grant program|infrastructure program|governor|department|state of|four companies|three companies|two companies|economic development|new jobs for rural)\b", re.I)
MONTH_DATE = re.compile(r"\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.? \d{1,2}, \d{4}\b", re.I)


def valid_url(state, value):
    try:
        u = urlsplit(value)
        return u.scheme == "https" and not u.username and not u.password and not u.port and u.hostname in HOSTS.get(state, set())
    except ValueError:
        return False


def canonical_url(value):
    u = urlsplit(value)
    return urlunsplit(("https", u.netloc.removeprefix("www."), u.path.rstrip("/"), "", ""))


def published_date(soup, article, url):
    for selector in ('meta[property="article:published_time"]', 'meta[name="datePublished"]', 'time[datetime]'):
        for tag in article.select(selector) if selector.startswith("time") else soup.select(selector):
            try:
                return date.fromisoformat((tag.get("content") or tag.get("datetime") or "")[:10])
            except ValueError:
                continue
    path = urlsplit(url).path
    hit = re.search(r"/(\d{4})/(\d{2})/(\d{2})/", path)
    if hit:
        try:
            return date(*map(int, hit.groups()))
        except ValueError:
            return None
    # SC and LED publish the full date above the article body.
    hit = MONTH_DATE.search(article.get_text(" ", strip=True)[:600])
    if hit:
        for fmt in ("%B %d, %Y", "%b %d, %Y"):
            try:
                return datetime.strptime(hit.group().replace(".", ""), fmt).date()
            except ValueError:
                pass
    return None


def parse_article(state, html, url, today):
    if not valid_url(state, url):
        return None
    soup = BeautifulSoup(html, "html.parser")
    article = soup.find("article") or soup.find("main")
    if not article:
        return None
    h = article.find("h1") or soup.find("h1")
    if not h:
        return None
    title = " ".join(h.stripped_strings)
    if not PROJECT.search(title) or re.search(r"\b(annual report|trade mission|grant program|awards? grants)\b", title, re.I):
        return None
    when = published_date(soup, article, url)
    if not when or not today-timedelta(days=90) <= when <= today:
        return None
    company = ""
    if state in ("SC", "LA", "UT", "AZ"):
        hit = HEADLINE.match(title)
        if hit:
            company = hit.group(1).strip(" ,:–—")
    elif state == "NC":
        # Only accept an explicit named company in the announcement lede.
        for paragraph in article.find_all("p", limit=6):
            hit = re.match(r"Today Governor [A-Za-z .'-]+ announced (.{2,100}?), (?:an? |the )", paragraph.get_text(" ", strip=True), re.I)
            if hit:
                company = hit.group(1).strip()
                break
    if not company or NEGATIVE.search(company) or not re.search(r"[A-Za-z]", company):
        return None
    # Do not extract job counts from prose (temporary/indirect/existing vs
    # actual new jobs can be ambiguous); only reviewed records contain them.
    # County only when explicitly named in the headline.
    county_hit = re.search(r"\b([A-Z][A-Za-z-]+(?: [A-Z][A-Za-z-]+)?) County\b", title)
    county = county_hit.group(1) if county_hit and state in ("SC","UT") else ""
    return {"state": state, "company": company, "published_date": when.isoformat(),
        "city": "", "county": county, "title": title[:250], "workers": None,
        "source_url": url, "source": "Official state economic development release",
        "record_status": "announced"}


def write_project(conn, record):
    key = "project:"+hashlib.md5((re.sub(r"^https://(?:www\.)?", "", record["source_url"])+"|"+record["company"].lower()).encode()).hexdigest()
    conn.execute("""INSERT INTO source_checkpoints(source_system,checkpoint_key,status,metadata,records_seen,records_written)
        VALUES (%s,%s,'success',%s,1,1)
        ON CONFLICT(source_system,checkpoint_key) DO NOTHING""", (SOURCE,key,Jsonb(record)))


def collect(session, state, known, today):
    index, pattern = PUBLISHERS[state]
    response = session.get(index, timeout=(5,12))
    response.raise_for_status()
    if not valid_url(state,response.url):
        raise ValueError("Unexpected source redirect")
    soup = BeautifulSoup(response.text,"html.parser")
    links = []
    for a in soup.select("a[href]"):
        href = urljoin(response.url,a["href"])
        label = " ".join(a.stripped_strings)
        if valid_url(state,href) and re.fullmatch(pattern,urlsplit(href).path) and PROJECT.search(label):
            key = canonical_url(href)
            if key not in known and key not in {canonical_url(link) for link in links}:
                links.append(href)
    # Bound calls even when a press archive is very long.
    for href in links[:8]:
        response = session.get(href,timeout=(5,12))
        if response.status_code != 200:
            continue
        record = parse_article(state,response.text,response.url,today)
        if record:
            yield record


def main():
    today=date.today()
    failed=0
    with psycopg.connect(Settings.from_env().database_url,row_factory=dict_row) as conn:
        conn.execute("""INSERT INTO data_sources(source_system,name,country_code,official_url,source_market,update_frequency)
          VALUES (%s,'State company expansion announcements','US','https://www.usa.gov/state-governments','US_STATE_EXPANSIONS','six-hourly')
          ON CONFLICT(source_system) DO NOTHING""",(SOURCE,))
        for row in json.loads(SEED.read_text()):
            if valid_url(row["state"],row["source_url"]) and row["published_date"] <= today.isoformat():
                write_project(conn,row)
        conn.commit()
        known={canonical_url(r["url"]) for r in conn.execute("SELECT metadata->>'source_url' AS url FROM source_checkpoints WHERE source_system=%s AND checkpoint_key LIKE 'project:%%'",(SOURCE,)) if r["url"]}
        with requests.Session() as session:
            session.headers["User-Agent"]="FirmQuarry public data discovery (support@firmquarry.com)"
            for state in PUBLISHERS:
                try:
                    count=0
                    for row in collect(session,state,known,today):
                        url=canonical_url(row["source_url"])
                        if url in known:
                            continue
                        write_project(conn,row)
                        known.add(url)
                        count+=1
                    conn.commit()
                    print(json.dumps({"state":state,"new_projects":count}))
                except Exception as exc:
                    conn.rollback()
                    failed+=1
                    print(json.dumps({"state":state,"error_type":type(exc).__name__}))
        conn.execute("""UPDATE data_sources SET last_attempt_at=now(),quality_status=%s,
            last_success_at=CASE WHEN %s < %s THEN now() ELSE last_success_at END,updated_at=now()
            WHERE source_system=%s""",("healthy" if not failed else "partial" if failed<len(PUBLISHERS) else "degraded",failed,len(PUBLISHERS),SOURCE))
        conn.commit()
    return 2 if failed==len(PUBLISHERS) else 0


if __name__=="__main__":
    raise SystemExit(main())
