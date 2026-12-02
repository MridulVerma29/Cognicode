# Cognicode Research Plan

## Working title
Cognicode: A Knowledge-Graph-Guided Adaptive Programming Tutor with Verified AI Feedback

## Research question
Can execution-grounded feedback verification and misconception-aware recommendations improve feedback correctness and next-problem selection compared with simpler tutoring baselines?

## Proposed system
1. A programming exercise bank annotated with concepts, prerequisites, difficulty and test cases.
2. A learner model tracking attempts, outcomes and concept-level mastery.
3. A concept graph representing prerequisite relationships.
4. A feedback verifier that compares an explanation with compiler/test evidence.
5. A recommendation engine that prioritizes weak prerequisite concepts.
6. A dashboard showing progress and why a problem was recommended.

## Baselines to compare
- A: Static/difficulty-based recommendations.
- B: Skill-rating-based adaptive recommendations.
- C: Generative-AI feedback and recommendations.
- D: Cognicode: evidence-grounded feedback + misconception-aware recommendations.

## Suggested metrics
- Feedback correctness: proportion of feedback claims supported by execution evidence.
- Recommendation relevance: expert-judged or rubric-based relevance of the next exercise.
- Misconception identification: precision, recall and F1 against manually labeled submissions.
- Learning outcome: pre-test to post-test score change.
- Safety: rate of unsupported feedback claims and incorrect recommendations.
- Efficiency: response latency and cost per submission if an LLM is integrated.

## Study design notes
Use the same question bank and comparable initial skill levels for each baseline. Record all model versions, prompts, parameters and test cases. If human participants are involved, obtain appropriate institutional approval and informed consent. Do not claim causal learning gains from a small uncontrolled demo.

## Attribution
The project is inspired by the published ADVENTURE research by Na Nongkhai, Wang, Wynn and Mendori. Cognicode is a separate proposed implementation and extension. Do not present the original paper's results as Cognicode results.
