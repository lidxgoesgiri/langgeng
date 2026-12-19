"""Resolve a request's source (demo dataset or pasted CSV) into validated customers."""

import hashlib
from collections import Counter
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from functools import cache

from app.demo import catalog
from app.ingest.csv_guard import Customer, ParseResult, parse_csv
from app.platform.api import AnalysisRequest, Source
from app.platform.apperr import (
    CSV_MISSING_COLUMNS,
    CSV_NO_VALID_ROWS,
    CSV_TOO_LARGE,
    CSV_TOO_MANY_ROWS,
    CSV_TOO_MANY_SEGMENTS,
    INVALID_PARAMETER,
    NOT_FOUND,
    AppError,
)
from app.platform.config import FORECAST_SEED_VERSION, MAX_ROWS, MAX_SEGMENTS, MAX_UPLOAD_BYTES
from app.survival.engine import SMALL_COHORT


@dataclass(frozen=True)
class Dataset:
    source: str
    customers: list[Customer]
    analysis_date: date
    fingerprint: str
    rows_total: int
    rows_valid: int
    rows_invalid: int
    segments: dict[str, int]
    segment_filter: list[str]
    currency: str | None = None
    warnings: list[dict] = field(default_factory=list)

    @property
    def cacheable(self) -> bool:
        return self.source.startswith("demo:")

    def describe(self) -> dict:
        return {
            "source": self.source,
            "analysis_date": self.analysis_date.isoformat(),
            "rows_total": self.rows_total,
            "rows_valid": self.rows_valid,
            "rows_invalid": self.rows_invalid,
            "customers": len(self.customers),
            "segments": [{"name": k, "customers": v} for k, v in sorted(self.segments.items())],
            "segment_filter": self.segment_filter,
            "synthetic": self.cacheable,
            "currency": self.currency,
        }


def warning(code: str, message: str, **params) -> dict:
    return {"code": code, "message": message, "params": params}


def parse_text(text: str) -> ParseResult:
    if len(text.encode("utf-8")) > MAX_UPLOAD_BYTES:
        raise AppError(
            CSV_TOO_LARGE,
            f"The CSV is larger than {MAX_UPLOAD_BYTES // (1024 * 1024)} MB.",
            status=413,
            details=[{"max_bytes": MAX_UPLOAD_BYTES}],
        )
    result = parse_csv(text, MAX_ROWS)
    if result.too_many_rows:
        raise AppError(
            CSV_TOO_MANY_ROWS,
            f"The CSV has more than {MAX_ROWS:,} rows.",
            status=413,
            details=[{"max_rows": MAX_ROWS}],
        )
    if result.missing_required:
        raise AppError(
            CSV_MISSING_COLUMNS,
            "Required columns are missing: " + ", ".join(result.missing_required) + ".",
            details=[{"missing": result.missing_required, "found": result.columns_found}],
        )
    segments = {c.segment for c in result.customers}
    if len(segments) > MAX_SEGMENTS:
        raise AppError(
            CSV_TOO_MANY_SEGMENTS,
            f"The CSV has {len(segments)} segments; the limit is {MAX_SEGMENTS}.",
            details=[{"segments": len(segments), "max_segments": MAX_SEGMENTS}],
        )
    return result


@cache
def _demo(dataset_id: str) -> ParseResult:
    return parse_text(catalog.load_csv(dataset_id))


def infer_analysis_date(customers: list[Customer], today: date | None = None) -> date:
    """Latest date in the file, never later than today: one mistyped future date must not move
    the whole analysis. Rows after it are then reported as joining or churning after it.
    "Today" allows one day ahead so a file exported east of UTC is not cut short."""
    cap = today or datetime.now(UTC).date() + timedelta(days=1)
    dates = [d for c in customers for d in (c.join, c.churn, c.last_active) if d and d <= cap]
    return max(dates) if dates else min(c.join for c in customers)


