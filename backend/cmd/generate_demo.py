"""Regenerate the synthetic demo CSVs: uv run python cmd/generate_demo.py"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # run as a script from backend/

from app.demo.catalog import DATA_DIR, SPECS
from app.demo.generator import generate


def main() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    for dataset_id, spec in SPECS.items():
        text = generate(spec)
        (DATA_DIR / f"{dataset_id}.csv").write_text(text, encoding="utf-8", newline="\n")
        print(f"{dataset_id}: {text.count(chr(10)) - 1} rows")


if __name__ == "__main__":
    main()
