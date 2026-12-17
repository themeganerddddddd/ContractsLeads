from datetime import date
from scripts.collect_state_expansions import parse_article, valid_url, canonical_url

def test_named_project_remains_an_announcement():
    source="https://governor.sc.gov/news/2026-12/sample"
    html='<main><article><h1>Example Manufacturing expands Saluda County operations</h1><time datetime="2026-12-16">December 16, 2026</time><p>Plans to grow.</p></article></main>'
    record=parse_article("SC",html,source,date(2026,12,17))
    assert record["company"]=="Example Manufacturing"
    assert record["county"]=="Saluda"
    assert record["published_date"]=="2026-12-16"
    assert record["record_status"]=="announced"
    assert record["workers"] is None

def test_reject_generic_and_future_announcement():
    source="https://governor.sc.gov/news/2026-12/sample"
    generic='<main><h1>Governor announces expansion grant program</h1><time datetime="2026-12-16"/></main>'
    future='<main><h1>Example Corp expands operations</h1><time datetime="2027-01-01"/></main>'
    assert parse_article("SC",generic,source,date(2026,12,17)) is None
    assert parse_article("SC",future,source,date(2026,12,17)) is None
    assert not valid_url("SC","https://governor.sc.gov.example.com/news")
    assert not valid_url("SC","https://login@governor.sc.gov/news")
    assert canonical_url("https://www.governor.sc.gov/news/foo/?x=1")=="https://governor.sc.gov/news/foo"