def _load(source: Source) -> tuple[str, ParseResult, date | None]:
    if source.kind == "demo":
        if source.dataset_id not in catalog.SPECS:
            raise AppError(NOT_FOUND, f"Unknown demo dataset '{source.dataset_id}'.", status=404)
        key = f"demo:{source.dataset_id}:v{catalog.GENERATOR_VERSION}"
        return key, _demo(source.dataset_id), catalog.ANALYSIS_DATE
    assert source.csv is not None
    digest = hashlib.sha256(source.csv.encode("utf-8")).hexdigest()
    return f"upload:{digest}", parse_text(source.csv), None


def resolve(req: AnalysisRequest) -> Dataset:
    key, parsed, default_date = _load(req.source)
    if not parsed.customers:
        raise AppError(
            CSV_NO_VALID_ROWS,
            "No row in the CSV could be used.",
            details=[i.as_dict() for i in parsed.issues[:20]],
        )
    warnings: list[dict] = []
    if parsed.rows_invalid:
        warnings.append(
            warning(
                "INVALID_ROWS_SKIPPED",
                f"{parsed.rows_invalid} rows had problems and were left out; the rest were analysed.",
                count=parsed.rows_invalid,
            )
        )
    if parsed.ignored_columns:
        warnings.append(
            warning(
                "IGNORED_COLUMNS",
                "Unknown columns were ignored: " + ", ".join(parsed.ignored_columns[:10]) + ".",
                columns=parsed.ignored_columns[:10],
            )
        )
    if len(parsed.currency_counts) > 1:
        mix = [f"{code} {n}" for code, n in parsed.currency_counts.items()]
        warnings.append(
            warning(
                "MIXED_CURRENCY",
                f"Monthly values mix currencies ({', '.join(mix)}). Amounts are added without"
                f" conversion and labelled {parsed.currency}; split the file by currency.",
                currencies=mix,
                currency=parsed.currency,
            )
        )
    analysis_date = req.analysis_date or default_date
    if analysis_date is None:
        analysis_date = infer_analysis_date(parsed.customers)
        warnings.append(
            warning(
                "ANALYSIS_DATE_INFERRED",
                f"Analysis date set to {analysis_date.isoformat()}, the latest date in the file.",
                date=analysis_date.isoformat(),
            )
        )
    customers = [c for c in parsed.customers if c.join <= analysis_date]
    if len(customers) < len(parsed.customers):
        warnings.append(
            warning(
                "JOIN_AFTER_ANALYSIS",
                f"{len(parsed.customers) - len(customers)} customers joined after the analysis date and were left out.",
                count=len(parsed.customers) - len(customers),
            )
        )
    later = sum(1 for c in customers if c.churn is not None and c.churn > analysis_date)
    if later:
        warnings.append(
            warning(
                "CHURN_AFTER_ANALYSIS",
                f"{later} churn dates fall after the analysis date; those customers count as active.",
                count=later,
            )
        )
    segments = dict(Counter(c.segment for c in customers))
    wanted = sorted(set(req.segments or []))
    if wanted:
        unknown = [s for s in wanted if s not in segments]
        if unknown:
            raise AppError(
                INVALID_PARAMETER,
                "Unknown segment filter: " + ", ".join(unknown) + ".",
                details=[{"unknown": unknown, "available": sorted(segments)}],
            )
        customers = [c for c in customers if c.segment in wanted]
        size = len(customers)
        if size < SMALL_COHORT:
            warnings.append(
                warning(
                    "SMALL_SEGMENT",
                    f"The selected segments hold only {size} customers; treat results as indicative.",
                    customers=size,
                )
            )
    if not customers:
        raise AppError(CSV_NO_VALID_ROWS, "No customer joined on or before the analysis date.")
    fingerprint = hashlib.sha256(
        "|".join([key, analysis_date.isoformat(), ",".join(wanted), FORECAST_SEED_VERSION]).encode()
    ).hexdigest()
    return Dataset(
        source=key.rsplit(":", 1)[0] if key.startswith("demo:") else "upload",
        customers=customers,
        analysis_date=analysis_date,
        fingerprint=fingerprint,
        rows_total=parsed.rows_total,
        rows_valid=len(parsed.customers),
        rows_invalid=parsed.rows_invalid,
        segments=segments,
        segment_filter=wanted,
        # Demo data is written in plain digits but is Rupiah by construction.
        currency=parsed.currency or ("IDR" if key.startswith("demo:") else None),
        warnings=warnings,
    )
