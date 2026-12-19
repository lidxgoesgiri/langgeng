"""Reproduce the synthetic forecast stress test from backend with python cmd/benchmark_seeds.py."""

import hashlib
import json
import sys
from dataclasses import replace
from pathlib import Path
from statistics import mean

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.audit.backtest import backtest  # noqa: E402
from app.demo.catalog import SPECS  # noqa: E402
from app.demo.generator import generate  # noqa: E402
from app.ingest.csv_guard import parse_csv  # noqa: E402

SEEDS = range(150000, 150030)


def measure(spec, seed):
    csv = generate(replace(spec, seed=seed))
    customers = parse_csv(csv, 50_000).customers
    result = backtest(customers, spec.analysis_date, hashlib.sha256(csv.encode()).hexdigest())
    benchmark = result["benchmark"]
    if result["points"] != 18 or benchmark["scored_points"] != 18:
        raise ValueError(f"Unexpected forecast window for seed {seed}")
    return {
        "mape": result["mape"],
        "trend": benchmark["trend_mape"],
        "last": benchmark["last_mape"],
        "coverage_80": result["coverage_80"],
        "coverage_95": result["coverage_95"],
    }


def main():
    groups = []
    for name, original in SPECS.items():
        level = replace(original, growth=1.0, spikes=(), size_overrides={}, plan_overrides={})
        for variant, spec in (("original", original), ("level", level)):
            rows = [measure(spec, seed) for seed in SEEDS]
            groups.append(
                {
                    "dataset": name,
                    "variant": variant,
                    "runs": len(rows),
                    **{k: round(mean(row[k] for row in rows), 8) for k in rows[0]},
                    **{
                        f"wins_{k}": sum(row["mape"] < row[k] for row in rows)
                        for k in ("last", "trend")
                    },
                }
            )
            print(name, variant, groups[-1]["wins_trend"], flush=True)
    report = {
        "first_seed": SEEDS.start,
        "last_seed": SEEDS.stop - 1,
        **{k: sum(g[k] for g in groups) for k in ("runs", "wins_trend", "wins_last")},
        "groups": groups,
    }
    (ROOT / "evals" / "seeds.json").write_text(
        json.dumps(report, indent=2) + "\n", encoding="utf-8", newline="\n"
    )


if __name__ == "__main__":
    main()
