"""Run from backend with python cmd/validate_horizons.py. No network or user data."""

import hashlib
import json
import math
import sys
from dataclasses import replace
from pathlib import Path
from statistics import mean

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.audit.backtest import truncate  # noqa: E402
from app.demo.catalog import SPECS  # noqa: E402
from app.demo.generator import generate  # noqa: E402
from app.forecast.calibration import LEVELS, adjusted, radius  # noqa: E402
from app.forecast.engine import DRAWS, forecast, is_active  # noqa: E402
from app.ingest.csv_guard import parse_csv  # noqa: E402
from app.normalize.dates import add_months  # noqa: E402

CAL = range(160000, 160030)
TEST = range(180000, 180030)
OFFSETS = (8, 7, 6)


def runs(name, spec, seeds):
    steps = [[] for _ in range(6)]
    for seed in seeds:
        customers = parse_csv(generate(replace(spec, seed=seed)), 50_000).customers
        for offset in OFFSETS:
            cutoff = add_months(spec.analysis_date, -offset)
            history = truncate(customers, cutoff)
            salt = hashlib.sha256(f"{name}/{seed}/{cutoff}".encode()).hexdigest()
            pred = forecast(history, cutoff, 6, salt)
            last = sum(is_active(c, cutoff) for c in history)
            prior = sum(is_active(c, add_months(cutoff, -3)) for c in history)
            for point in pred["forecast"]:
                h = point["step"]
                actual = sum(is_active(c, add_months(cutoff, h)) for c in customers)
                trend = max(0, last + h * (last - prior) / 3)
                steps[h - 1].append((point["active"], actual, trend))
    return steps


def fit(rows):
    # Empirical upper quantile of scaled errors. Overlap precludes a coverage guarantee.
    out = {}
    for level in LEVELS:
        scores = sorted(abs(actual - p["expected"]) / radius(p, level) for p, actual, _ in rows)
        index = min(len(scores), math.ceil((len(scores) + 1) * level / 100)) - 1
        out[str(level)] = round(max(1, scores[index]), 6)
    return out


def measure(rows, scales):
    out = {
        "n": len(rows),
        "mape": round(mean(abs(p["expected"] - y) / y for p, y, _ in rows if y), 6),
        "trend": round(mean(abs(t - y) / y for _, y, t in rows if y), 6),
    }
    for label, values in (
        ("raw", rows),
        ("adjusted", [(adjusted(p, scales), y, t) for p, y, t in rows]),
    ):
        for level, (lo, hi) in LEVELS.items():
            out[f"{label}_{level}"] = {
                "hits": sum(p[lo] <= y <= p[hi] for p, y, _ in values),
                "width": round(mean(p[hi] - p[lo] for p, _, _ in values), 2),
            }
    return out


def main():
    assert set(CAL).isdisjoint(TEST)
    factors = {}
    for name, spec in SPECS.items():
        factors[name] = {
            "analysis_date": spec.analysis_date.isoformat(),
            "steps": [fit(rows) for rows in runs(name, spec, CAL)],
        }
        print("fit", name, flush=True)
    # Complete all fits before evaluating a single test run.
    report = {
        "calibration": [min(CAL), max(CAL)],
        "evaluation": [min(TEST), max(TEST)],
        "draws": DRAWS,
        "offsets": OFFSETS,
        "results": {},
    }
    for name, spec in SPECS.items():
        report["results"][name] = [
            measure(rows, scale)
            for rows, scale in zip(runs(name, spec, TEST), factors[name]["steps"], strict=True)
        ]
        print("test", name, report["results"][name][-1], flush=True)
    for path, data in (("app/forecast/demo_scales.json", factors), ("evals/horizons.json", report)):
        (ROOT / path).write_text(json.dumps(data, indent=2) + "\n", encoding="utf8", newline="\n")


if __name__ == "__main__":
    main()
