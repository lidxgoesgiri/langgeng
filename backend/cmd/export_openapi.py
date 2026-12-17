"""Write the live FastAPI schema to api/openapi.yaml: uv run python cmd/export_openapi.py"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # run as a script from backend/

from app.testkit.contract import CONTRACT, live_schema, render


def main() -> None:
    CONTRACT.parent.mkdir(parents=True, exist_ok=True)
    CONTRACT.write_text(render(live_schema()), encoding="utf-8", newline="\n")
    print(f"wrote {CONTRACT}")


if __name__ == "__main__":
    main()
