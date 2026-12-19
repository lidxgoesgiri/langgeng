"""Parse and validate a customer CSV row by row.

Valid rows are kept; every invalid row is reported with its spreadsheet line number, the reason
and how to fix it, so a messy export still produces an analysis (partial success).
"""

import csv
import io
from collections import Counter
from dataclasses import dataclass, field
from datetime import date

from app.normalize.dates import looks_day_first, parse_iso_date
from app.normalize.money import money_currency, parse_money
from app.normalize.segments import normalize_label

REQUIRED = ("customer_id", "join_date", "monthly_value")
OPTIONAL = ("churn_date", "last_active_date", "segment", "plan")
ALIASES = {
    "id": "customer_id",
    "customer": "customer_id",
    "customerid": "customer_id",
    "pelanggan_id": "customer_id",
    "id_pelanggan": "customer_id",
    "signup_date": "join_date",
    "start_date": "join_date",
    "joined": "join_date",
    "tanggal_gabung": "join_date",
    "cancel_date": "churn_date",
    "end_date": "churn_date",
    "churned_at": "churn_date",
    "tanggal_berhenti": "churn_date",
    "mrr": "monthly_value",
    "price": "monthly_value",
    "amount": "monthly_value",
    "harga": "monthly_value",
    "nilai_bulanan": "monthly_value",
    "last_seen": "last_active_date",
    "tier": "plan",
    "paket": "plan",
}
MAX_ISSUES = 200
_MAX_ECHO = 40


@dataclass(frozen=True, slots=True)
class Customer:
    customer_id: str
    join: date
    churn: date | None
    value: float
    segment: str
    plan: str
    last_active: date | None = None


@dataclass(frozen=True, slots=True)
class Issue:
    row: int
    column: str
    code: str
    message: str
    hint: str
    value: str = ""

    def as_dict(self) -> dict:
        return {
            "row": self.row,
            "column": self.column,
            "code": self.code,
            "message": self.message,
            "hint": self.hint,
            "value": self.value,
        }


@dataclass
class ParseResult:
    customers: list[Customer] = field(default_factory=list)
    issues: list[Issue] = field(default_factory=list)
    rows_total: int = 0
    rows_invalid: int = 0
    issues_truncated: bool = False
    too_many_rows: bool = False
    columns_found: list[str] = field(default_factory=list)
    columns_mapped: dict[str, str] = field(default_factory=dict)
    ignored_columns: list[str] = field(default_factory=list)
    missing_required: list[str] = field(default_factory=list)
    delimiter: str = ","
    currency: str | None = None  # most common currency marker on valid values; None if plain
    currency_counts: dict[str, int] = field(default_factory=dict)  # valid rows per marker


def _canonical(header: str) -> str:
    key = header.strip().lower().replace("-", "_").replace(" ", "_")
    return ALIASES.get(key, key)


def _delimiter(first_line: str) -> str:
    counts = {d: first_line.count(d) for d in (",", ";", "\t")}
    best = max(counts, key=lambda d: counts[d])
    return best if counts[best] else ","


def _date_issue(row: int, column: str, raw: str) -> Issue:
    hint = (
        "This looks like day/month/year; write it as YYYY-MM-DD, for example 2026-03-15."
        if looks_day_first(raw)
        else "Use the YYYY-MM-DD format, for example 2026-03-15."
    )
    return Issue(
        row, column, "INVALID_DATE", f"'{column}' is not a valid date.", hint, raw[:_MAX_ECHO]
    )


