
from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Any

IMAGE = os.getenv("COGNICODE_CPP_IMAGE", "gcc:14")

COMPILE_TIMEOUT_SECONDS = 30
RUN_TIMEOUT_SECONDS = 2

MAX_CODE_BYTES = 32_000
MAX_INPUT_BYTES = 4_000
MAX_OUTPUT_BYTES = 8_000


class SandboxUnavailable(RuntimeError):
    pass


class SubmissionError(RuntimeError):
    pass


def _docker() -> str:
    executable = shutil.which("docker")

    if not executable:
        raise SandboxUnavailable(
            "Docker CLI not found. Restart PowerShell or add Docker to PATH."
        )

    return executable


def _base_args(docker: str) -> list[str]:
    return [
        docker,
        "run",
        "--rm",
        "--network", "none",
        "--memory", "192m",
        "--memory-swap", "192m",
        "--cpus", "0.5",
        "--pids-limit", "64",
        "--read-only",
        "--cap-drop", "ALL",
        "--security-opt", "no-new-privileges",
        "--user", "65534:65534",
        "--tmpfs", "/tmp:rw,nosuid,nodev,size=64m",
    ]


def _limited(value: str, limit: int = MAX_OUTPUT_BYTES) -> str:
    if len(value) <= limit:
        return value
    return value[:limit] + "\n... output truncated ..."


def _read_text(path: Path) -> str:
    if not path.exists():
        return ""
    return path.read_text(encoding="utf-8", errors="replace")


def _log_timing(started: float, docker_seconds: float | None = None) -> None:
    total_seconds = time.perf_counter() - started

    if docker_seconds is None:
        print(
            "[Cognicode Timing] "
            f"Total runner time: {total_seconds:.2f}s"
        )
    else:
        print(
            "[Cognicode Timing] "
            f"Docker container + compile + tests: {docker_seconds:.2f}s | "
            f"Total runner time: {total_seconds:.2f}s"
        )


