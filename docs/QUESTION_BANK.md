# Cognicode Question Bank

## Current format

The existing `data/questions.json` remains the source of truth for question content. Each question is a JSON object with these required fields:

- `id`: permanent, globally unique string; do not change IDs after learners have attempted a problem.
- `title`, `topic`, `difficulty` (`Easy`, `Medium`, or `Hard`).
- `concepts` and `prerequisites`: non-empty arrays of concept strings.
- `description`, `example` (`input` and `output` strings), and `starter_code`.
- `test_cases`: non-empty array of `{ "input": "...", "expected_output": "..." }` objects.

Optional fields supported by validation include `constraints` (array of strings), `expected_complexity` (object with `time` and `space`), `hints` (array of strings), and `common_misconceptions` (array of strings).

## Authoring standards

1. Write original problem statements and examples. Questions may be inspired by common interview patterns, but do not copy proprietary platform wording or test data.
2. Give every question a permanent ID using a topic prefix and sequence, such as `arrays-002` or `graphs-014`.
3. Keep input/output contracts explicit and consistent between the description, examples, starter code and test cases.
4. Include edge cases: minimum size, duplicates, negative values, already sorted/reverse sorted inputs, empty structures where constraints permit, and boundary targets.
5. Ensure each test case's expected output is independently verified against a trusted reference implementation before import. The importer checks structure, not algorithmic correctness.
6. Tag concepts at a useful granularity. Avoid tags that are merely synonyms of the topic.
7. Never change an existing question ID after learner history has been recorded against it.

## Validate and import

Run these commands from `backend/` in PowerShell:

```powershell
python tools/validate_questions.py
python tools/import_question_batch.py ..\data\question_batch_template.json --dry-run
```

After replacing the template with a completed batch, import it without `--dry-run`:

```powershell
python tools/import_question_batch.py path\to\your_batch.json
```

The importer rejects malformed questions and duplicate IDs, validates the combined bank, and atomically replaces `data/questions.json` only after validation succeeds. Always back up `data/questions.json` before a large import.

## Current scope and limitations

The question bank is still JSON-backed and loaded when the FastAPI application starts. Importing a batch requires restarting the backend to reload it. This foundation intentionally does not change the existing API, execution, authentication, learner history, or solved-status behavior. Pagination and database-backed question storage can be added in a separate, tested change when the bank grows.