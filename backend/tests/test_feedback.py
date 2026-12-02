"""Regression tests for Cognicode feedback and code-aware diagnosis.
Run from backend directory: python -m unittest discover -s tests -v
"""
import unittest
from app import main


class FeedbackTests(unittest.TestCase):
    def setUp(self):
        self.original_questions = main.QUESTIONS
        main.QUESTIONS = [{
            "id": "binary-search", "title": "Binary Search", "topic": "Searching",
            "difficulty": "Medium", "concepts": ["Binary Search", "Arrays", "Boundaries"],
        }]

    def tearDown(self):
        main.QUESTIONS = self.original_questions

    def test_passed_submission(self):
        result = main.get_feedback(main.AttemptIn(
            question_id="binary-search", passed=True,
            results=[{"passed": True, "status": "passed"}],
        ))
        self.assertEqual(result["diagnosis_type"], "accepted")
        self.assertGreaterEqual(result["confidence"], 0.8)
        self.assertEqual(len(result["progressive_hints"]), 3)

    def test_wrong_answer_has_failing_case_and_nonabsolute_diagnosis(self):
        result = main.get_feedback(main.AttemptIn(
            question_id="binary-search", passed=False,
            results=[{"test_case": 1, "passed": False, "status": "failed",
                      "input": "5\n1 3 5 7 9\n7", "expected_output": "3", "actual_output": "-1"}],
        ))
        self.assertEqual(result["diagnosis_type"], "wrong_answer")
        self.assertIn("first_failing_case", result)
        self.assertIn("possible_binary_search", result["candidate_misconception"])
        self.assertIn("not a confirmed cause", result["feedback"])

    def test_midpoint_sign_error_is_flagged_when_code_is_supplied(self):
        result = main.get_feedback(main.AttemptIn(
            question_id="binary-search", passed=False,
            code="int mid = left - (right - left) / 2;",
            results=[{"test_case": 1, "passed": False, "status": "failed",
                      "input": "5\n1 3 5 7 9\n7", "expected_output": "3", "actual_output": "-1"}],
        ))
        self.assertEqual(result["candidate_misconception"], "possible_binary_search_midpoint_sign_error")
        self.assertEqual(result["code_diagnosis"]["pattern"], "suspicious_binary_search_midpoint")
        self.assertIn("left - (right - left) / 2", result["feedback"])

    def test_compile_error(self):
        result = main.get_feedback(main.AttemptIn(question_id="binary-search", passed=False,
                                                  error_message="Compilation failed: expected ';'"))
        self.assertEqual(result["diagnosis_type"], "compilation_error")
        self.assertIsNone(result["candidate_misconception"])

    def test_runtime_error(self):
        result = main.get_feedback(main.AttemptIn(question_id="binary-search", passed=False,
            results=[{"passed": False, "status": "runtime_error", "error": "segmentation fault"}]))
        self.assertEqual(result["diagnosis_type"], "runtime_error")

    def test_timeout(self):
        result = main.get_feedback(main.AttemptIn(question_id="binary-search", passed=False,
            results=[{"passed": False, "status": "time_limit"}]))
        self.assertEqual(result["diagnosis_type"], "time_limit")

    def test_missing_execution_evidence(self):
        result = main.get_feedback(main.AttemptIn(question_id="binary-search", passed=False))
        self.assertEqual(result["diagnosis_type"], "insufficient_evidence")
        self.assertEqual(result["confidence_label"], "low")

    def test_progressive_hint_levels(self):
        first = main.get_hint(main.HintIn(question_id="binary-search", level=1))
        third = main.get_hint(main.HintIn(question_id="binary-search", level=3))
        self.assertEqual(first["level"], 1)
        self.assertEqual(third["level"], 3)
        self.assertNotEqual(first["hint"], third["hint"])


if __name__ == "__main__":
    unittest.main()
