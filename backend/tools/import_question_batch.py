"""Safely append a curated JSON question batch to data/questions.json.

Usage from the backend directory:
  python tools/import_question_batch.py path/to/batch.json --dry-run
  python tools/import_question_batch.py path/to/batch.json
"""
from __future__ import annotations

import argparse
import json
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
PROJECT_DIR = BACKEND_DIR.parent
sys.path.insert(0, str(BACKEND_DIR))
from app.question_bank import validate_question_bank  # noqa: E402


def read_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise SystemExit(f"Could not read valid JSON from {path}: {exc}") from exc


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate and import a Cognicode question batch.")
    parser.add_argument("batch", type=Path, help="JSON file containing an array of questions")
    parser.add_argument("--dry-run", action="store_true", help="Validate and preview without writing")
    args = parser.parse_args()

    current_path = PROJECT_DIR / "data" / "questions.json"
    current = read_json(current_path)
    batch = read_json(args.batch.resolve())
    if not isinstance(batch, list):
        raise SystemExit("Batch file must contain a JSON array.")

    existing_ids = {q.get("id") for q in current if isinstance(q, dict)}
    duplicate_ids = sorted(q.get("id", "<missing>") for q in batch if isinstance(q, dict) and q.get("id") in existing_ids)
    if duplicate_ids:
        raise SystemExit("Import rejected; IDs already exist: " + ", ".join(duplicate_ids))

    merged = current + batch
    errors = validate_question_bank(merged)
    if errors:
        print("Import rejected. Validation errors:")
        for error in errors:
            print(f" - {error}")
        return 1

    print(f"Valid batch: {len(batch)} questions")
    print(f"Existing questions: {len(current)}")
    print(f"Resulting bank: {len(merged)} questions")
    if args.dry_run:
        print("Dry run only; no files changed.")
        return 0

    # Atomic replacement avoids leaving a truncated bank if the process stops.
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=current_path.parent, delete=False, newline="\n") as handle:
        json.dump(merged, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
        temp_path = Path(handle.name)
    temp_path.replace(current_path)
    print(f"Imported successfully into {current_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
