"""Persistence tests for Cognicode learner history."""
import tempfile
import unittest
from pathlib import Path

from app.learner_store import LearnerStore


class LearnerStoreTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.store = LearnerStore(Path(self.temp_dir.name) / "history.sqlite3")
        self.learner_id = "test-learner"

    def tearDown(self):
        self.temp_dir.cleanup()

    def _record(self, *, passed, misconception=None, question_id="binary-search", concepts=None):
        self.store.record_attempt(
            learner_id=self.learner_id,
            question_id=question_id,
            passed=passed,
            diagnosis_type="accepted" if passed else "wrong_answer",
            misconception=misconception,
            confidence=0.8,
            evidence_status="verified_by_isolated_execution",
            concepts=concepts or ["Binary Search", "Arrays"],
        )

    def test_profile_tracks_attempts_and_concept_mastery(self):
        self._record(passed=False, misconception="possible_binary_search_boundary_or_logic_error")
        self._record(passed=True)
        profile = self.store.profile(self.learner_id)
        self.assertEqual(profile["summary"]["total_attempts"], 2)
        self.assertEqual(profile["summary"]["passed_attempts"], 1)
        self.assertEqual(profile["concepts"]["Binary Search"]["attempts"], 2)
        self.assertAlmostEqual(profile["concepts"]["Binary Search"]["mastery"], 0.5)

    def test_suspected_misconception_is_counted_as_a_pattern(self):
        key = "possible_binary_search_midpoint_sign_error"
        self._record(passed=False, misconception=key)
        self._record(passed=False, misconception=key)
        profile = self.store.profile(self.learner_id)
        self.assertEqual(profile["recurring_suspected_misconceptions"][0], {"misconception": key, "count": 2})
        self.assertIn("not confirmed", profile["interpretation_note"])

    def test_history_can_be_deleted_for_one_learner(self):
        self._record(passed=True)
        self.assertEqual(self.store.clear_learner(self.learner_id), 1)
        self.assertEqual(self.store.profile(self.learner_id)["summary"]["total_attempts"], 0)


if __name__ == "__main__":
    unittest.main()
