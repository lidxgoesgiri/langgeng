"""Plain-language explanation of an analysis.

The engine decides every number; the language model only writes words. It receives named facts,
must refer to each number as a {placeholder}, and any digit it types itself fails the number
guard, in which case the deterministic template is used instead. Suggested actions come from a
fixed catalog of simulator presets, so the model picks ids, never parameters.
Without an API key (or with the flag off) the template path answers every request.
"""

import hashlib
import json
import logging
import re
import threading
from collections import OrderedDict
from collections.abc import Callable

from app.platform.config import get_settings

log = logging.getLogger("langgeng.explain")

ACTIONS: dict[str, dict] = {
    "churn_minus_10": {
        "preset": {"churn_change_pct": -10, "price_change_pct": 0, "duration_months": 6},
        "label": {"id": "Coba intervensi −10% churn", "en": "Try a −10% churn intervention"},
    },
    "churn_minus_20": {
        "preset": {"churn_change_pct": -20, "price_change_pct": 0, "duration_months": 6},
        "label": {"id": "Coba intervensi −20% churn", "en": "Try a −20% churn intervention"},
    },
    "churn_minus_30": {
        "preset": {"churn_change_pct": -30, "price_change_pct": 0, "duration_months": 3},
        "label": {"id": "Coba intervensi kilat −30% (3 bulan)", "en": "Try a 3-month −30% push"},
    },
    "price_plus_5": {
        "preset": {"churn_change_pct": 0, "price_change_pct": 5, "duration_months": 6},
        "label": {"id": "Uji kenaikan harga 5%", "en": "Test a 5% price increase"},
    },
    "see_forecast": {
        "preset": None,
        "label": {"id": "Lihat forecast 6 bulan", "en": "See the 6-month forecast"},
    },
}

MONTHS = {
    "id": ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
    "en": ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
}

TEMPLATES = {
    "id": {
        "cohort_spike": {
            "headline": "Churn cohort {cohort} melonjak di bulan ke-{month}.",
            "summary": "Cohort {cohort} kehilangan {lost_customers} dari {at_risk} pelanggan ({lost_pct}) di bulan ke-{month}. Pada umur yang sama, churn cohort lain mencapai {comparison_pct}.",
            "actions": ["churn_minus_20", "see_forecast"],
        },
        "age_spike": {
            "headline": "Churn gabungan melonjak di bulan ke-{month}.",
            "summary": "Pada bulan ke-{month}, {lost_customers} dari {at_risk} pelanggan berhenti ({lost_pct}) secara gabungan. Churn gabungan di bulan sekitarnya sebesar {comparison_pct}.",
            "actions": ["churn_minus_30", "see_forecast"],
        },
        "stable": {
            "headline": "Uji tidak mendeteksi lonjakan signifikan.",
            "summary": "Rata-rata churn bulanan pada umur yang memenuhi syarat sebesar {avg_churn}. Data terbatas bisa menyamarkan perbedaan.",
            "actions": ["churn_minus_10", "price_plus_5"],
        },
        "bullets": [
            "Pelanggan aktif sekarang {active_customers}; churn bulan lalu {monthly_churn}.",
            "MRR berisiko bulan depan {mrr_at_risk} dari total {mrr}.",
            "Perkiraan {forecast_month}: sekitar {forecast_active} pelanggan aktif (interval prediksi 80%: {forecast_low}–{forecast_high}).",
        ],
    },
    "en": {
        "cohort_spike": {
            "headline": "Churn rose in month {month} for the {cohort} cohort.",
            "summary": "The {cohort} cohort lost {lost_customers} of {at_risk} customers ({lost_pct}) in month {month}. Other cohorts lost {comparison_pct} at the same age.",
            "actions": ["churn_minus_20", "see_forecast"],
        },
        "age_spike": {
            "headline": "Pooled churn rises in month {month}.",
            "summary": "In month {month}, {lost_customers} of {at_risk} customers left ({lost_pct} pooled). The pooled rate in nearby months was {comparison_pct}.",
            "actions": ["churn_minus_30", "see_forecast"],
        },
        "stable": {
            "headline": "The test detected no significant spike.",
            "summary": "Monthly churn averaged {avg_churn} at eligible ages. Limited data can hide differences.",
            "actions": ["churn_minus_10", "price_plus_5"],
        },
        "bullets": [
            "Active customers now: {active_customers}; churn last month: {monthly_churn}.",
            "MRR at risk next month: {mrr_at_risk} of {mrr}.",
            "Forecast for {forecast_month}: about {forecast_active} active customers (80% prediction interval {forecast_low}–{forecast_high}).",
        ],
    },
}

