import pytest

from app.conftest import demo
from app.platform import explain as explain_mod
from app.platform.ratelimit import RateLimiter
from app.platform.signing import sign, signed, verify

FACTS = {"cohort": "Mar 2026", "month": "3", "lost_pct": "39,9%"}


def test_signing_roundtrip_and_tamper_detection():
    payload = signed({"a": 1, "b": [1.5, "x"]})
    assert payload["signature"].startswith("hmac-sha256:")
    assert verify(payload, payload["signature"])
    assert not verify({**payload, "a": 2}, payload["signature"])
    assert sign({"b": [1.5, "x"], "a": 1}) == payload["signature"]  # key order does not matter


def test_rate_limiter_refills():
    limiter = RateLimiter(capacity=2, per_seconds=60)
    assert limiter.check("ip") == 0 and limiter.check("ip") == 0
    assert limiter.check("ip") > 0
    assert limiter.check("other") == 0


@pytest.mark.parametrize(
    ("text", "ok"),
    [
        ("Cohort {cohort} collapses in month {month}.", True),
        ("Cohort {cohort} lost 40% in month {month}.", False),  # digit typed by the model
        ("Cohort {unknown} collapses.", False),  # placeholder the engine did not provide
        ("Cohort {Cohort} collapses.", False),  # malformed placeholder would print raw
        ("Cohort {cohort collapses in month {month}.", False),
        ("", False),
    ],
)
def test_number_guard(text, ok):
    assert explain_mod.check_text(text, FACTS, 200) is ok


def _survival(client):
    return client.post("/v1/analysis/survival", json=demo("umkm")).json()


@pytest.mark.parametrize("dataset", ["umkm", "komunitas", "saas"])
def test_only_allowed_metrics_are_sent_to_claude(client, dataset, monkeypatch):
    survival = client.post("/v1/analysis/survival", json=demo(dataset)).json()
    forecast = client.post("/v1/analysis/forecast", json=demo(dataset)).json()
    sent = {}

    def reply(kind, facts, locale):
        sent.update(facts)
        return {"bullets": ["Monthly revenue is {mrr}."], "actions": ["see_forecast"]}

    _with_key(monkeypatch, reply)
    result = explain_mod.explain(survival, forecast, "en", "auto")
    assert result["source"] == "claude"
    assert set(sent) == set(explain_mod.CONTEXT_METRICS)
    assert not {"cohort", "month", "cohort_low", "lost_pct", "at_risk"} & sent.keys()
    prompt = explain_mod._prompt(survival["finding"]["type"], sent, "en")
    for key, value in sent.items():
        note = explain_mod.CONTEXT_METRICS[key]
        assert not any(ch.isdigit() for ch in note), key
        assert f"{{{key}}} = {value} — {note}" in prompt


def test_template_when_no_key(client):
    r = client.post("/v1/explain", json=demo("umkm", locale="en")).json()
    assert r["source"] == "template" and r["fallback_reason"] == "no_api_key"
    assert r["headline"] == "Churn rose in month 3 for the Mar 2026 cohort."
    assert [a["id"] for a in r["actions"]] == ["churn_minus_20", "see_forecast"]
    assert r["signature"].startswith("hmac-sha256:")


def _with_key(monkeypatch, reply):
    settings = explain_mod.get_settings()
    monkeypatch.setattr(
        explain_mod,
        "get_settings",
        lambda: type(settings)(
            **{**settings.__dict__, "anthropic_api_key": "k", "explain_llm": True}
        ),
    )
    monkeypatch.setattr(explain_mod, "_ask_claude", reply)
    explain_mod._cache.clear()


def test_claude_text_is_filled_from_engine_facts(client, monkeypatch):
    def reply(kind, facts, locale):
        return {
            "headline": "{cohort} leaks at month {month}",
            "summary": "It lost {lost_pct} of customers in month {month}.",
            "bullets": ["MRR at risk is {mrr_at_risk}."],
            "actions": ["churn_minus_20", "not_an_action"],
            "_model": "claude-opus-5-5",
        }

    _with_key(monkeypatch, reply)
    r = explain_mod.explain(_survival(client), None, "en", "auto")
    assert r["source"] == "claude" and r["model"] == "claude-opus-5-5"
    assert r["headline"] == "Churn rose in month 3 for the Mar 2026 cohort."
    assert r["bullets"] == [f"MRR at risk is {r['facts']['mrr_at_risk']}."]
    assert "39.9%" in r["summary"]
    assert [a["id"] for a in r["actions"]] == ["churn_minus_20"]


