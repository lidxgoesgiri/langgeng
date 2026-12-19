from collections import Counter
from datetime import date

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field

from app.forecast.engine import MIN_PERIODS, history_periods, is_active
from app.ingest.service import infer_analysis_date, parse_text
from app.normalize.dates import month_key
from app.platform import ratelimit
from app.platform.config import MAX_UPLOAD_BYTES
from app.survival.engine import SMALL_COHORT

router = APIRouter(prefix="/v1/ingest", tags=["ingest"])


class ValidateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    csv: str = Field(min_length=1, max_length=MAX_UPLOAD_BYTES)
    analysis_date: date | None = None


@router.post("/validate")
def validate(body: ValidateRequest, request: Request) -> dict:
    """Data-quality report: per-row problems with line numbers, warnings, and what can be analysed."""
    ratelimit.enforce(ratelimit.ANALYSIS, request)
    parsed = parse_text(body.csv)
    request.state.rows = parsed.rows_total
    customers = parsed.customers
    summary = None
    if customers:
        analysis_date = body.analysis_date or infer_analysis_date(customers)
        kept = [c for c in customers if c.join <= analysis_date]
        cohorts = Counter(month_key(c.join) for c in kept)
        periods = history_periods(kept, analysis_date) if kept else 0
        summary = {
            "analysis_date": analysis_date.isoformat(),
            "analysis_date_inferred": body.analysis_date is None,
            "first_join": min(c.join for c in customers).isoformat(),
            "last_join": max(c.join for c in customers).isoformat(),
            "customers": len(kept),
            "joined_after_analysis": len(customers) - len(kept),
            "active": sum(1 for c in kept if is_active(c, analysis_date)),
            "churned": sum(1 for c in kept if c.churn is not None and c.churn <= analysis_date),
            "cohorts": len(cohorts),
            "small_cohorts": sorted(k for k, v in cohorts.items() if v < SMALL_COHORT),
            "segments": sorted(Counter(c.segment for c in kept).items()),
            "plans": sorted(Counter(c.plan for c in kept).items()),
            "history_months": periods,
            "forecast_ready": periods >= MIN_PERIODS,
        }
    return {
        "ok": bool(customers),
        "rows_total": parsed.rows_total,
        "rows_valid": len(customers),
        "rows_invalid": parsed.rows_invalid,
        "delimiter": parsed.delimiter,
        "columns": {
            "found": parsed.columns_found,
            "mapped": parsed.columns_mapped,
            "ignored": parsed.ignored_columns,
        },
        "issues": [i.as_dict() for i in parsed.issues],
        "issues_truncated": parsed.issues_truncated,
        "summary": summary,
    }
