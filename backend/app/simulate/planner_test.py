import pytest

from app.conftest import demo
from app.forecast.engine import build_basis
from app.ingest.service import resolve
from app.platform.api import AnalysisRequest, ScenarioParams
from app.simulate.engine import simulate
from app.simulate.planner import plan

BUDGET = 500_000
AGE = 2  # flagged month in the community demo


@pytest.fixture(scope="module")
def basis():
    ds = resolve(AnalysisRequest(source={"kind": "demo", "dataset_id": "komunitas"}))
    return build_basis(ds.customers, ds.analysis_date)


def params(**extra) -> ScenarioParams:
    return ScenarioParams(cost_per_customer=2800, **extra)


def summary(basis, **extra) -> dict:
    inputs = params(**extra).model_dump(exclude={"budget", "target_age", "max_duration_months"})
    return simulate(basis, **inputs, target_age=extra.get("target_age"))["summary"]


def test_fixed_duration_finds_no_affordable_offer(basis):
    allocation = plan(basis, params(budget=BUDGET), AGE)
    assert allocation["evaluated"] == 2
    assert allocation["choice"] == "skip" and allocation["recommended"] is None


def test_duration_search_matches_brute_force(basis):
    allocation = plan(basis, params(budget=BUDGET, max_duration_months=12), AGE)
    best = allocation["recommended"]
    assert allocation["evaluated"] == 24
    affordable = [
        s["net_gain"]
        for months in range(1, 13)
        for target in (None, AGE)
        if (s := summary(basis, duration_months=months, target_age=target))["net_gain"] > 0
        and s["total_cost"] <= BUDGET
    ]
    assert best["summary"]["net_gain"] == pytest.approx(max(affordable))
    assert (best["target_age"], best["duration_months"]) == (AGE, 4)
    assert best["stress_cost"] >= best["summary"]["total_cost"]
    assert allocation["lower_budget"]["summary"]["total_cost"] <= BUDGET * 0.8


def test_break_even_threshold_is_the_first_whole_percent(basis):
    best = plan(basis, params(budget=BUDGET, max_duration_months=12), AGE)["recommended"]
    m = best["min_reduction_pct"]
    assert m >= 1
    offer = {"target_age": AGE, "duration_months": 4}
    assert summary(basis, **offer, churn_change_pct=-m)["net_gain"] >= 0
    assert summary(basis, **offer, churn_change_pct=-(m - 1))["net_gain"] < 0


def test_api_returns_the_searched_plan(client):
    body = demo(
        "komunitas", params={"cost_per_customer": 2800, "budget": BUDGET, "max_duration_months": 12}
    )
    best = client.post("/v1/analysis/simulate", json=body).json()["allocation"]["recommended"]
    assert (best["target_age"], best["duration_months"]) == (AGE, 4)


def test_duration_search_cannot_exceed_the_horizon(client):
    body = demo("komunitas", params={"budget": 1, "max_duration_months": 12, "horizon_months": 6})
    assert client.post("/v1/analysis/simulate", json=body).status_code == 422
