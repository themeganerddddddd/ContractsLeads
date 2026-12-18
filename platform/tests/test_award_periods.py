from scripts.award_periods import period

def test_period_requires_exact_id_and_valid_dates():
    row={"generated_unique_award_id":"A","category":"contract","period_of_performance":{"start_date":"2026-01-01","end_date":"2027-02-01","potential_end_date":"2030-01-01"}}
    assert period(row,"A")["end"]=="2027-02-01"
    assert period(row,"B") is None
    row["period_of_performance"]["end_date"]="2024-01-01"
    assert period(row,"A") is None

def test_bulk_periods_require_complete_id_and_skip_duplicates(monkeypatch):
    from scripts import award_periods as m
    key = "CONT_AWD_ABCD_1234_-NONE-_-NONE-"
    row = {"generated_internal_id": key, "Start Date":"2025-01-01","End Date":"2027-01-01"}
    class Response:
        status_code = 200
        def raise_for_status(self): pass
        def json(self):
            return {"results":[dict(row, generated_internal_id=key.replace("1234","9999")), row, row]}
    monkeypatch.setattr(m, "sleep", lambda n: None)
    monkeypatch.setattr(m.requests.Session, "post", lambda *a,**kw: Response())
    assert list(m.bulk_collect([key])) == [{"id":key,"start":"2025-01-01","end":"2027-01-01"}]
