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
    assert r["filename"] == "langgeng-umkm-2026-12-01-en.md"
    assert client.post("/v1/report/verify", json={"markdown": md}).json() == {"valid": True}
    tampered = md.replace("Kopi Pagi", "Kopi Sore", 1)
    assert client.post("/v1/report/verify", json={"markdown": tampered}).json() == {"valid": False}


def test_report_is_idempotent_and_crlf_safe(client):
    a = _report(client, locale="id")
    b = _report(client, locale="id")
    assert a == b
    crlf = a["markdown"].replace("\n", "\r\n")
    assert client.post("/v1/report/verify", json={"markdown": crlf}).json() == {"valid": True}
