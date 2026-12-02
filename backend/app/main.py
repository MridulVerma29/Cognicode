from pathlib import Path

import json
import os

import re

from .auth import get_current_user

from typing import Any, Optional, Literal

import logging

from .auth import router as auth_router

from .gemini_tutor import analyze_submission, generate_progressive_hint

from .learner_store import learner_store

from .question_bank import validate_question_bank

from fastapi import Depends

logger = logging.getLogger(__name__)



from fastapi import FastAPI, HTTPException

from fastapi.middleware.cors import CORSMiddleware

from pydantic import BaseModel, Field



from .sandbox import execute_cpp, SandboxUnavailable, SubmissionError

from .remote_runner import (
    execute_cpp_remote,
    RemoteRunnerUnavailable,
    RemoteQuotaExceeded,
    RemoteSubmissionError,
)



# --------------------------------------------------

# Configuration and data

# --------------------------------------------------



BASE_DIR = Path(__file__).resolve().parents[2]

DATA_DIR = BASE_DIR / "data"





def load_json(filename: str) -> Any:

    path = DATA_DIR / filename



    try:

        with path.open("r", encoding="utf-8") as file:

            return json.load(file)

    except FileNotFoundError as exc:

        raise RuntimeError(f"Required data file not found: {path}") from exc

    except json.JSONDecodeError as exc:

        raise RuntimeError(f"Invalid JSON in data file: {path}") from exc





QUESTIONS = load_json("questions.json")
_question_errors = validate_question_bank(QUESTIONS)
if _question_errors:
    details = "\n".join(f"- {error}" for error in _question_errors)
    raise RuntimeError(f"Invalid question bank in {DATA_DIR / 'questions.json'}:\n{details}")

CONCEPTS = load_json("concepts.json")





app = FastAPI(

    title="Cognicode API",

    description="Adaptive programming tutor with isolated C++ execution",

    version="0.3.0",

)



app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://cognicode-psi.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



app.include_router(auth_router)

# --------------------------------------------------

# Request models

# --------------------------------------------------



class AttemptIn(BaseModel):

    learner_id: str = Field(default="default", min_length=1, max_length=100)

    question_id: str

    passed: bool

    language: str = "cpp"

    code: str = ""

    results: list[dict[str, Any]] = Field(default_factory=list)

    error_message: Optional[str] = None

    learner_mastery: dict[str, float] = Field(default_factory=dict)



class ExecuteIn(BaseModel):

    question_id: str = Field(min_length=1, max_length=100)

    language: Literal["cpp"] = "cpp"

    code: str = Field(min_length=1, max_length=32000)





# --------------------------------------------------

# General endpoints

# --------------------------------------------------



@app.get("/")

def root():

    return {

        "app": "Cognicode",

        "status": "running",

        "version": "0.3.0",

    }





@app.get("/api/health")

def health():

    return {

        "status": "ok",

        "execution": "docker-isolated-cpp",

    }





@app.get("/api/questions")

def list_questions():

    return [

        {

            key: value

            for key, value in question.items()

            if key not in ("test_cases", "starter_code")

        }

        for question in QUESTIONS

    ]





@app.get("/api/questions/{question_id}")

def get_question(question_id: str):

    question = next(

        (q for q in QUESTIONS if q["id"] == question_id),

        None,

    )



    if not question:

        raise HTTPException(status_code=404, detail="Question not found")



    return question





@app.get("/api/concepts")

def get_concepts():

    return CONCEPTS





# --------------------------------------------------

# Code execution

# --------------------------------------------------




