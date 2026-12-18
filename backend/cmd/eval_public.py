"""IBM Telco sample, Apache-2.0 repository. Only publish aggregate output.

https://github.com/IBM-Labs/telco-customer-churn-on-icp4d
Run from backend with uv run python cmd/eval_public.py [optional local CSV].
"""

import csv
import hashlib
import io
import json
import sys
from datetime import date
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.forecast.engine import forecast  # noqa: E402
from app.ingest.service import resolve  # noqa: E402
from app.normalize.dates import add_months  # noqa: E402
from app.platform.api import AnalysisRequest, Source  # noqa: E402
from app.survival.service import survival_payload  # noqa: E402

REV = "d5371f5d83a446ad5673cbcca3b814b926491f8a"
URL = f"https://raw.githubusercontent.com/IBM-Labs/telco-customer-churn-on-icp4d/{REV}/data/Telco-Customer-Churn.csv"
SHA = "16320c9c1ec72448db59aa0a26a0b95401046bef5d02fd3aeb906448e3055e91"
AS_OF = date(2026, 1, 1)


def evaluate(raw: bytes) -> dict:
    if hashlib.sha256(raw).hexdigest() != SHA:
        raise ValueError("Unexpected IBM CSV digest")
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["customer_id", "join_date", "churn_date", "monthly_value", "plan"])
    for i, row in enumerate(csv.DictReader(io.StringIO(raw.decode("utf-8-sig")))):
        join = add_months(AS_OF, -int(row["tenure"]))
        end = AS_OF if row["Churn"] == "Yes" else ""
        writer.writerow([i, join, end, row["MonthlyCharges"], row["Contract"]])
    ds = resolve(
        AnalysisRequest(source=Source(kind="csv", csv=buf.getvalue()), analysis_date=AS_OF)
    )
    if ds.rows_invalid or ds.rows_valid != 7043:
        raise ValueError("Unexpected row count after conversion")
    result = survival_payload(ds)
    test = result["log_rank"]["plan"]
    projection = forecast(ds.customers, AS_OF, 1, ds.fingerprint)
    return {
        "source": URL,
        "repository_license": "Apache-2.0",
        "sha256": SHA,
        "rows": ds.rows_valid,
        "analysis_date": AS_OF.isoformat(),
        "dates": "Reconstructed from integer tenure. All exits placed at the snapshot date.",
        "limitations": "Illustrative sample. Cohort and age are coupled by construction. "
        "Findings and projections are pipeline checks only. No historical backtest or causal inference.",
        "median_months": result["pooled"]["median_lifetime_months"],
        "km": [p for p in result["pooled"]["curve"] if p["month"] in (1, 12, 24, 36)],
        "finding": result["finding"],
        "log_rank": {
            **test,
            "groups": [{k: v for k, v in g.items() if k != "curve"} for g in test["groups"]],
        },
        "illustrative_next_active": projection["forecast"][0]["active"]["expected"],
        "backtest": None,
    }


if __name__ == "__main__":
    if len(sys.argv) > 1:
        data = Path(sys.argv[1]).read_bytes()
    else:
        with urlopen(URL, timeout=30) as response:  # fixed HTTPS URL and verified digest
            data = response.read()
    report = json.dumps(evaluate(data), indent=2) + "\n"
    (ROOT / "evals/public_benchmark.json").write_text(report, encoding="utf-8", newline="\n")
    print(report)