def test_claude_digits_fail_the_guard(client, monkeypatch):
    def reply(kind, facts, locale):
        return {
            "bullets": ["MRR rose by 41% to {mrr}."],
            "actions": ["churn_minus_10"],
        }

    _with_key(monkeypatch, reply)
    r = explain_mod.explain(_survival(client), None, "en", "auto")
    assert r["source"] == "template" and r["fallback_reason"] == "number_guard"


def test_claude_failure_falls_back(client, monkeypatch):
    def reply(kind, facts, locale):
        raise TimeoutError

    _with_key(monkeypatch, reply)
    r = explain_mod.explain(_survival(client), None, "id", "auto")
    assert r["source"] == "template" and r["fallback_reason"] == "llm_error"
    assert r["headline"] == "Churn cohort Mar 2026 melonjak di bulan ke-3."


def test_cache_hit_skips_the_claude_budget_and_an_empty_budget_answers_with_the_template(
    client, monkeypatch
):
    calls = []

    def reply(kind, facts, locale):
        calls.append(locale)
        return {
            "headline": "{cohort} leaks at month {month}",
            "summary": "It lost {lost_pct} of customers in month {month}.",
            "bullets": ["MRR is {mrr}."],
            "actions": ["churn_minus_20"],
            "_model": "claude-opus-5-5",
        }

    _with_key(monkeypatch, reply)
    survival = _survival(client)
    first = explain_mod.explain(survival, None, "en", "auto", lambda: True)
    again = explain_mod.explain(survival, None, "en", "auto", lambda: pytest.fail("asked"))
    assert first["source"] == again["source"] == "claude" and again["cached"] is True
    limited = explain_mod.explain(survival, None, "id", "auto", lambda: False)
    assert limited["source"] == "template" and limited["fallback_reason"] == "rate_limited"
    assert calls == ["en"]


def test_explain_route_never_answers_429_for_the_claude_budget(client, monkeypatch):
    from app.platform import ratelimit

    monkeypatch.setattr(ratelimit, "EXPLAIN", RateLimiter(capacity=1, per_seconds=3600))
    _with_key(monkeypatch, lambda kind, facts, locale: (_ for _ in ()).throw(TimeoutError()))
    first = client.post("/v1/explain", json=demo("umkm", locale="en"))
    second = client.post("/v1/explain", json=demo("umkm", locale="id"))
    assert first.status_code == second.status_code == 200
    assert first.json()["fallback_reason"] == "llm_error"
    assert second.json()["fallback_reason"] == "rate_limited"


def test_a_median_not_reached_is_not_sent_as_a_fact(client):
    survival = _survival(client)
    assert survival["kpis"]["median_lifetime_months"] is None
    assert "median_lifetime" not in explain_mod.build_facts(survival, None, "en")


def test_median_placeholder_is_a_month_number(client):
    survival = client.post("/v1/analysis/survival", json=demo("komunitas")).json()
    for locale in ("en", "id"):
        assert explain_mod.build_facts(survival, None, locale)["median_lifetime"] == "7"


@pytest.mark.parametrize(
    ("locale", "unsafe", "eligible"),
    [
        ("en", "Contact {cohort} before month {month}.", "yet to enter month 3"),
        ("id", "Hubungi {cohort} sebelum bulan {month}.", "belum memasuki bulan ke-3"),
    ],
)
def test_historical_cohort_is_not_an_outreach_target(client, monkeypatch, locale, unsafe, eligible):
    _with_key(monkeypatch, lambda *_: {"bullets": [unsafe], "actions": ["churn_minus_20"]})
    survival = _survival(client)
    assert survival["analysis_date"] == "2026-12-01"
    result = explain_mod.explain(survival, None, locale, "auto")
    assert result["source"] == "template"
    assert eligible in result["summary"]


def test_pooled_finding_keeps_observed_variation(client, monkeypatch):
    _with_key(
        monkeypatch,
        lambda *_: {
            "headline": "Every cohort collapsed",
            "bullets": ["Every cohort left because of {mrr}."],
            "actions": ["see_forecast"],
        },
    )
    survival = client.post("/v1/analysis/survival", json=demo("komunitas")).json()
    result = explain_mod.explain(survival, None, "en", "auto")
    assert result["source"] == "template"
    assert "13 visible cohorts" in result["summary"]
    assert "22.58% to 39.06%" in result["summary"]
    assert "cause is unknown" in result["summary"]


def test_stable_template_without_a_rate_has_no_empty_value():
    from app.platform.explain import template

    for locale in ("en", "id"):
        summary = template("stable", {"avg_churn": "–"}, locale, None)["summary"]
        assert "–" not in summary
