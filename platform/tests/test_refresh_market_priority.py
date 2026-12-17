"""Guard the national refresh batch from being crowded out by international imports."""
import ast
from pathlib import Path

def test_changed_assessments_interleave_markets_and_prefer_actual_recent_evidence():
    path = Path(__file__).resolve().parents[1] / "scripts" / "refresh_changed_assessments.py"
    module = ast.parse(path.read_text())
    statement = next(ast.literal_eval(node.value) for node in module.body
                     if isinstance(node, ast.Assign) and any(isinstance(target, ast.Name) and target.id == "SQL" for target in node.targets))
    assert "max(event_at) signal_at" in statement
    assert "PARTITION BY is_us ORDER BY signal_at DESC NULLS LAST" in statement
    assert "is_us AND market_rank<=25" in statement
    assert "NOT is_us AND market_rank<=10" in statement
    assert "NOT c.is_demo AND NOT c.is_benchmark" in statement
    assert "m.generated_at>=r.changed" in statement
    assert "LIMIT 35" in statement
