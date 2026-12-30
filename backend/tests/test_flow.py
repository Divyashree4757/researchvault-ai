"""The required demo story end to end: POST -> SCOPE -> MATCH -> JOIN -> FUND -> WORK -> ACCEPT -> VERIFY."""
import pytest

import main
from conftest import start_project_one
from helpers import accept_sprint, contribute, run_sprint_to_review

pytestmark = pytest.mark.integration


def test_sponsor_can_post_a_project_with_public_summary_and_sealed_brief(api):
    r = api.ok(api.post("priya", "/api/projects", {
        "title": "Edge screening pilot", "summary": "Public summary", "brief": "CONFIDENTIAL: hospital data access plan",
        "model": "funded", "budget": 50000, "targets": ["Accuracy ≥ 85%"], "skills": ["python"]}))
    pid = r["id"]
    seen_by_student = api.ok(api.get("rohan", f"/api/projects/{pid}"))
    assert seen_by_student["summary"] == "Public summary"
    assert seen_by_student["brief"] is None and len(seen_by_student["brief_hash"]) == 64


def test_matching_blocks_the_declared_conflict_of_interest(api):
    sc = api.ok(api.post("priya", "/api/projects/1/scope"))
    api.ok(api.post("priya", f"/api/projects/1/scope/{sc['id']}/approve"))
    api.ok(api.post("priya", "/api/projects/1/match"))
    r = api.post("priya", "/api/projects/1/team", {"user_ids": [api.uid("vikram"), api.uid("gowri")]})
    assert r.status_code >= 400, "a blocked conflict of interest must not be selectable"


def test_brief_opens_only_after_selection_and_charter_acceptance(api):
    assert api.ok(api.get("gowri", "/api/projects/1"))["brief"] is None
    start_project_one(api)
    assert api.ok(api.get("gowri", "/api/projects/1"))["brief"]
    assert api.ok(api.get("rohan", "/api/projects/1"))["brief"] is None       # applicant who was not selected
    assert api.ok(api.get("admin", "/api/projects/1"))["brief"] is None       # even the admin sees only the hash


def test_full_sprint_pays_exact_explained_amounts_and_issues_verifiable_credentials(api):
    _, mid, result = accept_sprint(api)
    paid = {(l["label"], l["user_id"]): l["amount"] for l in result["payouts"]}
    assert paid[("Expert", api.uid("meera"))] == 25500
    assert paid[("Student", api.uid("gowri"))] == 25783
    assert paid[("Student", api.uid("ananya"))] == 18643
    assert paid[("Student", api.uid("rahul"))] == 15074
    assert sum(paid.values()) == 100000

    passport = api.ok(api.get("gowri", f"/api/passport/{api.uid('gowri')}"))
    cred = next(c for c in passport["credentials"] if c["milestone_id"] == mid)
    check = api.c.get(f"/api/verify/{cred['cred_hash']}")          # public: no login, like a phone scanning the QR
    assert check.status_code == 200
    assert check.json()["verified"] is True and check.json()["signature_valid"] is True

    assert api.ok(api.get("priya", "/api/projects/1/ledger/verify"))["ok"] is True


def test_results_are_collected_from_contributions_and_fill_the_submission(api):
    _, m1 = start_project_one(api)
    for who in ("gowri", "ananya"):
        api.ok(contribute(api, who))
    ev = api.ok(api.get("gowri", f"/api/milestones/{m1['id']}/evidence"))
    assert ev["evidence"]["Accuracy ≥ 85%"]["value"] == "87.4%"
    assert ev["missing"] == []
    api.ok(api.post("gowri", f"/api/milestones/{m1['id']}/submit", {"metrics": {}}))
    assert main.get_milestone(m1["id"])["metrics"]["Inference ≤ 2 s"] == "1.4 s"


def test_names_stay_hidden_from_the_expert_until_fair_swap(api):
    project, mid = run_sprint_to_review(api)
    ws = api.ok(api.get("meera", "/api/projects/1/workspace"))
    owners = {c.get("owner") or c.get("by") or c.get("alias") for c in ws["contributions"]}
    assert not ({"Gowri", "Ananya", "Rahul"} & owners), owners
