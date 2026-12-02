"""Validate data/questions.json without modifying it."""
from __future__ import annotations

import json
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
PROJECT_DIR = BACKEND_DIR.parent
sys.path.insert(0, str(BACKEND_DIR))
from app.question_bank import validate_question_bank  # noqa: E402

path = PROJECT_DIR / "data" / "questions.json"
try:
    questions = json.loads(path.read_text(encoding="utf-8"))
except (OSError, json.JSONDecodeError) as exc:
    raise SystemExit(f"Unable to load {path}: {exc}") from exc

errors = validate_question_bank(questions)
if errors:
    print(f"Question bank validation failed ({len(errors)} issue(s)):")
    for error in errors:
        print(f" - {error}")
    raise SystemExit(1)

print(f"Question bank valid: {len(questions)} questions; all IDs unique.")
