"""Request models shared by every analysis endpoint, plus /v1/health."""

from datetime import date
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.platform.config import API_VERSION, ENGINE_VERSION, MAX_UPLOAD_BYTES, get_settings


class Source(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["demo", "csv"]
    dataset_id: str | None = Field(default=None, max_length=32, pattern=r"^[a-z0-9_-]+$")
    csv: str | None = Field(default=None, max_length=MAX_UPLOAD_BYTES)

    @model_validator(mode="after")
    def _one_source(self) -> "Source":
        if self.kind == "demo" and not self.dataset_id:
            raise ValueError("dataset_id is required when kind is 'demo'")
        if self.kind == "csv" and not self.csv:
            raise ValueError("csv is required when kind is 'csv'")
        return self


class AnalysisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: Source
    analysis_date: date | None = None
    segments: list[str] | None = Field(default=None, max_length=20)


class ScenarioParams(BaseModel):
    model_config = ConfigDict(extra="forbid")
    churn_change_pct: float = Field(default=-20.0, ge=-90, le=200)
    budget: float | None = Field(default=None, ge=0, le=9_007_199_254_740_991)
    max_duration_months: int | None = Field(default=None, ge=1, le=12)
    margin_pct: float = Field(default=100, ge=0, le=100)
    price_change_pct: float = Field(default=0.0, ge=-50, le=100)
    cost_per_customer: float = Field(default=0.0, ge=0, le=10_000_000)
    duration_months: int = Field(default=6, ge=1, le=24)
    horizon_months: int = Field(default=12, ge=3, le=24)
    # Month of customer life the intervention targets (the cliff); None reaches everyone.
    target_age: int | None = Field(default=None, ge=1, le=36)

    @model_validator(mode="after")
    def _duration_fits(self) -> "ScenarioParams":
        if self.max_duration_months and self.max_duration_months > self.horizon_months:
            raise ValueError("Duration search cannot exceed the forecast horizon")
        if self.duration_months > self.horizon_months:
            raise ValueError("duration_months cannot be longer than horizon_months")
        return self


class Health(BaseModel):
    status: Literal["ok"]
    version: str
    engine: str
    explain_provider: Literal["claude", "template"]
    model: str | None


router = APIRouter(prefix="/v1", tags=["platform"])


@router.get("/health", response_model=Health)
def health() -> Health:
    s = get_settings()
    llm = bool(s.anthropic_api_key and s.explain_llm)
    return Health(
        status="ok",
        version=API_VERSION,
        engine=ENGINE_VERSION,
        explain_provider="claude" if llm else "template",
        model=s.claude_model if llm else None,
    )
