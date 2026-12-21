from datetime import date
import pytest
from scripts.import_warn_index import normalize
from scripts.collect_sec_disclosures import parse_index,index_url

def test_warn_preserves_original_evidence_and_omits_estimates():
    row={"notice_id":"a"*32,"state":"MD","employer":"Test LLC","notice_date":"2026-12-01",
        "effective_date":"2027-01-01","effective_date_estimated":"true","layoff_count":"100",
        "closure_category":"Layoff","city":"Baltimore","county":"","source_url":"https://labor.maryland.gov/example",
        "raw_notice_url":"https://labor.maryland.gov/notice"}
    result=normalize(row,date(2026,12,16))
    assert result["effective_date"] is None
    assert result["workers"]==100
    assert result["source_url"]==row["raw_notice_url"]
    assert normalize(dict(row,closure_category="Non-WARN"),date(2026,12,16))["category"]=="Non-WARN"
    assert normalize(dict(row,notice_date="2024-01-01"),date(2026,12,16)) is None
    assert normalize(dict(row,source_url="javascript:alert(1)",raw_notice_url=""),date(2026,12,16)) is None

def test_sec_index_does_not_invent_funding():
    text="CIK|Company Name|Form Type|Date Filed|Filename\n123|Test Inc|D|2020-04-01|edgar/data/123/0000000123-20-000001.txt\n"
    result=parse_index(text)
    assert len(result)==1
    assert result[0]["cik"]=="0000000123"
    assert result[0]["form"]=="D"
    assert "amount" not in result[0]
    assert result[0]["source_url"].startswith("https://www.sec.gov/Archives/")
    assert "QTR2" in index_url(date(2020,4,1))
    with pytest.raises(ValueError):
        parse_index("<html>blocked</html>")


def test_sec_index_transient_error_retries_but_access_denial_does_not(monkeypatch):
    from unittest.mock import Mock
    from datetime import date
    import requests
    import pytest
    from scripts import collect_sec_disclosures as sec

    def response(status):
        result = requests.Response()
        result.status_code = status
        result.url = sec.index_url(date(2026, 12, 18))
        return result

    monkeypatch.setattr(sec.time, "sleep", lambda _: None)
    session = Mock()
    session.get.side_effect = [response(503), response(200)]
    assert sec.fetch_index(session, date(2026, 12, 18)).status_code == 200
    assert session.get.call_count == 2

    session = Mock()
    session.get.return_value = response(403)
    with pytest.raises(requests.HTTPError):
        sec.fetch_index(session, date(2026, 12, 18))
    assert session.get.call_count == 1

    session = Mock()
    session.get.return_value = response(404)
    assert sec.fetch_index(session, date(2026, 12, 18)) is None


def test_sec_daily_master_index_real_header_and_compact_dates():
    body = (
        "Description: Daily Index of EDGAR Dissemination Feed\n"
        "Last Data Received: Dec 18, 2026\n\n"
        "CIK|Company Name|Form Type|Date Filed|File Name\n"
        "------------------------------------------\n"
        "123|Example Issuer|8-K|20261218|edgar/data/123/0000000123-26-000001.txt\n"
        "456|Example Issuer Two|424B2|20261218|edgar/data/456/0000000456-26-000001.txt\n"
    )
    result = parse_index(body)
    assert len(result) == 1
    assert result[0]["filed"] == "2026-12-18"
    assert result[0]["source_url"].endswith("edgar/data/123/0000000123-26-000001.txt")
    with pytest.raises(ValueError, match="no filing rows"):
        parse_index("CIK|Company Name|Form Type|Date Filed|File Name\n------\n")
    with pytest.raises(ValueError, match="invalid filing date"):
        parse_index(body.replace("20261218", "20261318"))