_PLACEHOLDER = re.compile(r"\{([a-z_]+)\}")
_DIGIT = re.compile(r"\d")
_LIMITS = {"headline": 140, "summary": 700, "bullet": 260}


def _num(value: float, locale: str, decimals: int = 0) -> str:
    text = f"{value:,.{decimals}f}"
    if locale == "id":
        text = text.replace(",", "_").replace(".", ",").replace("_", ".")
    return text


def _pct(share: float | None, locale: str) -> str:
    if share is None:
        return "–"
    return _num(share * 100, locale, 1) + "%"


# Symbol before the amount, per currency and locale; a plain-number CSV gets none.
_SYMBOL = {"IDR": {"id": "Rp", "en": "IDR\u00a0"}, "USD": "$", "EUR": "€", "GBP": "£"}


def _money(value: float, locale: str, currency: str | None = "IDR", exact: bool = False) -> str:
    symbol = _SYMBOL.get(currency or "", "")
    symbol = symbol[locale] if isinstance(symbol, dict) else symbol
    if exact:
        body, unit = _num(value, locale, 2 if value % 1 else 0), ""
    elif abs(value) >= 1_000_000:
        body, unit = _num(value / 1_000_000, locale, 1), (" jt" if locale == "id" else "M")
    elif abs(value) >= 1_000:
        body, unit = _num(value / 1_000, locale, 0), (" rb" if locale == "id" else "K")
    else:
        body, unit = _num(value, locale, 0), ""
    return f"{'−' if value < 0 else ''}{symbol}{body.lstrip('-')}{unit}"


def month_label(key: str | None, locale: str) -> str:
    if not key:
        return "–"
    year, month = key.split("-")
    return f"{MONTHS[locale][int(month) - 1]} {year}"


def build_facts(survival: dict, forecast: dict | None, locale: str) -> dict[str, str]:
    f, k = survival["finding"], survival["kpis"]
    currency = survival["dataset"].get("currency")
    facts = {
        "active_customers": _num(k["active_customers"], locale),
        "monthly_churn": _pct(k["monthly_churn_rate"], locale),
        "mrr": _money(k["mrr"], locale, currency),
        "mrr_at_risk": _money(k["mrr_at_risk"], locale, currency),
        "median_lifetime": (
            str(k["median_lifetime_months"])
            if k["median_lifetime_months"] is not None
            else ""  # not reached: no fact, so the model cannot build a claim on a non-number
        ),
    }
    if f["type"] in ("cohort_spike", "age_spike"):
        facts.update(
            {
                "cohort": month_label(f["cohort"], locale) if f["cohort"] else "",
                "month": str(f["month"]),
                "lost_pct": _pct(f["hazard"], locale),
                "lost_customers": _num(f["lost_customers"], locale),
                "at_risk": _num(f["at_risk"], locale),
                "comparison_pct": _pct(f["comparison_hazard"], locale),
                "ratio": (_num(f["ratio"], locale, 1) + "×") if f["ratio"] else "–",
            }
        )
    else:
        facts["avg_churn"] = _pct(f["hazard"], locale)
    if forecast and forecast.get("forecast"):
        last = forecast["forecast"][-1]
        facts.update(
            {
                "forecast_month": month_label(last["month"], locale),
                "forecast_active": _num(last["active"]["expected"], locale),
                "forecast_low": _num(last["active"]["p10"], locale),
                "forecast_high": _num(last["active"]["p90"], locale),
            }
        )
    if spread := f.get("cohort_range"):
        facts.update(
            cohort_count=str(spread["count"]),
            cohort_low=_num(spread["low"] * 100, locale, 2) + "%",
            cohort_high=_num(spread["high"] * 100, locale, 2) + "%",
        )
    return {key: value for key, value in facts.items() if value != ""}


def fill(text: str, facts: dict[str, str]) -> str:
    return _PLACEHOLDER.sub(lambda m: facts[m.group(1)], text)


def check_text(text: str, facts: dict[str, str], limit: int) -> bool:
    """Number guard: only known placeholders, no digit typed by the model, bounded length."""
    if not text.strip() or len(text) > limit:
        return False
    if any(name not in facts for name in _PLACEHOLDER.findall(text)):
        return False
    rest = _PLACEHOLDER.sub("", text)
    # A brace left over is a malformed placeholder ({Cohort}, {month) that would print raw.
    return not _DIGIT.search(rest) and "{" not in rest and "}" not in rest


def _actions(ids: list[str], locale: str) -> list[dict]:
    out = []
    for action_id in ids:
        if action_id in ACTIONS and all(a["id"] != action_id for a in out):
            spec = ACTIONS[action_id]
            out.append({"id": action_id, "label": spec["label"][locale], "preset": spec["preset"]})
    return out[:2]


