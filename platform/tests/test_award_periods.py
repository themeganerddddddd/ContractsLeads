from scripts.award_periods import period

def test_period_requires_exact_id_and_valid_dates():
    row={"generated_unique_award_id":"A","category":"contract","period_of_performance":{"start_date":"2026-01-01","end_date":"2027-02-01","potential_end_date":"2030-01-01"}}
    assert period(row,"A")["end"]=="2027-02-01"
    assert period(row,"B") is None
    row["period_of_performance"]["end_date"]="2024-01-01"
    assert period(row,"A") is None
