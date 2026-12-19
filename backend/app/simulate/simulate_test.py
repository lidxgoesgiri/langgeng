import json
from pathlib import Path

import pytest

from app.simulate.engine import simulate

BASIS = {
    "hazard": [0.0, 0.1, 0.1],
    "tail_hazard": 0.1,
    "groups": [{"age": 1, "count": 100, "value": 10_000.0}],
    "new_per_month": 0.0,
    "avg_value_new": 100.0,
}
PARITY = Path(__file__).parent / "parity_cases.json"


def test_no_change_means_no_difference():
    r = simulate(BASIS, 0.0, 0.0, 0.0, 3, 6)
    assert all(m["customers_saved"] == 0 and m["delta_mrr"] == 0 for m in r["months"])
    assert r["summary"]["break_even_month"] is None and r["summary"]["roi"] is None


def test_hand_computed_scenario():
    # Baseline keeps 90% per month, scenario (churn -50% for 1 month) keeps 95% in month 1.
    r = simulate(BASIS, -50.0, 0.0, 10.0, 1, 2)
    m1, m2 = r["months"]
    assert m1["active_baseline"] == pytest.approx(90.0)
    assert m1["active_scenario"] == pytest.approx(95.0)
    assert m1["delta_mrr"] == pytest.approx(500.0)  # 5 customers x 100
    assert m1["cost"] == pytest.approx(1000.0)  # 10 x 100 customers at the start of month 1
    assert m1["net_cumulative"] == pytest.approx(-500.0)
    assert m2["active_scenario"] == pytest.approx(85.5)  # back to baseline hazard
    assert m2["cost"] == 0.0
    assert m2["net_cumulative"] == pytest.approx(-500.0 + 450.0)
    assert r["summary"]["break_even_month"] is None


def test_break_even_month():
    r = simulate(BASIS, -50.0, 0.0, 1.0, 1, 3)
    assert r["summary"]["break_even_month"] == 1
    assert r["summary"]["roi"] > 0


def test_price_change_moves_mrr_not_customers():
    r = simulate(BASIS, 0.0, 10.0, 0.0, 3, 3)
    assert r["months"][0]["customers_saved"] == 0
    assert r["months"][0]["mrr_scenario"] == pytest.approx(r["months"][0]["mrr_baseline"] * 1.1)


def test_targeted_intervention_reaches_only_that_month_of_life():
    hit = simulate(BASIS, -50.0, 0.0, 10.0, 1, 2, target_age=2)  # the 100 enter month 2 now
    assert hit["months"][0]["active_scenario"] == pytest.approx(95.0)
    assert hit["months"][0]["cost"] == pytest.approx(1000.0)
    miss = simulate(BASIS, -50.0, 0.0, 10.0, 1, 2, target_age=3)  # nobody enters month 3 yet
    assert miss["months"][0]["customers_saved"] == 0 and miss["months"][0]["cost"] == 0.0


def test_parity_fixture_matches_engine():
    """The browser engine replays these cases; regenerate with `uv run python cmd/export_demo.py`."""
    cases = json.loads(PARITY.read_text(encoding="utf-8"))
    assert len(cases) >= 3
    for case in cases:
        p = case["params"]
        result = simulate(
            case["basis"],
            p["churn_change_pct"],
            p["price_change_pct"],
            p["cost_per_customer"],
            p["duration_months"],
            p["horizon_months"],
            p.get("target_age"),
            p.get("margin_pct", 100),
        )
        assert result["months"] == case["expected"]["months"]
        assert result["summary"] == case["expected"]["summary"]


@pytest.mark.parametrize("price", [-10, 0, 5])
def test_price_alone_cannot_pay_for_the_program(price):
    s = simulate(BASIS, 0, price, 2, 3, 6, target_age=2)["summary"]
    assert s["program_revenue"] == s["customers_saved_end"] == 0
    assert s["roi"] == -1 and s["break_even_month"] is None
    assert s["combined_net"] == pytest.approx(s["price_revenue"] - s["total_cost"])


def test_margin_applies_to_incremental_revenue_not_program_cost():
    s = simulate(BASIS, -50, 10, 1, 1, 1, margin_pct=30)["summary"]
    assert s["price_revenue"] == pytest.approx(900)
    assert s["program_revenue"] == pytest.approx(550)
    assert s["net_gain"] == pytest.approx(65)
    assert s["combined_net"] == pytest.approx(335)
