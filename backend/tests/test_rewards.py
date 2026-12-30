"""Reward engine: unit tests on rewards.split, independent of the API."""
import pytest

import rewards

RULES = {"platform": 10, "ai_reserve": 5, "expert": 30, "equal": 40}


def by_label(lines):
    return {(l["label"], l["user_id"]): l["amount"] for l in lines}


@pytest.mark.unit
def test_handout_example_pays_exact_demo_figures():
    lines = rewards.split(100000, RULES, [2], {4: 0.5, 5: 0.3, 6: 0.2})
    got = by_label(lines)
    assert got[("Platform fee", None)] == 10000
    assert got[("AI compute reserve", None)] == 5000
    assert got[("Expert", 2)] == 25500
    assert got[("Student", 4)] == 25783
    assert got[("Student", 5)] == 18643
    assert got[("Student", 6)] == 15074   # rounding remainder lands on the smallest share


@pytest.mark.unit
@pytest.mark.parametrize("amount", [1, 999, 12000, 50000, 100000, 150001, 9999999])
def test_total_paid_always_equals_budget(amount):
    lines = rewards.split(amount, RULES, [2], {4: 0.45, 5: 0.35, 6: 0.2})
    assert sum(l["amount"] for l in lines) == amount
    assert all(l["amount"] >= 0 for l in lines)


@pytest.mark.unit
def test_every_line_explains_itself():
    lines = rewards.split(100000, RULES, [2], {4: 0.5, 5: 0.5})
    assert all(l["explanation"] for l in lines)
    student = next(l for l in lines if l["user_id"] == 4)
    assert "equal share" in student["explanation"] and "blind review weight" in student["explanation"]


@pytest.mark.unit
def test_ai_reserve_is_not_a_person():
    lines = rewards.split(100000, RULES, [2], {4: 1.0})
    ai = next(l for l in lines if l["label"] == "AI compute reserve")
    assert ai["user_id"] is None and "AI does not earn" in ai["explanation"]


@pytest.mark.unit
def test_higher_review_weight_earns_more():
    lines = rewards.split(100000, RULES, [2], {4: 0.7, 5: 0.3})
    amounts = {l["user_id"]: l["amount"] for l in lines if l["label"] == "Student"}
    assert amounts[4] > amounts[5]


@pytest.mark.unit
def test_no_expert_moves_expert_share_to_students():
    with_expert = rewards.split(100000, RULES, [2], {4: 1.0})
    without = rewards.split(100000, RULES, [], {4: 1.0})
    student = lambda ls: next(l["amount"] for l in ls if l["user_id"] == 4)
    assert student(without) > student(with_expert)


@pytest.mark.unit
def test_inr_uses_indian_grouping():
    assert rewards.inr(100000) == "₹1,00,000"
    assert rewards.inr(25783) == "₹25,783"
