from app.conftest import demo
from app.testkit.contract import committed_schema, live_schema

ENDPOINTS = {
    ("get", "/v1/health"),
    ("get", "/v1/demo/datasets"),
    ("get", "/v1/demo/datasets/{dataset_id}"),
    ("post", "/v1/ingest/validate"),
    ("post", "/v1/analysis/survival"),
    ("post", "/v1/analysis/forecast"),
    ("post", "/v1/analysis/simulate"),
    ("post", "/v1/analysis/backtest"),
    ("post", "/v1/report"),
    ("post", "/v1/report/verify"),
    ("post", "/v1/explain"),
}


def test_committed_contract_matches_the_app():
    """Regenerate with `uv run python cmd/export_openapi.py` after changing the API."""
    assert committed_schema() == live_schema()


def test_contract_lists_every_endpoint():
    paths = committed_schema()["paths"]
    found = {(m, p) for p, ops in paths.items() for m in ops}
    assert found >= ENDPOINTS


def test_responses_carry_security_headers_and_signatures(client):
    r = client.post("/v1/analysis/survival", json=demo("saas"))
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["cache-control"] == "no-store"
    assert r.json()["signature"].startswith("hmac-sha256:")


def test_unknown_fields_are_rejected_without_echoing_input(client):
    r = client.post(
        "/v1/analysis/survival", json={**demo("saas"), "secret_column": "customer data"}
    )
    assert r.status_code == 422
    assert "customer data" not in r.text
    assert r.json()["error"]["code"] == "INVALID_PARAMETER"


def test_oversized_body_is_refused_before_parsing(client):
    r = client.post(
        "/v1/ingest/validate",
        content=b"{}",
        headers={"content-length": str(10 * 1024 * 1024), "content-type": "application/json"},
    )
    assert r.status_code == 413 and r.json()["error"]["code"] == "CSV_TOO_LARGE"


def test_cors_allows_only_configured_origins(client):
    ok = client.options(
        "/v1/health",
        headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "GET"},
    )
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:3000"
    bad = client.options(
        "/v1/health",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"},
    )
    assert "access-control-allow-origin" not in bad.headers


def test_every_analysis_endpoint_answers_the_demo(client):
    for path in ("survival", "forecast", "backtest"):
        assert client.post(f"/v1/analysis/{path}", json=demo("umkm")).status_code == 200
    sim = client.post(
        "/v1/analysis/simulate", json=demo("umkm", params={"churn_change_pct": -20})
    ).json()
    assert len(sim["months"]) == 12 and sim["months"][0]["label"] == "2026-12"


def test_only_the_docs_page_may_load_swagger_ui(client):
    docs = client.get("/docs").headers["content-security-policy"]
    api = client.get("/v1/health").headers["content-security-policy"]
    assert "https://cdn.jsdelivr.net" in docs and "frame-ancestors 'none'" in docs
    assert api == "default-src 'none'; frame-ancestors 'none'"
