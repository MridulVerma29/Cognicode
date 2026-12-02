"""SQLite persistence for Cognicode learner attempts.

Stores learning metadata only; source code and raw test inputs are not persisted.
Concept labels are normalized when profiles are read, so historical rows do not
need a destructive database migration.
"""
from __future__ import annotations

import json
import os
import re
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _concept_key(value: Any) -> str:
    """Return a stable key for concept matching across case/separator variants."""
    text = str(value or "").strip().lower()
    text = re.sub(r"[_\-]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _concept_label(value: Any) -> str:
    """Create a readable label for a normalized concept."""
    key = _concept_key(value)
    known_labels = {
        "binary search": "Binary Search",
        "array": "Arrays",
        "arrays": "Arrays",
        "linked list": "Linked Lists",
        "linked lists": "Linked Lists",
        "two pointer": "Two Pointers",
        "two pointers": "Two Pointers",
        "time complexity": "Time Complexity",
        "space complexity": "Space Complexity",
        "dynamic programming": "Dynamic Programming",
        "breadth first search": "Breadth-First Search",
        "depth first search": "Depth-First Search",
        "stl": "STL",
        "sql": "SQL",
        "oop": "OOP",
        "api": "API",
        "apis": "APIs",
        "c++": "C++",
        "c": "C",
    }
    if key in known_labels:
        return known_labels[key]
    # Keep a generic fallback for concepts not listed above.
    return " ".join(part.upper() if part in {"sql", "stl", "oop", "api"} else part.capitalize()
                     for part in key.split())


class LearnerStore:
    def __init__(self, db_path: str | Path):
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._initialize()

    @staticmethod
    def concept_key(value: Any) -> str:
        """Public normalizer shared with recommendation scoring."""
        return _concept_key(value)

    @staticmethod
    def concept_label(value: Any) -> str:
        return _concept_label(value)

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(str(self.db_path), timeout=10)
        connection.row_factory = sqlite3.Row
        return connection

    @contextmanager
    def _connection(self):
        """Commit/rollback work and always close SQLite handles (Windows-safe)."""
        conn = self._connect()
        try:
            with conn:
                yield conn
        finally:
            conn.close()

    def _initialize(self) -> None:
        with self._connection() as conn:
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS attempts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    learner_id TEXT NOT NULL,
                    question_id TEXT NOT NULL,
                    passed INTEGER NOT NULL,
                    diagnosis_type TEXT NOT NULL,
                    misconception TEXT,
                    confidence REAL NOT NULL,
                    evidence_status TEXT NOT NULL,
                    concepts_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_attempts_learner_time "
                "ON attempts(learner_id, created_at DESC)"
            )

    def record_attempt(
        self,
        *,
        learner_id: str,
        question_id: str,
        passed: bool,
        diagnosis_type: str,
        misconception: str | None,
        confidence: float,
        evidence_status: str,
        concepts: list[str],
    ) -> None:
        # Normalize and deduplicate the concept list on new writes as well.
        unique_concepts: dict[str, str] = {}
        for concept in concepts:
            key = _concept_key(concept)
            if key:
                unique_concepts.setdefault(key, _concept_label(concept))
        with self._connection() as conn:
            conn.execute(
                """
                INSERT INTO attempts (
                    learner_id, question_id, passed, diagnosis_type, misconception,
                    confidence, evidence_status, concepts_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    learner_id,
                    question_id,
                    int(passed),
                    diagnosis_type,
                    misconception,
                    float(confidence),
                    evidence_status,
                    json.dumps(list(unique_concepts.values()), ensure_ascii=False),
                    _utc_now(),
                ),
            )

    def profile(self, learner_id: str, *, recent_limit: int = 20) -> dict[str, Any]:
        with self._connection() as conn:
            rows = conn.execute(
                "SELECT * FROM attempts WHERE learner_id = ? ORDER BY id DESC",
                (learner_id,),
            ).fetchall()

        total = len(rows)
        passed_count = sum(int(row["passed"]) for row in rows)
        failed_count = total - passed_count
        concept_stats: dict[str, dict[str, Any]] = {}
        misconception_counts: dict[str, int] = {}
        question_stats: dict[str, dict[str, int]] = {}

        for row in rows:
            # Old database rows may contain labels with different casing or separators.
            seen_in_attempt: set[str] = set()
            for raw_concept in json.loads(row["concepts_json"] or "[]"):
                key = _concept_key(raw_concept)
                if not key or key in seen_in_attempt:
                    continue
                seen_in_attempt.add(key)
                label = _concept_label(raw_concept)
                stat = concept_stats.setdefault(
                    label, {"attempts": 0, "passed": 0, "failed": 0}
                )
                stat["attempts"] += 1
                stat["passed"] += int(row["passed"])
                stat["failed"] += int(not row["passed"])

            qstat = question_stats.setdefault(
                row["question_id"], {"attempts": 0, "passed": 0, "failed": 0}
            )
            qstat["attempts"] += 1
            qstat["passed"] += int(row["passed"])
            qstat["failed"] += int(not row["passed"])

            misconception = row["misconception"]
            if not row["passed"] and misconception:
                misconception_counts[misconception] = misconception_counts.get(misconception, 0) + 1

        for stat in concept_stats.values():
            # Two neutral prior observations smooth estimates for small samples.
            stat["mastery"] = round((stat["passed"] + 1) / (stat["attempts"] + 2), 3)
            stat["accuracy"] = round(stat["passed"] / stat["attempts"], 3) if stat["attempts"] else 0.0

        weak_concepts = sorted(
            ({"concept": name, **stat} for name, stat in concept_stats.items() if stat["attempts"] > 0),
            key=lambda item: (item["mastery"], -item["attempts"], item["concept"].lower()),
        )
        recurring = sorted(
            ({"misconception": name, "count": count} for name, count in misconception_counts.items()),
            key=lambda item: (-item["count"], item["misconception"]),
        )
        recent = [
            {
                "question_id": row["question_id"],
                "passed": bool(row["passed"]),
                "diagnosis_type": row["diagnosis_type"],
                "candidate_misconception": row["misconception"],
                "confidence": row["confidence"],
                "evidence_status": row["evidence_status"],
                "created_at": row["created_at"],
            }
            for row in rows[:max(0, min(recent_limit, 100))]
        ]

        # A question is solved once the learner has at least one verified
        # successful submission. Keep this derived from the complete attempt
        # history so solved status survives refreshes and is not limited to
        # the recent-attempts window.
        solved_question_ids = sorted(
            question_id
            for question_id, stats in question_stats.items()
            if stats["passed"] > 0
        )

        return {
            "learner_id": learner_id,
            "solved_question_ids": solved_question_ids,
            "summary": {
                "total_attempts": total,
                "passed_attempts": passed_count,
                "failed_attempts": failed_count,
                "success_rate": round(passed_count / total, 3) if total else None,
                "questions_attempted": len(question_stats),
                "solved_questions": len(solved_question_ids),
            },
            "concepts": concept_stats,
            "weak_concepts": weak_concepts[:5],
            "recurring_suspected_misconceptions": recurring,
            "question_history": question_stats,
            "recent_attempts": recent,
            "interpretation_note": "Misconceptions are candidate patterns from failed attempts, not confirmed facts about the learner.",
        }

    def clear_learner(self, learner_id: str) -> int:
        """Delete a learner's history, for tests and account-level data deletion."""
        with self._connection() as conn:
            cursor = conn.execute("DELETE FROM attempts WHERE learner_id = ?", (learner_id,))
            return cursor.rowcount


_default_db = os.getenv("COGNICODE_DB_PATH")
if _default_db:
    DEFAULT_DB_PATH = Path(_default_db)
else:
    DEFAULT_DB_PATH = Path(__file__).resolve().parents[2] / "data" / "learner_history.sqlite3"

learner_store = LearnerStore(DEFAULT_DB_PATH)
