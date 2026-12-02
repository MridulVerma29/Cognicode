import unittest

from app.question_bank import validate_question_bank


VALID = {
    "id": "arrays-999",
    "title": "Sample",
    "topic": "Arrays",
    "difficulty": "Easy",
    "concepts": ["arrays"],
    "prerequisites": ["loops"],
    "description": "Read values and print the result.",
    "example": {"input": "1\\n5\\n", "output": "5"},
    "starter_code": "int main() {}",
    "test_cases": [{"input": "1\\n5\\n", "expected_output": "5"}],
}


class QuestionBankValidationTests(unittest.TestCase):
    def test_accepts_valid_question(self):
        self.assertEqual(validate_question_bank([VALID]), [])

    def test_rejects_duplicate_ids(self):
        errors = validate_question_bank([VALID, dict(VALID)])
        self.assertTrue(any("duplicate ID" in error for error in errors))

    def test_rejects_missing_test_cases(self):
        invalid = dict(VALID, test_cases=[])
        errors = validate_question_bank([invalid])
        self.assertTrue(any("test_cases" in error for error in errors))

    def test_rejects_invalid_difficulty(self):
        invalid = dict(VALID, difficulty="Beginner")
        errors = validate_question_bank([invalid])
        self.assertTrue(any("difficulty" in error for error in errors))


if __name__ == "__main__":
    unittest.main()
