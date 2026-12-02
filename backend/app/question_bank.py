"""Validation helpers for Cognicode's curated question bank.

The question bank remains JSON-backed for now so this layer is additive and
backwards-compatible with the existing API and learner history.
"""
from __future__ import annotations

from typing import Any

REQUIRED_FIELDS = {
    "id", "title", "topic", "difficulty", "concepts", "prerequisites",
    "description", "example", "starter_code", "test_cases",
}
ALLOWED_DIFFICULTIES = {"Easy", "Medium", "Hard"}


def validate_question(question: Any, *, index: int = 0) -> list[str]:
    """Return validation errors for one question; an empty list means valid."""
    prefix = f"question[{index}]"
    errors: list[str] = []
    if not isinstance(question, dict):
        return [f"{prefix}: expected an object"]

    missing = sorted(REQUIRED_FIELDS - question.keys())
    if missing:
        errors.append(f"{prefix}: missing required fields: {', '.join(missing)}")

    for field in ("id", "title", "topic", "description", "starter_code"):
        value = question.get(field)
        if field in question and (not isinstance(value, str) or not value.strip()):
            errors.append(f"{prefix}.{field}: must be a non-empty string")

    difficulty = question.get("difficulty")
    if difficulty is not None and difficulty not in ALLOWED_DIFFICULTIES:
        errors.append(f"{prefix}.difficulty: must be Easy, Medium, or Hard")

    for field in ("concepts", "prerequisites"):
        values = question.get(field)
        if values is not None and (
            not isinstance(values, list)
            or not values
            or any(not isinstance(v, str) or not v.strip() for v in values)
        ):
            errors.append(f"{prefix}.{field}: must be a non-empty array of strings")

    example = question.get("example")
    if example is not None and (
        not isinstance(example, dict)
        or not isinstance(example.get("input"), str)
        or not isinstance(example.get("output"), str)
    ):
        errors.append(f"{prefix}.example: must contain string input and output fields")

    cases = question.get("test_cases")
    if cases is not None:
        if not isinstance(cases, list) or not cases:
            errors.append(f"{prefix}.test_cases: must be a non-empty array")
        else:
            for case_index, case in enumerate(cases):
                if not isinstance(case, dict) or not isinstance(case.get("input"), str) or not isinstance(case.get("expected_output"), str):
                    errors.append(
                        f"{prefix}.test_cases[{case_index}]: must contain string input and expected_output fields"
                    )

    for field in ("common_misconceptions", "hints"):
        values = question.get(field)
        if values is not None and (
            not isinstance(values, list)
            or any(not isinstance(v, str) or not v.strip() for v in values)
        ):
            errors.append(f"{prefix}.{field}: must be an array of non-empty strings")

    complexity = question.get("expected_complexity")
    if complexity is not None and not isinstance(complexity, dict):
        errors.append(f"{prefix}.expected_complexity: must be an object")

    return errors


def validate_question_bank(questions: Any) -> list[str]:
    """Validate a complete bank, including uniqueness of stable question IDs."""
    if not isinstance(questions, list):
        return ["question bank: top-level JSON value must be an array"]

    errors: list[str] = []
    seen_ids: set[str] = set()
    for index, question in enumerate(questions):
        errors.extend(validate_question(question, index=index))
        if isinstance(question, dict):
            question_id = question.get("id")
            if isinstance(question_id, str) and question_id.strip():
                if question_id in seen_ids:
                    errors.append(f"question[{index}].id: duplicate ID '{question_id}'")
                seen_ids.add(question_id)
    return errors
