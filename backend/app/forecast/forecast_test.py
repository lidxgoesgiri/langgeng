from datetime import date

import pytest

from app.audit.backtest import truncate
from app.conftest import demo
from app.demo.catalog import ANALYSIS_DATE, load_csv
from app.forecast.engine import build_basis, forecast, history, project
from app.ingest.csv_guard import Customer, parse_csv
from app.platform.apperr import AppError


def test_project_without_churn_adds_new_customers_each_month():
    basis = {
        "hazard": [0.0, 0.0],
        "tail_hazard": 0.0,
        "groups": [{"age": 1, "count": 10, "value": 1000.0}],
        "new_per_month": 2.0,
        "avg_value_new": 50.0,
    }
    rows = project(basis, 3, [1.0, 1.0, 1.0], 1.0)
    assert [r["active"] for r in rows] == [12.0, 14.0, 16.0]
    assert rows[-1]["mrr"] == 1000.0 + 6 * 50.0
    assert all(r["churned"] == 0.0 for r in rows)


def test_project_applies_hazard_by_age_and_tail():
    basis = {
        "hazard": [0.0, 0.5],
        "tail_hazard": 0.1,
        "groups": [{"age": 0, "count": 100, "value": 100.0}],
        "new_per_month": 0.0,
        "avg_value_new": 1.0,
    }
    rows = project(basis, 2, [1.0, 1.0], 1.0)
    assert rows[0]["active"] == pytest.approx(50.0)  # month 1 hazard 0.5
    assert rows[1]["active"] == pytest.approx(45.0)  # beyond observed ages: tail 0.1


@pytest.mark.parametrize("dataset_id", ["umkm", "komunitas", "saas"])
def test_intervals_are_ordered_and_hold_the_central_value(dataset_id):
    customers = parse_csv(load_csv(dataset_id), 50_000).customers
    result = forecast(customers, ANALYSIS_DATE, 6, f"test-{dataset_id}")
    assert result["interval_kind"] == "prediction"
    for p in result["forecast"]:
        a = p["active"]
        assert a["p2_5"] <= a["p10"] <= a["p25"] <= a["p50"] <= a["p75"] <= a["p90"] <= a["p97_5"]
        assert a["p2_5"] <= a["expected"] <= a["p97_5"]


def test_forecast_is_idempotent(client):
    first = client.post("/v1/analysis/forecast", json=demo("saas", horizon_months=3)).json()
    again = client.post("/v1/analysis/forecast", json=demo("saas", horizon_months=3)).json()
    assert first == again


def test_too_little_history_is_refused():
    customers = [
        Customer(str(i), date(2026, 10, 1 + i % 28), None, 100.0, "A", "P") for i in range(40)
    ]
    with pytest.raises(AppError) as err:
        forecast(customers, date(2026, 12, 1), 6, "short")
    assert err.value.code == "INSUFFICIENT_HISTORY"
    assert err.value.details[0]["required"] == 3


@pytest.mark.parametrize(
    ("analysis_date", "last_history", "first_forecast"),
    [(date(2026, 10, 31), "2026-10", "2026-11"), (date(2026, 11, 15), "2026-10", "2026-11")],
)
def test_forecast_starts_after_the_last_history_month(analysis_date, last_history, first_forecast):
    customers = truncate(parse_csv(load_csv("umkm"), 50_000).customers, analysis_date)
    result = forecast(customers, analysis_date, 3, "month-end")
    assert history(customers, analysis_date)[-1]["month"] == last_history
    assert result["forecast"][0]["month"] == first_forecast
    assert build_basis(customers, analysis_date)["start_month"] == first_forecast


@pytest.mark.parametrize("dataset", ["umkm", "saas", "komunitas"])
def test_only_headline_cohort_cell_is_excluded(dataset):
    from app.survival.engine import pooled_curve

    customers = parse_csv(load_csv(dataset), 50_000).customers
    result = forecast(customers, ANALYSIS_DATE, 1, dataset, draws=20)
    cells = result["assumptions"]["excluded_cohort_cells"]
    assert cells == ([{"cohort": "2026-03", "month": 3}] if dataset == "umkm" else [])
    pooled = pooled_curve(customers, ANALYSIS_DATE)
    for age, rate in enumerate(result["simulation_basis"]["hazard"]):
        expected = 53 / 1184 if cells and age == 3 else pooled[age].hazard
        assert rate == pytest.approx(expected, abs=1e-9)


def test_partial_month_gap():
    customers = parse_csv(load_csv("umkm"), 50_000).customers
    result = forecast(customers, date(2026, 12, 19), 1, "partial", draws=20)
    assert any("PARTIAL_MONTH_GAP" in w and "2026-12-19" in w for w in result["warnings"])