@app.post("/api/execute")
def run_submission(submission: ExecuteIn):

    question = next(
        (q for q in QUESTIONS if q["id"] == submission.question_id),
        None,
    )

    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    provider = os.getenv(
        "COGNICODE_EXECUTION_PROVIDER", "docker"
    ).strip().lower()

    try:
        if provider == "jdoodle":
            result = execute_cpp_remote(
                submission.code,
                question.get("test_cases", []),
            )

        elif provider == "docker":
            result = execute_cpp(
                submission.code,
                question.get("test_cases", []),
            )

        else:
            raise HTTPException(
                status_code=500,
                detail="Invalid C++ execution provider configuration.",
            )

    except RemoteQuotaExceeded as exc:
        raise HTTPException(
            status_code=429,
            detail=str(exc),
        ) from exc

    except RemoteRunnerUnavailable as exc:
        raise HTTPException(
            status_code=503,
            detail=str(exc),
        ) from exc

    except RemoteSubmissionError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        ) from exc

    except SandboxUnavailable as exc:
        raise HTTPException(
            status_code=503,
            detail=str(exc),
        ) from exc

    except SubmissionError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        ) from exc

    result.update({
        "question_id": submission.question_id,
        "language": submission.language,
        "evidence_status": "verified_by_isolated_execution",
    })

    return result






# --------------------------------------------------

# Adaptive feedback and progressive hints

# --------------------------------------------------



class HintIn(BaseModel):

    question_id: str = Field(min_length=1, max_length=100)

    level: int = Field(default=1, ge=1, le=3)

    code: str = Field(default="", max_length=32000)

    results: list[dict[str, Any]] = Field(default_factory=list)





def _question_context(question: dict[str, Any]) -> str:

    concepts = " ".join(str(item) for item in question.get("concepts", []))

    return " ".join((

        concepts,

        str(question.get("topic", "")),

        str(question.get("title", "")),

        str(question.get("id", "")),

    )).lower()





def _is_binary_search(context: str) -> bool:

    return any(term in context for term in ("binary search", "binary_search", "binarysearch"))





def _looks_like_binary_search_code(code: str) -> bool:
    has_bounds = bool(
        re.search(r"\b(left|low)\b", code)
        and re.search(r"\b(right|high)\b", code)
    )
    has_midpoint = bool(re.search(r"\bmid\b", code))
    has_interval_loop = bool(re.search(r"\bwhile\s*\(", code))

    return has_bounds and has_midpoint and has_interval_loop




def _analyze_code_for_suspicious_patterns(code: str, context: str) -> Optional[dict[str, Any]]:

    """Conservative code checks; findings are hypotheses, not proof."""

    if not code:

        return None



    # Detect a common off-by-one input-reading loop, even if the selected

    # question metadata happens to describe a different topic.

    loop_patterns = (
    r"for\s*\(\s*(?:int|long|size_t|auto)\s+\w+\s*=\s*0\s*;\s*\w+\s*<\s*n\s*-\s*1\s*;",
    r"for\s*\(\s*\w+\s*=\s*0\s*;\s*\w+\s*<\s*n\s*-\s*1\s*;",
    )

    for pattern in loop_patterns:

        match = re.search(pattern, code, flags=re.IGNORECASE)

        if match and re.search(r"cin\s*>>", code):

            return {

                "pattern": "off_by_one_input_loop",

                "matched_expression": match.group(0).strip(),

                "explanation": (

                    "This input loop stops when the index reaches n - 1, so it reads only n - 1 "

                    "values when the array has n elements. The final element is left unread."

                ),

                "suggested_check": "If the loop is meant to read all n elements, use `i < n` and verify the last array element is populated.",

                "confidence": 0.82,

                "status": "static_pattern_match_hypothesis",

            }



    # A common binary-search bug: subtracting the half-range from `left`.

    if _is_binary_search(context):

        patterns = (
            r"\bmid\s*=\s*left\s*-\s*\(\s*right\s*-\s*left\s*\)\s*/\s*2\b",
            r"\bmid\s*=\s*low\s*-\s*\(\s*high\s*-\s*low\s*\)\s*/\s*2\b",
        )

        for pattern in patterns:

            match = re.search(pattern, code, flags=re.IGNORECASE)

            if match:

                expression = match.group(0)

                return {

                    "pattern": "suspicious_binary_search_midpoint",

                    "matched_expression": expression,

                    "explanation": (

                        "The midpoint expression subtracts half the interval from the lower bound. "

                        "For a conventional inclusive binary-search interval, this can produce an "

                        "invalid negative index when the lower bound is zero."

                    ),

                    "suggested_check": "Use `left + (right - left) / 2` (or the corresponding low/high names), then dry-run the failing input.",

                    "confidence": 0.78,

                    "status": "static_pattern_match_hypothesis",

                }



        # Detect the classic strict-boundary condition only when the code

        # actually has the left/right/mid binary-search structure.

        if _looks_like_binary_search_code(code) and re.search(r"\bwhile\s*\(\s*(?:left|low)\s*<\s*(?:right|high)\s*\)",code,):
            return {

                "pattern": "binary_search_strict_loop_boundary",

                "matched_expression": re.search(r"\bwhile\s*\([^)]*\)", code).group(0),
                "explanation": (

                    "The strict interval condition can stop when left equals right, leaving one "

                    "candidate element unchecked in an inclusive binary search."

                ),

                "suggested_check": "For an inclusive [left, right] interval, use `left <= right` and keep the boundary updates consistent.",

                "confidence": 0.76,

                "status": "static_pattern_match_hypothesis",

            }

    return None





