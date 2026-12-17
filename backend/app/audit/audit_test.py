from datetime import date

import pytest

from app.audit.backtest import backtest, truncate
from app.demo.catalog import ANALYSIS_DATE, load_csv
from app.ingest.csv_guard import Customer, parse_csv
from app.platform.apperr import AppError


def test_truncate_hides_the_future():
    c = Customer("x", date(2026, 1, 1), date(2026, 6, 1), 1.0, "A", "P")
    later = Customer("y", date(2026, 5, 1), None, 1.0, "A", "P")
    out = truncate([c, later], date(2026, 4, 1))
    assert len(out) == 1 and out[0].churn is None


def test_backtest_reports_accuracy_and_coverage():
    customers = parse_csv(load_csv("saas"), 50_000).customers
    r = backtest(customers, ANALYSIS_DATE, "audit-test")
    assert r["points"] == 18
    assert 0 <= r["mape"] < 0.05 and r["verdict"] == "good"
    assert 0 <= r["coverage_80"] <= r["coverage_95"] <= 1


def test_backtest_needs_history():
    customers = [Customer(str(i), date(2026, 9, 1 + i), None, 1.0, "A", "P") for i in range(20)]
    with pytest.raises(AppError) as err:
        backtest(customers, date(2026, 12, 1), "short")
    assert err.value.code == "INSUFFICIENT_HISTORY"