def execute_cpp(
    code: str,
    test_cases: list[dict[str, Any]],
) -> dict[str, Any]:
    started = time.perf_counter()

    if not isinstance(code, str) or not code.strip():
        raise SubmissionError("Please enter some C++ code.")

    if len(code.encode("utf-8")) > MAX_CODE_BYTES:
        raise SubmissionError("Your code is too large.")

    if not isinstance(test_cases, list) or not test_cases:
        raise SubmissionError("No test cases are available for this question.")

    if len(test_cases) > 50:
        raise SubmissionError("Too many test cases.")

    for case in test_cases:
        if not isinstance(case, dict):
            raise SubmissionError("Invalid test case format.")

        raw_input = str(case.get("input", ""))
        expected = str(case.get("expected_output", ""))

        if len(raw_input.encode("utf-8")) > MAX_INPUT_BYTES:
            raise SubmissionError("A test case input is too large.")

        if len(expected.encode("utf-8")) > MAX_OUTPUT_BYTES:
            raise SubmissionError("A test case expected output is too large.")

    docker = _docker()

    with tempfile.TemporaryDirectory(prefix="cognicode_") as temp:
        work = Path(temp)

        (work / "main.cpp").write_text(code, encoding="utf-8")

        for index, case in enumerate(test_cases):
            (work / f"input_{index}.txt").write_text(
                str(case.get("input", "")),
                encoding="utf-8",
            )

        # Compile once and run each test in a separate process.
        # All submitted C++ code runs inside the isolated Docker container.
        script_lines = [
            "set +e",

            # Stage 1: compilation
            "date +%s > /workspace/compile_start.txt",
            (
                "timeout 30s g++ -std=c++17 -O2 -pipe "
                "/workspace/main.cpp -o /workspace/program "
                ">/workspace/compile.stdout "
                "2>/workspace/compile.stderr"
            ),
            "echo $? > /workspace/compile.exit",
            "date +%s > /workspace/compile_end.txt",

            'if [ "$(cat /workspace/compile.exit)" -ne 0 ]; then exit 0; fi',
        ]

        for index in range(len(test_cases)):
            script_lines.extend([
                f"date +%s > /workspace/test_{index}_start.txt",

                    (
                        f"(ulimit -f 16; timeout {RUN_TIMEOUT_SECONDS}s "
                        f"/workspace/program < /workspace/input_{index}.txt "
                        f"> /workspace/output_{index}.txt "
                        f"2> /workspace/stderr_{index}.txt)"
                    ),

                    f'echo $? > /workspace/exit_{index}.txt',
                    f"date +%s > /workspace/test_{index}_end.txt",
            ])

        

        # Write LF-only shell script bytes to avoid Windows CRLF issues.
        script = "\n".join(script_lines) + "\n"
        (work / "run_tests.sh").write_bytes(script.encode("utf-8"))

        command = _base_args(docker) + [
            "--mount",
            f"type=bind,src={work},dst=/workspace",
            "--workdir",
            "/workspace",
            IMAGE,
            "sh",
            "/workspace/run_tests.sh",
        ]

        docker_started = time.perf_counter()

        try:
            container_result = subprocess.run(
                command,
                capture_output=True,
                text=True,
                timeout=(
                    COMPILE_TIMEOUT_SECONDS
                    + RUN_TIMEOUT_SECONDS * len(test_cases)
                    + 15
                ),
            )
        except subprocess.TimeoutExpired:
            docker_seconds = time.perf_counter() - docker_started
            _log_timing(started, docker_seconds)

            return {
                "status": "timeout",
                "passed": False,
                "summary": "Execution timed out. Please try again.",
                "compile_output": "",
                "results": [],
                "execution_time_ms": int(
                    (time.perf_counter() - started) * 1000
                ),
                "evidence_status": "execution_timeout",
            }
        except OSError as exc:
            raise SandboxUnavailable(
                f"Could not start Docker: {exc}"
            ) from exc

        docker_seconds = time.perf_counter() - docker_started

        if container_result.returncode != 0:
            detail = _limited(
                container_result.stderr or container_result.stdout
            )
            raise SandboxUnavailable(
                "Docker execution failed. " + detail
            )

        compile_exit_file = work / "compile.exit"

        if not compile_exit_file.exists():
            raise SandboxUnavailable(
                "The container ended before compilation status was returned."
            )

        try:
            compile_exit = int(compile_exit_file.read_text().strip())
        except ValueError as exc:
            raise SandboxUnavailable(
                "Invalid compilation status returned by the container."
            ) from exc

        compile_output = _limited(
            _read_text(work / "compile.stderr")
            or _read_text(work / "compile.stdout")
        )

        if compile_exit != 0:
            _log_timing(started, docker_seconds)

            return {
                "status": "compile_error",
                "passed": False,
                "summary": "Compilation failed. Check your C++ code.",
                "compile_output": compile_output,
                "results": [],
                "execution_time_ms": int(
                    (time.perf_counter() - started) * 1000
                ),
                "evidence_status": "compilation_failed",
            }

        results = []

        for index, case in enumerate(test_cases):
            exit_file = work / f"exit_{index}.txt"

            if not exit_file.exists():
                raise SandboxUnavailable(
                    f"Missing execution result for test case {index + 1}."
                )

            try:
                exit_code = int(exit_file.read_text().strip())
            except ValueError as exc:
                raise SandboxUnavailable(
                    f"Invalid exit status for test case {index + 1}."
                ) from exc

            actual = _limited(
                _read_text(work / f"output_{index}.txt")
            ).strip()

            stderr = _limited(
                _read_text(work / f"stderr_{index}.txt")
            ).strip()

            expected = str(case.get("expected_output", "")).strip()

            if exit_code == 124:
                status = "time_limit"
                passed = False
            elif exit_code != 0:
                status = "runtime_error"
                passed = False
            else:
                passed = actual == expected
                status = "passed" if passed else "failed"

            results.append({
                "test_case": index + 1,
                "status": status,
                "passed": passed,
                "input": str(case.get("input", "")),
                "expected_output": expected,
                "actual_output": actual,
                "error": stderr,
            })

        passed_count = sum(
            1 for result in results if result["passed"]
        )
        total = len(results)
        all_passed = passed_count == total

        _log_timing(started, docker_seconds)

        total_seconds = time.perf_counter() - started

        return {
            "status": "accepted" if all_passed else "wrong_answer",
            "passed": all_passed,
            "summary": f"{passed_count} of {total} test cases passed",
            "compile_output": compile_output,
            "results": results,
            "execution_time_ms": int(total_seconds * 1000),
            "evidence_status": "verified_by_isolated_execution",
        }