def _usable_bullets(bullets: list[str], facts: dict[str, str]) -> list[str]:
    return [b for b in bullets if all(n in facts for n in _PLACEHOLDER.findall(b))]


def template(kind: str, facts: dict[str, str], locale: str, reason: str | None) -> dict:
    t = TEMPLATES[locale]
    summary = t[kind]["summary"]
    if "cohort_count" in facts:
        summary += (
            " Churn pada {cohort_count} cohort yang terlihat berkisar {cohort_low}–{cohort_high}."
            if locale == "id"
            else " Across {cohort_count} visible cohorts, churn ranged from {cohort_low} to {cohort_high}."
        )
    if kind != "stable":
        summary += (
            " Penyebabnya belum diketahui. Uji penawaran hanya pada pelanggan yang belum memasuki bulan ke-{month}."
            if locale == "id"
            else " The cause is unknown. Test offers only with customers yet to enter month {month}."
        )
    return {
        "source": "template",
        "model": None,
        "fallback_reason": reason,
        "headline": fill(t[kind]["headline"], facts),
        "summary": fill(summary, facts),
        "bullets": [fill(b, facts) for b in _usable_bullets(t["bullets"], facts)],
        "actions": _actions(t[kind]["actions"], locale),
    }


SYSTEM_PROMPT = """You write the explanation panel of Langgeng, a retention lab for small subscription businesses (small shops, learning communities, small SaaS). The reader is a busy owner without an analyst.

A statistical engine has already computed every number. You never write a digit yourself. Refer to a number only through its placeholder, written exactly as {name} from the facts you receive; the server fills them in. Text containing any digit outside a placeholder is discarded.

Each fact comes with what it measures. Use every number only in that meaning and never merge two facts into a claim they do not make: a denominator is not an extra group of customers, and a business-wide figure does not belong to one cohort.

The application supplies the finding and future action. Write two or three short factual bullets about business-wide revenue, active customers or the forecast. Use a provided metric in each. Never discuss cohorts, infer a cause or suggest outreach. Select one or two allowed action ids for future simulations only. No markdown."""


SCHEMA = {
    "type": "object",
    "properties": {
        "bullets": {"type": "array", "items": {"type": "string"}},
        "actions": {"type": "array", "items": {"type": "string", "enum": list(ACTIONS)}},
    },
    "required": ["bullets", "actions"],
    "additionalProperties": False,
}

_cache: OrderedDict[str, dict] = OrderedDict()
_cache_lock = threading.Lock()
_CACHE_MAX = 256


# What each fact measures, sent next to its value so the model cannot misread a number.
# Written without digits on purpose: a digit the model copies from here would fail the guard.
MEANINGS: dict[str, str] = {
    "cohort_count": "number of visible cohort cells at the flagged age",
    "cohort_low": "smallest visible cohort loss rate at the flagged age",
    "cohort_high": "largest visible cohort loss rate at the flagged age",
    "active_customers": "customers active on the analysis date",
    "monthly_churn": "share of the customers active at the start of the last complete calendar month who left before it ended",
    "mrr": "monthly recurring revenue of all active customers",
    "mrr_at_risk": "revenue expected to be lost next month across all active customers (each customer's monthly value times their churn hazard); business-wide, not tied to any one cohort",
    "median_lifetime": "month number only (write month {median_lifetime}) by which half of all customers have left (pooled Kaplan–Meier)",
    "cohort": "join month of the cohort the finding is about",
    "lost_customers": "of the {at_risk}, the customers who left during that month",
    "lost_pct": "{lost_customers} divided by {at_risk}",
    "ratio": "{lost_pct} divided by {comparison_pct}",
    "avg_churn": "average share of customers lost per month of life, across all cohorts",
    "forecast_month": "last month of the six-month forecast",
    "forecast_active": "expected number of active customers in {forecast_month}",
    "forecast_low": "lower end of the eighty percent prediction interval for {forecast_month}",
    "forecast_high": "upper end of the eighty percent prediction interval for {forecast_month}",
}
MEANINGS_BY_KIND: dict[str, dict[str, str]] = {
    "cohort_spike": {
        "month": "month of customer life, counted from the join date, in which the {cohort} cohort's loss stands out against other cohorts",
        "at_risk": "customers of the {cohort} cohort still active at the start of month {month} of their life; the denominator of {lost_pct}, not an extra group at risk",
        "comparison_pct": "the same monthly loss rate for all other cohorts at the same month of life",
    },
    "age_spike": {
        "month": "month of customer life, counted from the join date, with an elevated pooled loss rate",
        "at_risk": "customers of all cohorts still active at the start of month {month} of their life; the denominator of {lost_pct}, not an extra group at risk",
        "comparison_pct": "the loss rate in the two months of life on each side of month {month}, all cohorts",
    },
}


