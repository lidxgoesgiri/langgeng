from app.conftest import demo


def _report(client, **extra):
    return client.post("/v1/report", json=demo("umkm", **extra)).json()


def test_report_has_every_section_and_verifies(client):
    r = _report(client, locale="en", scenario={"churn_change_pct": -20, "cost_per_customer": 3000})
    md = r["markdown"]
    for heading in (
        "## Key finding",
        "## KPI summary",
        "## Retention by cohort",
        "## Forecast",
        "## What-if scenario",
        "## Forecast backtest",
        "## Method",
    ):
        assert heading in md
    assert "synthetic data" in md
    assert "39.9%" in md and "4.48%" in md
    assert "three-month trend 7.5%" in md and "8 distinct calendar months" in md
    assert "Program ROI and break-even compare offers at the same price" in md
    assert r["filename"] == "langgeng-umkm-2026-12-01-en.md"
    assert client.post("/v1/report/verify", json={"markdown": md}).json() == {"valid": True}
    tampered = md.replace("Kopi Pagi", "Kopi Sore", 1)
    assert client.post("/v1/report/verify", json={"markdown": tampered}).json() == {"valid": False}


def test_targeted_report_distinguishes_churn_and_price(client):
    md = _report(client, locale="id", scenario={"target_age": 3, "price_change_pct": 5})["markdown"]
    assert "harga berlaku untuk semua pelanggan" in md
    assert "perubahan churn dan biaya hanya pada bulan langganan ke-3" in md
    assert "Total biaya program" in md and "Tambahan pendapatan" in md
    assert "biaya operasional" in md and "4,48%" in md


def test_report_is_idempotent_and_crlf_safe(client):
    a = _report(client, locale="id")
    b = _report(client, locale="id")
    assert a == b
    crlf = a["markdown"].replace("\n", "\r\n")
    assert client.post("/v1/report/verify", json={"markdown": crlf}).json() == {"valid": True}


def test_signed_budget_choice_matches_offer_economics(client):
    for budget, choice in [
        (0, "No program"),
        (1_000_000, "Month 2 only"),
        (10_000_000, "Every customer"),
    ]:
        params = {"budget": budget, "cost_per_customer": 2800}
        response = client.post("/v1/report", json=demo("komunitas", locale="en", scenario=params))
        md = response.json()["markdown"]
        assert f"Highest contribution within budget · {choice}" in md
        assert "IDR\xa0749,066" in md
        assert "13 visible cohorts" in md and "22.58% to 39.06%" in md
        assert client.post("/v1/report/verify", json={"markdown": md}).json()["valid"]


def test_price_only_gain_stays_out_of_signed_report_roi(client):
    response = _report(
        client,
        locale="en",
        scenario={
            "target_age": 3,
            "churn_change_pct": 0,
            "price_change_pct": 5,
            "margin_pct": 30,
            "cost_per_customer": 3500,
        },
    )
    md = response["markdown"]
    assert "contribution margin 30.00%" in md
    assert "Added program revenue at the same price: IDR\xa00" in md
    assert "-100.0%" in md and "not reached within the horizon" in md
    assert client.post("/v1/report/verify", json={"markdown": md}).json()["valid"]


def test_report_separates_recommendation_from_active_scenario(client):
    params = {"budget": 500_000, "cost_per_customer": 2800, "max_duration_months": 12}
    response = client.post("/v1/report", json=demo("komunitas", locale="en", scenario=params))
    md = response.json()["markdown"]
    assert "Highest contribution within budget · Month 2 only · 4 months" in md
    assert "Durations evaluated · 1–12 months" in md
    assert "### Active scenario · Every customer · 6 months" in md
    assert "Active scenario exceeds the budget." in md
    assert "calibrated by horizon on separate synthetic data" in md
    assert client.post("/v1/report/verify", json={"markdown": md}).json()["valid"]


def test_report_says_when_the_scenario_is_left_out(client):
    rows = "".join(
        f"c{i},2026-05-0{1 + i % 5},{'2026-06-10' if i < 3 else ''},50000\n" for i in range(12)
    )
    body = {
        "source": {"kind": "csv", "csv": "customer_id,join_date,churn_date,monthly_value\n" + rows},
        "analysis_date": "2026-07-01",
        "locale": "en",
        "scenario": {"churn_change_pct": -10},
    }
    small = client.post("/v1/report", json=body).json()
    assert small["scenario_included"] is False
    assert "churn was –" not in small["markdown"]
    full = client.post(
        "/v1/report", json=demo("umkm", locale="en", scenario={"churn_change_pct": -10})
    )
    assert full.json()["scenario_included"] is True