def _progressive_hints(question: dict[str, Any], level: int) -> list[str]:

    context = _question_context(question)

    if _is_binary_search(context):

        hints = [

            "Start by writing down what `left`, `right`, and `mid` mean before each iteration.",

            "Check that the loop condition and boundary updates agree. For an inclusive range, ask what should happen after `mid` is ruled out.",

            "Use `mid = left + (right - left) / 2`; when the target is smaller set `right = mid - 1`, and when larger set `left = mid + 1`. Handle the target-not-found case after the loop.",

        ]

    elif any(term in context for term in ("maximum", "largest", "minimum", "smallest")):

        hints = [

            "Keep a variable representing the best value seen so far.",

            "Initialize it from the first element, then compare each remaining element with it.",

            "For a maximum, update the stored value only when `a[i] > best`. Be careful with empty arrays if the problem allows them.",

        ]

    elif any(term in context for term in ("array", "search", "element")):

        hints = [

            "Try a very small input and write down the expected result before tracing the code.",

            "Check the first and last valid indices, and consider what happens when the target is absent.",

            "Trace each loop iteration and verify both the condition and the update. Ensure the loop terminates and the result matches the required index/value format.",

        ]

    else:

        hints = [

            "Restate the required output and work through the smallest example by hand.",

            "Identify the variable or condition that determines the next step, then trace it for the failing input.",

            "Compare your code's control flow with the problem requirements, including boundary cases and the exact output format.",

        ]

    return hints[:level]





@app.post("/api/hint")

def get_hint(request: HintIn):

    """Return one progressive hint without revealing a complete solution."""

    question = next((q for q in QUESTIONS if q["id"] == request.question_id), None)

    if not question:

        raise HTTPException(status_code=404, detail="Question not found")



    hints = _progressive_hints(question, request.level)
    hint_text = hints[-1]
    evidence_status = "rule_based_hint"
    hint_source = "rule_based_fallback"

    if os.getenv("AI_PROVIDER", "gemini").strip().lower() in {"moonmath", "zro"}:
        try:
            hint_text = generate_progressive_hint(
                question=question,
                code=request.code,
                results=request.results,
                level=request.level,
            )
            evidence_status = "moonmath_generated_hint"
            hint_source = "moonmath"
        except Exception:
            logger.exception("Moonmath hint generation failed; using rule-based hint")

    return {
        "question_id": request.question_id,
        "level": request.level,
        "hint": hint_text,
        "hints_revealed": request.level,
        "max_hints": 3,
        "evidence_status": evidence_status,
        "hint_source": hint_source,
    }




# @app.post("/api/feedback")

