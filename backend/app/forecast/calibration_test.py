import pytest

from app.conftest import demo
from app.forecast.calibration import adjusted

POINT = {
    "expected": 100.0,
    "p2_5": 80.0,
    "p10": 90.0,
    "p25": 95.0,
    "p50": 100.0,
    "p75": 105.0,
    "p90": 110.0,
    "p97_5": 120.0,
}


def test_adjusted_widens_outer_bounds_only():
    out = adjusted(POINT, {"80": 2.0, "95": 1.0})
    assert (out["p10"], out["p90"]) == (80.0, 120.0)
    # The 95% band may not end up narrower than the widened 80% band.
    assert (out["p2_5"], out["p97_5"]) == (80.0, 120.0)
    assert all(out[k] == POINT[k] for k in ("expected", "p25", "p50", "p75"))


def test_scale_one_keeps_the_interval():
    assert adjusted(POINT, {"80": 1.0, "95": 1.0}) == POINT


def test_demo_forecast_is_calibrated_and_ordered(client):
    body = client.post("/v1/analysis/forecast", json=demo("komunitas")).json()
    assert body["assumptions"]["active_calibration"] == "synthetic_by_horizon"
    for p in body["forecast"]:
        a = p["active"]
        assert a["p2_5"] <= a["p10"] <= a["p25"] <= a["p50"] <= a["p75"] <= a["p90"] <= a["p97_5"]


@pytest.mark.parametrize(
    "extra", [{"horizon_months": 3}, {"new_customers_per_month": 50}, {"segments": ["Pekerja"]}]
)
def test_other_requests_keep_raw_intervals(client, extra):
    response = client.post("/v1/analysis/forecast", json=demo("komunitas", **extra))
    assert response.status_code == 200, response.text
    assert "active_calibration" not in response.json()["assumptions"]
