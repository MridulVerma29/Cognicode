
"""Remote C++17 execution through JDoodle's REST API."""

import json
import os
import re
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


API_URL = "https://api.jdoodle.com/v1/execute"

# C++17, GCC 13.2.1
LANGUAGE = "cpp17"
VERSION_INDEX = "2"

REQUEST_TIMEOUT = 30
MAX_CODE_BYTES = 32_000
MAX_INPUT_BYTES = 4_000
MAX_OUTPUT_BYTES = 8_000
MAX_TEST_CASES = 50


class RemoteRunnerUnavailable(Exception):
    pass


class RemoteQuotaExceeded(Exception):
    pass


class RemoteSubmissionError(Exception):
    pass


def _normalize_output(value: str) -> str:
    return value.replace("\r\n", "\n").replace("\r", "\n").strip()


def _call_jdoodle(code: str, stdin: str) -> dict:
    client_id = os.getenv("JDOODLE_CLIENT_ID")
    client_secret = os.getenv("JDOODLE_CLIENT_SECRET")

    if not client_id or not client_secret:
        raise RemoteRunnerUnavailable(
            "JDoodle API credentials are not configured."
        )

    payload = {
        "clientId": client_id,
        "clientSecret": client_secret,
        "script": code,
        "stdin": stdin,
        "language": LANGUAGE,
        "versionIndex": VERSION_INDEX,
    }

    request = Request(
        API_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
    		"Content-Type": "application/json",
    		"Accept": "application/json",
    		"User-Agent": "Cognicode/1.0 (C++ execution service)",
	},
        method="POST",
    )

    try:
        with urlopen(request, timeout=REQUEST_TIMEOUT) as response:
            data = json.loads(response.read().decode("utf-8"))

    except HTTPError as exc:
        error_body = exc.read().decode(
            "utf-8", errors="replace"
        ).strip()

        if exc.code == 429:
            raise RemoteQuotaExceeded(
                "Cognicode's daily remote execution allowance "
                "has been exhausted. Please try again after "
                "the daily reset."
            ) from exc

        if exc.code == 401:
            raise RemoteRunnerUnavailable(
                "JDoodle rejected the API credentials. "
                "Check the Render environment variables."
            ) from exc

        raise RemoteRunnerUnavailable(
            f"JDoodle HTTP {exc.code}: "
            f"{error_body[:500] or 'No response body returned.'}"
        ) from exc    

    except (URLError, TimeoutError, OSError) as exc:
        raise RemoteRunnerUnavailable(
            "Could not connect to the remote C++ execution service."
        ) from exc

    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise RemoteRunnerUnavailable(
            "JDoodle returned an invalid response."
        ) from exc

    status_code = data.get("statusCode", 200)

    if status_code == 429:
        raise RemoteQuotaExceeded(
            "Daily remote execution limit reached. Try again after reset."
        )

    if status_code == 401:
        raise RemoteRunnerUnavailable(
            "JDoodle API authentication failed."
        )

    if status_code != 200:
        raise RemoteRunnerUnavailable(
            f"JDoodle execution request failed: {data.get('error', 'Unknown error')}"
        )

    if data.get("error") and "output" not in data:
        raise RemoteRunnerUnavailable(
            "JDoodle could not complete the execution request."
        )

    return data


def execute_cpp_remote(
    code: str,
    test_cases: list[dict],
) -> dict:

    if not isinstance(code, str) or not code.strip():
        raise RemoteSubmissionError("Code cannot be empty.")

    if len(code.encode("utf-8")) > MAX_CODE_BYTES:
        raise RemoteSubmissionError("Submitted code is too large.")

    if not test_cases or len(test_cases) > MAX_TEST_CASES:
        raise RemoteSubmissionError("Invalid number of test cases.")

    results = []
    passed_count = 0
    compile_output = ""
    total_time_ms = 0.0

    started = time.perf_counter()

    for index, case in enumerate(test_cases, start=1):

        stdin = case.get("input", "")
        expected = case.get("expected_output", "")

        if not isinstance(stdin, str) or not isinstance(expected, str):
            raise RemoteSubmissionError("Invalid test-case format.")

        if len(stdin.encode("utf-8")) > MAX_INPUT_BYTES:
            raise RemoteSubmissionError("Test-case input is too large.")

        response = _call_jdoodle(code, stdin)

        try:
            total_time_ms += float(response.get("cpuTime", 0)) * 1000
        except (TypeError, ValueError):
            pass

        actual = str(response.get("output", ""))

        if len(actual.encode("utf-8")) > MAX_OUTPUT_BYTES:
            actual = actual[:MAX_OUTPUT_BYTES]

        normalized_actual = _normalize_output(actual)
        normalized_expected = _normalize_output(expected)

        # JDoodle reports compilation errors in output even when
        # the API request itself returns statusCode 200.
        compile_error = bool(
            re.search(
                r"(^|\n).*(fatal error:|error:|undefined reference to)",
                actual,
                flags=re.IGNORECASE,
            )
        )

        timed_out = bool(
            re.search(
                r"timed?\s*out|time limit exceeded|execution timeout",
                actual,
                flags=re.IGNORECASE,
            )
        )

        if compile_error:
            compile_output = actual.strip()

            return {
                "status": "compile_error",
                "passed": 0,
                "summary": f"Compilation failed on test case {index}.",
                "compile_output": compile_output,
                "results": results + [{
                    "test_case": index,
                    "status": "compile_error",
                    "passed": False,
                    "input": stdin,
                    "expected_output": expected,
                    "actual_output": actual,
                    "error": compile_output,
                }],
                "execution_time_ms": round(
                    (time.perf_counter() - started) * 1000
                ),
                "evidence_status": "verified_by_isolated_execution",
            }

        if timed_out:
            return {
                "status": "timeout",
                "passed": passed_count,
                "summary": f"Execution timed out on test case {index}.",
                "compile_output": "",
                "results": results + [{
                    "test_case": index,
                    "status": "timeout",
                    "passed": False,
                    "input": stdin,
                    "expected_output": expected,
                    "actual_output": actual,
                    "error": "Execution timed out.",
                }],
                "execution_time_ms": round(
                    (time.perf_counter() - started) * 1000
                ),
                "evidence_status": "verified_by_isolated_execution",
            }

        passed = normalized_actual == normalized_expected

        if passed:
            passed_count += 1

        results.append({
            "test_case": index,
            "status": "passed" if passed else "failed",
            "passed": passed,
            "input": stdin,
            "expected_output": expected,
            "actual_output": actual,
            "error": "",
        })

    total = len(test_cases)
    all_passed = passed_count == total

    return {
        "status": "accepted" if all_passed else "wrong_answer",
        "passed": passed_count,
        "summary": f"{passed_count}/{total} test cases passed.",
        "compile_output": compile_output,
        "results": results,
        "execution_time_ms": round(
            (time.perf_counter() - started) * 1000
        ),
        "evidence_status": "verified_by_isolated_execution",
    }