def _get_rule_based_feedback(attempt: AttemptIn,question: dict[str, Any],):

    # question = next((q for q in QUESTIONS if q["id"] == attempt.question_id), None)

    # if not question:

    #     raise HTTPException(status_code=404, detail="Question not found")



    results = [item for item in attempt.results if isinstance(item, dict)]

    failed = [

        item for item in results

        if item.get("passed") is False or item.get("status") in {

            "failed", "wrong_answer", "runtime_error", "time_limit", "timeout"

        }

    ]

    error = (attempt.error_message or "").lower()

    context = _question_context(question)

    evidence_status = "insufficient_execution_evidence"

    evidence = None

    first_failing_case = None

    diagnosis_type = "insufficient_evidence"

    misconception = None

    confidence = 0.2

    next_step = "Run the code and send the returned execution results to /api/feedback."

    code_diagnosis = None



    if attempt.passed and not failed:

        message = (

            "Your solution passed the available test cases. This confirms the tested behavior, "

            "but does not by itself prove optimal complexity or correctness for every possible input."

        )

        diagnosis_type = "accepted"

        confidence = 0.95 if results else 0.75

        evidence_status = "verified_by_isolated_execution" if results else "based_on_submission_flag"

        next_step = "Review time and space complexity, then try a related problem or an edge case."

        evidence = f"{sum(1 for item in results if item.get('passed') is True)} passing test case(s) supplied." if results else None



    elif "compile" in error or "compilation" in error or any(item.get("status") == "compile_error" for item in results):

        message = "Your code did not compile, so the program was not tested for correctness. Read the first compiler error first; later messages may be consequences of that error."

        diagnosis_type = "compilation_error"

        misconception = None

        confidence = 0.95 if error or results else 0.7

        evidence_status = "compiler_error_reported" if error or results else "based_on_reported_error"

        evidence = (attempt.error_message or "Compilation failure was reported.")[:500]

        next_step = "Fix the first compiler error, run again, and then inspect any remaining errors."



    elif "time_limit" in error or "timeout" in error or any(item.get("status") in {"time_limit", "timeout"} for item in failed):

        message = "Execution timed out. This is evidence of excessive runtime or a non-terminating path, but it does not identify the exact cause by itself."

        diagnosis_type = "time_limit"

        misconception = "possible_inefficient_algorithm_or_non_terminating_loop"

        confidence = 0.9 if failed else 0.65

        evidence_status = "verified_by_isolated_execution" if failed else "based_on_reported_error"

        evidence = "At least one execution timeout was reported."

        next_step = "Check that every loop makes progress, that search ranges shrink, and that repeated work is bounded."



    elif "runtime_error" in error or "runtime error" in error or "segmentation fault" in error or any(item.get("status") == "runtime_error" for item in failed):

        message = "Execution failed at runtime. The result confirms a runtime failure, but the underlying bug needs to be isolated from the code and failing input."

        diagnosis_type = "runtime_error"

        misconception = "possible_runtime_fault"

        confidence = 0.9 if failed else 0.65

        evidence_status = "verified_by_isolated_execution" if failed else "based_on_reported_error"

        evidence = "A runtime failure was reported."

        next_step = "Reproduce the failure with the smallest input possible and check bounds, initialization, and input parsing."



    elif failed:

        first = failed[0]

        actual = str(first.get("actual_output", "")).strip()

        expected = str(first.get("expected_output", "")).strip()

        test_input = str(first.get("input", "")).strip()

        first_failing_case = {

            "input": test_input[:1000],

            "expected_output": expected[:1000],

            "actual_output": actual[:1000],

            "status": first.get("status", "failed"),

            "test_case": first.get("test_case"),

        }

        evidence = (

            f"{len(failed)} of {len(results)} supplied test cases failed. "

            f"First failing input: {test_input[:160]!r}; expected: {expected[:160]!r}; "

            f"actual: {actual[:160]!r}."

        )

        evidence_status = "verified_by_isolated_execution"

        diagnosis_type = "wrong_answer"



        code_diagnosis = _analyze_code_for_suspicious_patterns(attempt.code, context)

        if code_diagnosis and code_diagnosis["pattern"] == "off_by_one_input_loop":

            message = (

                "The failing output is consistent with an off-by-one input-loop issue. "

                "Your code appears to stop the input loop at n - 1, so the final array element "

                "may never be read. This is a code-pattern hypothesis; verify it against the failing input."

            )

            misconception = "possible_off_by_one_input_loop"

            confidence = code_diagnosis["confidence"]

            next_step = code_diagnosis["suggested_check"]

        elif code_diagnosis and code_diagnosis["pattern"] in {

            "suspicious_binary_search_midpoint", "binary_search_strict_loop_boundary"

        }:

            message = (

                "The test output is wrong, and the code contains a suspicious binary-search pattern: "

                f"`{code_diagnosis['matched_expression']}`. This is a likely cause, not a formal proof; "

                "check it against the failing input."

            )

            misconception = (

                "possible_binary_search_midpoint_sign_error"

                if code_diagnosis["pattern"] == "suspicious_binary_search_midpoint"

                else "possible_binary_search_boundary_error"

            )

            confidence = code_diagnosis["confidence"]

            next_step = code_diagnosis["suggested_check"]

        elif _is_binary_search(context) and (not attempt.code or _looks_like_binary_search_code(attempt.code)):

            message = (

                "The submitted output differs from the expected output on a binary-search test. "

                "The evidence points to a result/logic mismatch; a boundary error is one possibility, "

                "not a confirmed cause. Trace the interval after each comparison."

            )

            misconception = "possible_binary_search_boundary_or_logic_error"

            confidence = 0.65

            next_step = "Dry-run the failing input and record left, right, and mid on every iteration."

        elif any(term in context for term in ("maximum", "largest", "minimum", "smallest")):

            message = "The output does not match the expected result. Check the initial candidate value and whether every element is considered before returning the answer."

            misconception = "possible_extremum_initialization_or_comparison_error"

            confidence = 0.6

            next_step = "Trace the current best value after each array element, including negative values and repeated values."

        elif any(term in context for term in ("array", "search", "element")):

            message = "The output differs from the expected result. Check index boundaries, single-element inputs, and the case where the requested value is absent if relevant."

            misconception = "possible_array_or_search_logic_error"

            confidence = 0.55

            next_step = "Trace the first failing input and compare each decision with the expected behavior."

        else:

            message = "At least one test case produced an unexpected result. The test proves a mismatch, but more code-level evidence is needed to identify the exact cause."

            misconception = "needs_diagnosis"

            confidence = 0.4

            next_step = "Reproduce the first failing case and inspect the code path that produces its output."



    else:

        message = "The submission was marked unsuccessful, but detailed execution results were not supplied. I cannot reliably diagnose the cause yet."

        diagnosis_type = "insufficient_evidence"

        evidence = "No detailed failing test result or recognized error was supplied."

        next_step = "Send the complete response from /api/execute, including status and results, to /api/feedback."



    response = {

        "question_id": attempt.question_id,

        "passed": attempt.passed,

        "feedback": message,

        "diagnosis_type": diagnosis_type,

        "candidate_misconception": misconception,

        "confidence": confidence,

        "confidence_label": "high" if confidence >= 0.8 else "medium" if confidence >= 0.55 else "low",

        "evidence_status": evidence_status,

        "next_step": next_step,

        "progressive_hints": _progressive_hints(question, 3),

    }

    if evidence is not None:

        response["diagnostic_evidence"] = evidence

    if first_failing_case is not None:

        response["first_failing_case"] = first_failing_case

    if code_diagnosis is not None:

        response["code_diagnosis"] = code_diagnosis

    return response
