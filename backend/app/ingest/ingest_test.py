from app.conftest import demo
from app.ingest.csv_guard import parse_csv

DIRTY = """customer_id,join_date,churn_date,monthly_value,segment,notes
A1,2026-01-05,,99000,Jakarta,ok
A2,15/01/2026,,99000,Jakarta,day-first date
A3,2026-02-10,2026-01-01,99000,Bandung,churn before join
A4,2026-02-11,,abc,Bandung,not a number
A1,2026-03-01,,99000,Jakarta,duplicate
A6,2026-03-02,,-5000,Jakarta,negative
,2026-03-03,,99000,Jakarta,missing id
A8,2026-03-04,2026-05-04,Rp 149.000,,ok with rupiah format
"""


def test_dirty_rows_are_reported_with_line_numbers_and_valid_rows_kept():
    r = parse_csv(DIRTY, 1000)
    assert r.rows_total == 8
    assert [c.customer_id for c in r.customers] == ["A1", "A8"]
    assert r.rows_invalid == 6
    found = {(i.row, i.code) for i in r.issues}
    assert found == {
        (3, "INVALID_DATE"),
        (4, "CHURN_BEFORE_JOIN"),
        (5, "INVALID_NUMBER"),
        (6, "DUPLICATE_ID"),
        (7, "NEGATIVE_VALUE"),
        (8, "MISSING_VALUE"),
    }
    day_first = next(i for i in r.issues if i.code == "INVALID_DATE")
    assert "day/month/year" in day_first.hint
    assert r.customers[1].value == 149000.0
    assert r.customers[1].segment == "Unspecified"
    assert r.ignored_columns == ["notes"]


def test_aliases_semicolons_and_bom():
    text = "﻿ID;Start Date;Cancel Date;MRR;Paket\nx;2026-01-01;;50000;Basic\n"
    r = parse_csv(text, 10)
    assert r.delimiter == ";"
    assert r.columns_mapped == {
        "ID": "customer_id",
        "Start Date": "join_date",
        "Cancel Date": "churn_date",
        "MRR": "monthly_value",
        "Paket": "plan",
    }
    assert r.customers[0].plan == "Basic"


def test_missing_columns_and_row_limit():
    assert parse_csv("customer_id,join_date\n1,2026-01-01\n", 10).missing_required == [
        "monthly_value"
    ]
    body = "customer_id,join_date,monthly_value\n" + "".join(
        f"{i},2026-01-01,1\n" for i in range(5)
    )
    assert parse_csv(body, 3).too_many_rows


def test_validate_endpoint_reports_partial_success(client):
    r = client.post("/v1/ingest/validate", json={"csv": DIRTY})
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] and body["rows_valid"] == 2 and body["rows_invalid"] == 6
    assert body["summary"]["forecast_ready"] is True
    assert body["summary"]["analysis_date"] == "2026-05-04"


def test_csv_errors_use_the_single_error_shape(client):
    r = client.post("/v1/ingest/validate", json={"csv": "a,b\n1,2\n"})
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "CSV_MISSING_COLUMNS"
    r = client.post(
        "/v1/analysis/survival",
        json={"source": {"kind": "csv", "csv": "customer_id,join_date,monthly_value\nx,bad,1\n"}},
    )
    assert r.status_code == 422 and r.json()["error"]["code"] == "CSV_NO_VALID_ROWS"
    assert r.json()["error"]["details"][0]["row"] == 2


def test_too_many_segments(client):
    rows = "".join(f"c{i},2026-01-01,,1,S{i}\n" for i in range(21))
    r = client.post(
        "/v1/analysis/survival",
        json={
            "source": {
                "kind": "csv",
                "csv": "customer_id,join_date,churn_date,monthly_value,segment\n" + rows,
            }
        },
    )
    assert r.json()["error"]["code"] == "CSV_TOO_MANY_SEGMENTS"


def test_segment_filter(client):
    full = client.post("/v1/analysis/survival", json=demo("umkm")).json()
    only = client.post("/v1/analysis/survival", json=demo("umkm", segments=["WhatsApp"])).json()
    assert only["dataset"]["customers"] < full["dataset"]["customers"]
    assert only["dataset"]["segment_filter"] == ["WhatsApp"]
    bad = client.post("/v1/analysis/survival", json=demo("umkm", segments=["Nope"]))
    assert bad.status_code == 422 and bad.json()["error"]["details"][0]["unknown"] == ["Nope"]


def test_a_future_date_does_not_move_the_inferred_analysis_date():
    from datetime import date

    from app.ingest.service import infer_analysis_date

    csv = (
        "customer_id,join_date,churn_date,monthly_value\n"
        "a,2026-01-05,2026-03-05,10\nb,2026-02-05,,10\nc,2027-05-01,,10\n"
    )
    customers = parse_csv(csv, 100).customers
    assert infer_analysis_date(customers, today=date(2026, 12, 19)) == date(2026, 3, 5)


def test_mixed_currencies_are_flagged(client):
    rows = "".join(
        f"c{i},2026-0{1 + i % 6}-01,,{value}\n"
        for i, value in enumerate(["Rp 99.000"] * 30 + ["$29.99"] * 12 + ["29 EUR"] * 6)
    )
    csv = "customer_id,join_date,churn_date,monthly_value\n" + rows
    body = {"source": {"kind": "csv", "csv": csv}, "analysis_date": "2026-07-01"}
    warnings = client.post("/v1/analysis/survival", json=body).json()["warnings"]
    mixed = next(w for w in warnings if w["code"] == "MIXED_CURRENCY")
    assert mixed["params"] == {"currencies": ["IDR 30", "USD 12", "EUR 6"], "currency": "IDR"}


def test_one_currency_is_not_flagged(client):
    rows = "".join(f"c{i},2026-0{1 + i % 6}-01,,Rp 99.000\n" for i in range(40))
    csv = "customer_id,join_date,churn_date,monthly_value\n" + rows
    body = {"source": {"kind": "csv", "csv": csv}, "analysis_date": "2026-07-01"}
    warnings = client.post("/v1/analysis/survival", json=body).json()["warnings"]
    assert all(w["code"] != "MIXED_CURRENCY" for w in warnings)


def test_validation_counts_rows_after_the_analysis_date(client):
    csv = "customer_id,join_date,monthly_value\na,2026-01-05,10\nb,2026-02-05,10\nc,2026-09-05,10\n"
    body = {"csv": csv, "analysis_date": "2026-06-01"}
    summary = client.post("/v1/ingest/validate", json=body).json()["summary"]
    assert summary["customers"] == 2 and summary["joined_after_analysis"] == 1
