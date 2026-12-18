from datetime import date

import pytest

from app.normalize.dates import (
    add_months,
    churn_month,
    full_months_between,
    looks_day_first,
    parse_iso_date,
    previous_complete_month,
)
from app.normalize.money import money_currency, parse_money
from app.normalize.segments import UNSPECIFIED, normalize_label


def test_parse_iso_date_is_strict():
    assert parse_iso_date("2026-03-15") == date(2026, 3, 15)
    assert parse_iso_date(" 2026-03-15 ") == date(2026, 3, 15)
    assert parse_iso_date("15/03/2026") is None
    assert parse_iso_date("2026-02-30") is None
    assert parse_iso_date("") is None
    assert parse_iso_date("2026-03-15T01:23:00+07:00") == date(2026, 3, 15)
    assert parse_iso_date("2026-03-15 10:23:00") == date(2026, 3, 15)
    assert parse_iso_date("2026-03-15T25:30Z") is None
    assert looks_day_first("15/03/2026")


def test_add_months_clamps_to_month_end():
    assert add_months(date(2026, 1, 31), 1) == date(2026, 2, 28)
    assert add_months(date(2024, 1, 31), 1) == date(2024, 2, 29)
    assert add_months(date(2026, 11, 15), 2) == date(2027, 1, 15)
    assert add_months(date(2026, 3, 1), -3) == date(2025, 12, 1)


def test_full_months_between_counts_monthiversaries():
    assert full_months_between(date(2026, 1, 15), date(2026, 2, 14)) == 0
    assert full_months_between(date(2026, 1, 15), date(2026, 2, 15)) == 1
    assert full_months_between(date(2026, 1, 31), date(2026, 2, 28)) == 1
    assert full_months_between(date(2026, 3, 10), date(2026, 3, 1)) == 0


@pytest.mark.parametrize(
    ("join", "churn", "month"),
    [
        (date(2026, 1, 15), date(2026, 1, 15), 1),  # same day
        (date(2026, 1, 15), date(2026, 1, 30), 1),
        (date(2026, 1, 15), date(2026, 2, 15), 1),  # cancelled at first renewal
        (date(2026, 1, 15), date(2026, 2, 16), 2),
        (date(2026, 1, 15), date(2026, 4, 15), 3),
        (date(2026, 1, 15), date(2026, 4, 20), 4),
    ],
)
def test_churn_month(join, churn, month):
    assert churn_month(join, churn) == month


def test_previous_complete_month():
    assert previous_complete_month(date(2026, 12, 1)) == (date(2026, 11, 1), date(2026, 12, 1))
    assert previous_complete_month(date(2026, 12, 15)) == (date(2026, 11, 1), date(2026, 12, 1))
    assert previous_complete_month(date(2026, 11, 30)) == (date(2026, 11, 1), date(2026, 12, 1))


@pytest.mark.parametrize(
    ("text", "value"),
    [
        ("99000", 99000.0),
        ("Rp 99.000", 99000.0),
        ("Rp99.000", 99000.0),
        ("IDR 1.250.000", 1250000.0),
        ("99,000", 99000.0),
        ("99000.50", 99000.5),
        ("99,90", 99.9),
        ("1.234,56", 1234.56),
        ("1,234.56", 1234.56),
        ("-5000", -5000.0),
        ("Rp -5.000", -5000.0),
    ],
)
def test_parse_money(text, value):
    assert parse_money(text) == value


@pytest.mark.parametrize("text", ["", "abc", "Rp", "12a", "nan", "inf", "1.2.3,4,5"])
def test_parse_money_rejects_garbage(text):
    assert parse_money(text) is None


def test_normalize_label():
    assert normalize_label("  Jakarta   Selatan ") == "Jakarta Selatan"
    assert normalize_label("") == UNSPECIFIED
    assert normalize_label(None) == UNSPECIFIED
    assert len(normalize_label("x" * 100)) == 40


@pytest.mark.parametrize(
    ("text", "value", "currency"),
    [
        ("Rp 99.000", 99000.0, "IDR"),
        ("$29.99", 29.99, "USD"),
        ("US$ 1,250.50", 1250.5, "USD"),
        ("29 EUR", 29.0, "EUR"),
        ("€29,99", 29.99, "EUR"),
        ("£12", 12.0, "GBP"),
        ("99000", 99000.0, None),
    ],
)
def test_currency_marker_is_read_and_stripped(text, value, currency):
    assert parse_money(text) == value
    assert money_currency(text) == currency


def test_csv_currency_is_the_most_common_marker():
    from app.ingest.csv_guard import parse_csv

    csv = (
        "customer_id,join_date,monthly_value\na,2026-01-05,$29\nb,2026-02-05,$49\nc,2026-02-07,19\n"
    )
    assert parse_csv(csv, 100).currency == "USD"
    assert parse_csv(csv.replace("$", ""), 100).currency is None
