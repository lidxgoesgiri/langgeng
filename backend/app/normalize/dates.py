"""Calendar arithmetic for customer ages.

A customer's age is counted in whole months from the join date: the m-th "monthiversary" is
the same day m months later, clamped to the end of shorter months (Jan 31 -> Feb 28).
"""

import calendar
import re
from datetime import date, datetime, timedelta

_ISO = re.compile(
    r"^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$"
)
_DAY_FIRST = re.compile(r"^\d{1,2}[/.-]\d{1,2}[/.-]\d{4}$")


def parse_iso_date(text: str) -> date | None:
    """Keep the written calendar day of a valid ISO date or timestamp."""
    s = text.strip()
    if not _ISO.match(s):
        return None
    try:
        return datetime.fromisoformat(s).date()
    except ValueError:
        return None


def looks_day_first(text: str) -> bool:
    """True for spreadsheet exports such as 15/03/2026, used only to word the fix hint."""
    return bool(_DAY_FIRST.match(text.strip()))


def add_months(d: date, n: int) -> date:
    total = d.year * 12 + (d.month - 1) + n
    year, month0 = divmod(total, 12)
    month = month0 + 1
    return date(year, month, min(d.day, calendar.monthrange(year, month)[1]))


def full_months_between(start: date, end: date) -> int:
    """Monthiversaries of `start` reached on or before `end` (0 when end is before the first)."""
    if end <= start:
        return 0
    months = (end.year - start.year) * 12 + (end.month - start.month)
    if add_months(start, months) > end:
        months -= 1
    return max(months, 0)


def churn_month(join: date, churn: date) -> int:
    """Month of life in which a churn happened, 1-based.

    A churn exactly on the m-th monthiversary closes month m (the customer paid for m months);
    a churn between monthiversaries falls in the month that was running. Same-day churn is month 1.
    """
    full = full_months_between(join, churn)
    if full >= 1 and add_months(join, full) == churn:
        return full
    return full + 1


def month_key(d: date) -> str:
    return f"{d.year:04d}-{d.month:02d}"


def month_start(d: date) -> date:
    return d.replace(day=1)


def previous_complete_month(analysis_date: date) -> tuple[date, date]:
    """[start, end) of the last calendar month that is fully observed at `analysis_date`."""
    end = month_start(analysis_date)
    if analysis_date.day == calendar.monthrange(analysis_date.year, analysis_date.month)[1]:
        end = add_months(end, 1)
    return add_months(end, -1), end


def forecast_start(analysis_date: date) -> date:
    """First month after the last complete one, so a forecast never repeats a history month."""
    return previous_complete_month(analysis_date)[1]


def day_before(d: date) -> date:
    return d - timedelta(days=1)
