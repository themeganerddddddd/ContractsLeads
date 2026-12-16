from datetime import date
from scripts.collect_official_announcements import clean_record

def test_source_provenance_and_dates_are_required():
    record={"url":"https://www.war.gov/news/contracts/example","title":"Contracts for today","announcement_date":date.today().isoformat()}
    assert clean_record(record,"war")["published_date"]==date.today().isoformat()
    assert clean_record({**record,"url":"https://unrelated.example/news"},"war") is None
    assert clean_record({**record,"announcement_date":None},"war") is None
    assert clean_record({**record,"url":"https://war.gov.evil.example/news"},"war") is None
