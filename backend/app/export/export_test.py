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
    assert "before margins and other operating expenses" in md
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
