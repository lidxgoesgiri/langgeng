import re
from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field

from app.audit.backtest import backtest
from app.demo import catalog
from app.export.report import build_report, verify_report
from app.forecast.calibration import calibrate_demo
from app.forecast.engine import forecast
from app.ingest.service import Dataset, resolve
from app.platform import ratelimit
from app.platform.api import AnalysisRequest, ScenarioParams
from app.platform.apperr import AppError
from app.platform.cache import cached
from app.platform.explain import explain
from app.platform.signing import signed
from app.simulate.handler import run_scenario
from app.survival.service import survival_payload

router = APIRouter(prefix="/v1", tags=["report"])


class ExplainRequest(AnalysisRequest):
    locale: Literal["id", "en"] = "id"
    mode: Literal["auto", "template"] = "auto"


class ReportRequest(AnalysisRequest):
    locale: Literal["id", "en"] = "id"
    scenario: ScenarioParams | None = None


class VerifyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    markdown: str = Field(min_length=1, max_length=2_000_000)


def _survival(ds: Dataset) -> dict:
    return cached(ds.cacheable, ("survival", ds.fingerprint), lambda: signed(survival_payload(ds)))


def _forecast(ds: Dataset) -> tuple[dict | None, str | None]:
    def compute() -> dict:
        result = forecast(ds.customers, ds.analysis_date, 6, ds.fingerprint)
        calibrate_demo(result, ds)
        return signed(
            {"analysis_date": ds.analysis_date.isoformat(), "dataset": ds.describe(), **result}
        )

    try:
        return cached(ds.cacheable, ("forecast", ds.fingerprint, 6, None), compute), None
    except AppError as err:
        return None, err.message


def _backtest(ds: Dataset) -> tuple[dict | None, str | None]:
    def compute() -> dict:
        result = backtest(ds.customers, ds.analysis_date, ds.fingerprint)
        return signed(
            {"analysis_date": ds.analysis_date.isoformat(), "dataset": ds.describe(), **result}
        )

    try:
        return cached(ds.cacheable, ("backtest", ds.fingerprint), compute), None
    except AppError as err:
        return None, err.message


@router.post("/explain")
def explain_route(body: ExplainRequest, request: Request) -> dict:
    """Explanation of the analysis. Numbers come from the engine; Claude (when configured)
    only writes the words around them, and fails over to a deterministic template."""
    ratelimit.enforce(ratelimit.ANALYSIS, request)
    ds = resolve(body)
    request.state.rows = ds.rows_total
    survival = _survival(ds)
    fc, _ = _forecast(ds)
    ip = ratelimit.client_ip(request)
    result = explain(survival, fc, body.locale, body.mode, lambda: ratelimit.EXPLAIN.check(ip) == 0)
    return signed({"analysis_date": ds.analysis_date.isoformat(), "locale": body.locale, **result})


def _meta(ds: Dataset, locale: str) -> dict:
    if ds.cacheable:
        dataset_id = ds.source.split(":")[1]
        m = catalog.META[dataset_id]
        return {"name": f"{m['name'][locale]} ({m['kind'][locale]})", "slug": dataset_id}
    return {"name": "CSV", "slug": "upload"}


@router.post("/report")
def report_route(body: ReportRequest, request: Request) -> dict:
    """Signed Markdown report: finding, KPIs, cohorts, forecast, scenario, backtest, method."""
    ratelimit.enforce(ratelimit.ANALYSIS, request)
    ds = resolve(body)
    request.state.rows = ds.rows_total
    survival = _survival(ds)
    fc, fc_error = _forecast(ds)
    bt, bt_error = _backtest(ds)
    scenario = run_scenario(ds, body.scenario) if body.scenario and fc else None
    explanation = explain(survival, fc, body.locale, "template")
    meta = _meta(ds, body.locale)
    markdown = build_report(
        meta, survival, explanation, fc, fc_error, bt, bt_error, scenario, body.locale
    )
    signature = re.search(r"Signature: (\S+)\s*$", markdown)
    return {
        "markdown": markdown,
        "scenario_included": scenario is not None,
        "filename": f"langgeng-{meta['slug']}-{ds.analysis_date.isoformat()}-{body.locale}.md",
        "signature": signature.group(1) if signature else None,
        "analysis_date": ds.analysis_date.isoformat(),
    }


@router.post("/report/verify")
def verify_route(body: VerifyRequest, request: Request) -> dict:
    """True when the report text is exactly what this server signed."""
    ratelimit.enforce(ratelimit.ANALYSIS, request)
    return {"valid": verify_report(body.markdown)}
