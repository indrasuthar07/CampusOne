"""Review the configured demo corpus without resetting or publishing policies."""

import json
import sys
from datetime import UTC, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.config import Settings  # noqa: E402
from app.db import get_connection  # noqa: E402
from app.rag.chat import answer_student_question  # noqa: E402
from app.schemas.contracts import ChatInput  # noqa: E402


def main():
    settings = Settings()
    if not settings.gemini_api_key:
        raise SystemExit("Set GEMINI_API_KEY in backend/.env before running the live evaluation.")
    cases = json.loads((ROOT / "data/evaluation/presentation.json").read_text(encoding="utf-8"))
    results = []
    for case in cases:
        if case.get("automated_test"):
            continue
        try:
            with get_connection(settings) as conn:
                response = answer_student_question(
                    conn,
                    ChatInput(question=case["question"], language=case.get("language", "en")),
                    settings=settings,
                )
            results.append(
                {
                    "id": case["id"],
                    "expected": case["expected"],
                    "response": response.model_dump(mode="json"),
                    "review": "pending human evidence review",
                }
            )
            print(f"{case['id']}: {response.chat.outcome}; review evidence before marking passed")
        except Exception:
            results.append({"id": case["id"], "review": "failed: provider or database unavailable"})
            print(f"{case['id']}: unavailable (no credentials or exception details recorded)")
    output = ROOT / "docs" / "live-evaluation.json"
    output.parent.mkdir(exist_ok=True)
    output.write_text(
        json.dumps(
            {"checked_at": datetime.now(UTC).isoformat(), "results": results},
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    print("Saved docs/live-evaluation.json. No policy documents were changed.")


if __name__ == "__main__":
    main()