@app.post("/api/feedback")
async def get_feedback(
    attempt: AttemptIn,
    current_user: dict = Depends(get_current_user),
):
    attempt = attempt.model_copy(
        update={"learner_id": str(current_user["id"])}
    )

    question = next(
        (q for q in QUESTIONS if q["id"] == attempt.question_id),
        None,
    )

    if not question:

        raise HTTPException(status_code=404, detail="Question not found")



    # Retrieve learner history

    profile = learner_store.profile(attempt.learner_id)



    # Existing rule-based diagnosis as fallback

    response = _get_rule_based_feedback(attempt, question)



    if not attempt.passed:

        question_context = {

            key: value

            for key, value in question.items()

            if key not in {"test_cases", "starter_code"}

        }



        try:

            ai_result = await analyze_submission(

                question=json.dumps(question_context, ensure_ascii=False),

                code=attempt.code,

                execution_results=attempt.results,

                learner_profile=profile,

            )



            response.update({

                "feedback": ai_result["diagnosis"],

                "candidate_misconception": ai_result["misconception"],

                "confidence": ai_result["confidence"],

                "confidence_label": (

                    "high" if ai_result["confidence"] >= 0.8

                    else "medium" if ai_result["confidence"] >= 0.55

                    else "low"

                ),

                "diagnostic_evidence": ai_result["evidence"],

                "explanation": ai_result["explanation"],

                "next_step": ai_result["next_step"],

                "ai_hint": ai_result["hint"],

                "complexity": ai_result["complexity"],

                "diagnosis_source": os.getenv("AI_PROVIDER", "gemini").strip().lower(),

                "ai_status": "success",

            })



        except Exception:

            logger.exception("AI diagnosis failed")



            response["diagnosis_source"] = "rule_based_fallback"

            response["ai_status"] = "unavailable"



    else:

        response["diagnosis_source"] = "execution_feedback"

        response["ai_status"] = "not_needed"



    # Save learning metadata

    try:

        learner_store.record_attempt(

            learner_id=attempt.learner_id,

            question_id=attempt.question_id,

            passed=attempt.passed,

            diagnosis_type=response.get("diagnosis_type", "unknown"),

            misconception=response.get("candidate_misconception"),

            confidence=response.get("confidence", 0.2),

            evidence_status=response.get(

                "evidence_status",

                "insufficient_execution_evidence",

            ),

            concepts=question.get("concepts", []),

        )

    except Exception:

        logger.exception("Learner history could not be saved")



    return response





