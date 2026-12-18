from app.forecast.engine import baseline_table
from app.ingest.service import Dataset, warning
from app.survival.engine import SMALL_COHORT, cohort_curves, median_lifetime, pooled_curve
from app.survival.findings import ANOMALY_RULE, anomalies, headline_finding
from app.survival.kpis import kpis
from app.survival.logrank import compare

METHOD = (
    "Kaplan-Meier per monthly join cohort; customers still active are right-censored after their "
    "last fully observed month, and churn inside a month still running at the analysis date is "
    "held back the same way. 95% bands: Greenwood variance on the log-log scale. Hazard(t) = "
    "churned(t) / at_risk(t). Median lifetime = first month with survival <= 0.5."
)


def survival_payload(ds: Dataset) -> dict:
    cohorts = cohort_curves(ds.customers, ds.analysis_date)
    pooled = pooled_curve(ds.customers, ds.analysis_date)
    finding = headline_finding(cohorts, pooled)
    table = baseline_table(cohorts, pooled, finding)
    median = median_lifetime(pooled)
    warnings = list(ds.warnings)
    for c in cohorts:
        if c.small:
            warnings.append(
                warning(
                    "SMALL_COHORT",
                    f"Cohort {c.cohort} has fewer than {SMALL_COHORT} customers; treat its curve as indicative.",
                    cohort=c.cohort,
                    customers=c.customers,
                )
            )
    return {
        "analysis_date": ds.analysis_date.isoformat(),
        "dataset": ds.describe(),
        "method": METHOD,
        "cohorts": [c.as_dict() for c in cohorts],
        "pooled": {
            "customers": len(ds.customers),
            "median_lifetime_months": median,
            "curve": [p.as_dict() for p in pooled],
        },
        "anomalies": anomalies(cohorts),
        "anomaly_rule": ANOMALY_RULE,
        "finding": finding,
        "kpis": kpis(ds.customers, ds.analysis_date, table, median),
        "log_rank": {by: compare(ds.customers, ds.analysis_date, by) for by in ("plan", "segment")},
        "warnings": warnings,
    }