def parse_csv(text: str, max_rows: int) -> ParseResult:
    result = ParseResult()
    text = text.lstrip("\ufeff")
    first_line = text.split("\n", 1)[0]
    result.delimiter = _delimiter(first_line)
    reader = csv.reader(io.StringIO(text), delimiter=result.delimiter)
    header = next(reader, None)
    if not header or not any(h.strip() for h in header):
        result.missing_required = list(REQUIRED)
        return result

    index: dict[str, int] = {}
    for i, raw in enumerate(header):
        name = _canonical(raw)
        if not raw.strip():
            continue
        result.columns_found.append(raw.strip())
        if name in REQUIRED or name in OPTIONAL:
            if name not in index:
                index[name] = i
                if name != raw.strip():
                    result.columns_mapped[raw.strip()] = name
        else:
            result.ignored_columns.append(raw.strip())
    result.missing_required = [c for c in REQUIRED if c not in index]
    if result.missing_required:
        return result

    seen: set[str] = set()
    currencies: Counter[str] = Counter()

    def cell(fields: list[str], name: str) -> str:
        i = index.get(name)
        return fields[i].strip() if i is not None and i < len(fields) else ""

    def report(issue: Issue) -> None:
        if len(result.issues) < MAX_ISSUES:
            result.issues.append(issue)
        else:
            result.issues_truncated = True

    for fields in reader:
        if not any(f.strip() for f in fields):
            continue
        result.rows_total += 1
        if result.rows_total > max_rows:
            result.too_many_rows = True
            break
        row = reader.line_num
        problems: list[Issue] = []

        cid = cell(fields, "customer_id")
        if not cid:
            problems.append(
                Issue(
                    row,
                    "customer_id",
                    "MISSING_VALUE",
                    "'customer_id' is empty.",
                    "Give every customer a unique id.",
                )
            )
        elif cid in seen:
            problems.append(
                Issue(
                    row,
                    "customer_id",
                    "DUPLICATE_ID",
                    f"customer_id '{cid[:_MAX_ECHO]}' appears more than once.",
                    "Keep one row per customer; the first occurrence is used.",
                    cid[:_MAX_ECHO],
                )
            )

        raw_join = cell(fields, "join_date")
        join = parse_iso_date(raw_join) if raw_join else None
        if not raw_join:
            problems.append(
                Issue(
                    row,
                    "join_date",
                    "MISSING_VALUE",
                    "'join_date' is empty.",
                    "Fill in the date the customer joined (YYYY-MM-DD).",
                )
            )
        elif join is None:
            problems.append(_date_issue(row, "join_date", raw_join))

        raw_churn = cell(fields, "churn_date")
        churn = parse_iso_date(raw_churn) if raw_churn else None
        if raw_churn and churn is None:
            problems.append(_date_issue(row, "churn_date", raw_churn))
        elif join and churn and churn < join:
            problems.append(
                Issue(
                    row,
                    "churn_date",
                    "CHURN_BEFORE_JOIN",
                    "churn_date is earlier than join_date.",
                    "Check that the two dates are not swapped.",
                    raw_churn[:_MAX_ECHO],
                )
            )

        raw_last = cell(fields, "last_active_date")
        last_active = parse_iso_date(raw_last) if raw_last else None
        if raw_last and last_active is None:
            problems.append(_date_issue(row, "last_active_date", raw_last))

        raw_value = cell(fields, "monthly_value")
        value = parse_money(raw_value) if raw_value else None
        if not raw_value:
            problems.append(
                Issue(
                    row,
                    "monthly_value",
                    "MISSING_VALUE",
                    "'monthly_value' is empty.",
                    "Enter what the customer pays per month, for example 99000.",
                )
            )
        elif value is None:
            problems.append(
                Issue(
                    row,
                    "monthly_value",
                    "INVALID_NUMBER",
                    "'monthly_value' is not a number.",
                    "Write digits only, for example 99000 or Rp 99.000.",
                    raw_value[:_MAX_ECHO],
                )
            )
        elif value < 0:
            problems.append(
                Issue(
                    row,
                    "monthly_value",
                    "NEGATIVE_VALUE",
                    "'monthly_value' is negative.",
                    "Monthly value must be zero or more; record refunds separately.",
                    raw_value[:_MAX_ECHO],
                )
            )

        if problems:
            result.rows_invalid += 1
            for p in problems:
                report(p)
            continue
        assert join is not None and value is not None
        seen.add(cid)
        if marked := money_currency(raw_value):
            currencies[marked] += 1
        result.customers.append(
            Customer(
                customer_id=cid,
                join=join,
                churn=churn,
                value=value,
                segment=normalize_label(cell(fields, "segment")),
                plan=normalize_label(cell(fields, "plan")),
                last_active=last_active,
            )
        )
    result.currency = currencies.most_common(1)[0][0] if currencies else None
    result.currency_counts = dict(currencies.most_common())
    return result