# --------------------------------------------------

# Adaptive recommendations

# --------------------------------------------------



@app.post("/api/recommend")

def recommend(

    attempt: AttemptIn,

    current_user: dict = Depends(get_current_user),

):

    attempt = attempt.model_copy(

        update={"learner_id": str(current_user["id"])}

    )

    current = next(

        (q for q in QUESTIONS if q["id"] == attempt.question_id),

        None,

    )



    if not current:

        raise HTTPException(status_code=404, detail="Question not found")



    mastery = attempt.learner_mastery



    candidates = [

        q for q in QUESTIONS

        if q["id"] != current["id"]

    ]



    def score(question):

        overlap = len(

            set(question.get("concepts", []))

            & set(current.get("concepts", []))

        )



        weak = sum(

            1.0 - min(1.0, max(0.0, float(mastery.get(concept, 0.5))))

            for concept in question.get("concepts", [])

        )



        difficulty_levels = {

            "Easy": 1,

            "Medium": 2,

            "Hard": 3,

        }



        difficulty = difficulty_levels.get(

            question.get("difficulty", "Easy"),

            1,

        )



        target_difficulty = 1 if attempt.passed else 2



        return (

            overlap * 0.5

            + weak * 0.25

            - abs(difficulty - target_difficulty) * 0.1

        )



    ranked = sorted(candidates, key=score, reverse=True)



    if not ranked:

        return {

            "recommendation": None,

            "reason": "No other questions available.",

        }



    best = ranked[0]



    return {

        "recommendation": {

            key: best[key]

            for key in (

                "id",

                "title",

                "topic",

                "difficulty",

                "concepts",

            )

            if key in best

        },

        "reason": (

            "Baseline heuristic: balances concept overlap, estimated "

            "mastery gaps, and difficulty."

        ),

        "research_status": "baseline_heuristic_not_validated",

    }
@app.get("/api/learners/me/profile")
def get_my_learner_profile(
    current_user: dict = Depends(get_current_user),
):
    learner_id = str(current_user["id"])
    return learner_store.profile(learner_id)