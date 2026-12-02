from app.main import _analyze_code_for_suspicious_patterns, _progressive_hints


def test_binary_search_midpoint_sign_hypothesis():
    result = _analyze_code_for_suspicious_patterns(
        "int mid = left - (right - left) / 2;", "binary search"
    )
    assert result is not None
    assert result["pattern"] == "suspicious_binary_search_midpoint"
    assert 0 < result["confidence"] < 1


def test_possible_loop_off_by_one():
    result = _analyze_code_for_suspicious_patterns(
        "for (int i = 0; i <= n; i++) { cout << a[i]; }", "array traversal"
    )
    assert result is not None
    assert result["pattern"] == "possible_zero_based_loop_off_by_one"


def test_linked_list_pointer_warning_is_hypothesis():
    result = _analyze_code_for_suspicious_patterns(
        "curr->next = prev; prev = curr; curr = curr->next;", "reverse linked list"
    )
    assert result is not None
    assert result["pattern"] == "possible_linked_list_next_pointer_lost"
    assert "hypothesis" in result["status"]


def test_hints_get_more_specific_by_level():
    question = {"title": "Binary Search", "topic": "Searching", "concepts": ["Binary Search"]}
    code = "int mid = left - (right - left) / 2;"
    first = _progressive_hints(question, 1, code)
    third = _progressive_hints(question, 3, code)
    assert len(first) == 1
    assert len(third) == 3
    assert "midpoint" in third[-1].lower() or "left +" in third[-1].lower()
