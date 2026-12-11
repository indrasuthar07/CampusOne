"""Write the deterministic API contract, or check that its committed copy is current."""

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))


def main() -> None:
    from app.contract import build_openapi

    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    target = ROOT / "contracts/openapi.json"
    content = json.dumps(build_openapi(), indent=2, sort_keys=True) + "\n"
    if args.check:
        if not target.exists() or target.read_text(encoding="utf-8") != content:
            raise SystemExit(
                "OpenAPI is stale. Run scripts/export_openapi.py, then npm run types:api."
            )
        print("OpenAPI contract is current")
    else:
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")
        print("Wrote contracts/openapi.json")


if __name__ == "__main__":
    main()