def meaning(kind: str, key: str) -> str:
    return MEANINGS_BY_KIND.get(kind, {}).get(key) or MEANINGS[key]


def _prompt(kind: str, facts: dict[str, str], locale: str) -> str:
    language = "Indonesian (Bahasa Indonesia)" if locale == "id" else "English"
    lines = "\n".join(f"{{{k}}} = {v} — {meaning(kind, k)}" for k, v in sorted(facts.items()))
    return (
        f"Language: {language}\n"
        f"Finding type: {kind} (cohort_spike = one cohort leaks at one age; age_spike = elevated pooled churn at one age, individual cohorts may differ; stable = no detected spike)\n"
        f"Facts (placeholder = value the reader will see — what it measures):\n{lines}\n"
        f"Allowed action ids: {', '.join(ACTIONS)}"
    )


def _ask_claude(kind: str, facts: dict[str, str], locale: str) -> dict:
    import anthropic  # imported lazily so the template path never needs the SDK loaded

    s = get_settings()
    client = anthropic.Anthropic(api_key=s.anthropic_api_key, timeout=25.0, max_retries=1)
    response = client.beta.messages.create(
        model=s.claude_model,
        max_tokens=4000,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        system=SYSTEM_PROMPT,
        output_config={
            "effort": "low",
            "format": {"type": "json_schema", "schema": SCHEMA},
        },
        messages=[{"role": "user", "content": _prompt(kind, facts, locale)}],
    )
    if response.stop_reason == "refusal":
        raise ValueError("refusal")
    text = next(b.text for b in response.content if b.type == "text")
    data = json.loads(text)
    data["_model"] = response.model
    return data


def explain(
    survival: dict,
    forecast: dict | None,
    locale: str,
    mode: str,
    llm_allowed: Callable[[], bool] = lambda: True,
) -> dict:
    """`llm_allowed` is asked only on a cache miss, so a cached answer never spends the caller's
    Claude budget; when it says no, the template answers instead of an error."""
    kind = survival["finding"]["type"]
    facts = build_facts(survival, forecast, locale)
    s = get_settings()
    if mode == "template":
        result = template(kind, facts, locale, "template_requested")
    elif not s.anthropic_api_key:
        result = template(kind, facts, locale, "no_api_key")
    elif not s.explain_llm:
        result = template(kind, facts, locale, "disabled")
    else:
        key = hashlib.sha256(
            json.dumps([kind, facts, locale, s.claude_model], sort_keys=True).encode()
        ).hexdigest()
        with _cache_lock:
            hit = _cache.get(key)
        if hit is not None:
            return {**hit, "facts": facts, "finding_type": kind, "cached": True}
        if not llm_allowed():
            result = template(kind, facts, locale, "rate_limited")
            return {**result, "facts": facts, "finding_type": kind, "cached": False}
        result = _llm_or_template(kind, facts, locale)
        if result["source"] == "claude":
            with _cache_lock:
                _cache[key] = result
                if len(_cache) > _CACHE_MAX:
                    _cache.popitem(last=False)
    return {**result, "facts": facts, "finding_type": kind, "cached": False}


def _llm_or_template(kind: str, facts: dict[str, str], locale: str) -> dict:
    try:
        data = _ask_claude(kind, facts, locale)
    except Exception as exc:  # any provider failure falls back; the panel must never be empty
        log.warning("explain: Claude call failed (%s); using template", type(exc).__name__)
        return template(kind, facts, locale, "llm_error")
    bullets = [b for b in data.get("bullets", []) if isinstance(b, str)][:3]
    # Statistical claims and timing stay deterministic. Claude adds business context only.
    context = {
        k: v
        for k, v in facts.items()
        if k.startswith("forecast_")
        or k in {"active_customers", "monthly_churn", "mrr", "mrr_at_risk"}
    }
    ok = bullets and all(
        check_text(b, context, _LIMITS["bullet"])
        and _PLACEHOLDER.search(b)
        and not re.search(
            r"(?i)\b(cohorts?|angkatan|kelompok|because|cause[ds]?|due to|karena|penyebab|"
            r"disebabkan|contact|reach out|send|offer|before|hubungi|kirim|tawarkan|sebelum)\b",
            b,
        )
        for b in bullets
    )
    actions = _actions([a for a in data.get("actions", []) if isinstance(a, str)], locale)
    if not ok or not actions:
        log.warning("explain: Claude output failed the number guard; using template")
        return template(kind, facts, locale, "number_guard")
    return {
        **template(kind, facts, locale, None),
        "source": "claude",
        "model": data.get("_model"),
        "fallback_reason": None,
        "bullets": [fill(b, facts) for b in bullets],
        "actions": actions,
    }
