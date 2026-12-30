"""The handout's corner cases, each checked through the API with its ledger evidence."""
import base64

import pytest

import ledger
import main
from conftest import start_project_one
from helpers import WORK, accept_sprint, contribute, run_sprint_to_review

pytestmark = pytest.mark.integration


def ledger_types(pid):
    return [e["type"] for e in ledger.entries(pid)]


def submitted(api):
    _, m1 = start_project_one(api)
    for who in WORK:
        api.ok(contribute(api, who))
    api.ok(api.post("gowri", f"/api/milestones/{m1['id']}/submit", {"metrics": {}}))
    return m1["id"]


def test_participant_under_18_needs_guardian_consent_for_a_paid_project(api):
    api.ok(api.post("admin", f"/api/admin/users/{api.uid('sneha')}/verify"))      # identity checked, age 17
    blocked = api.post("sneha", "/api/projects/1/apply")
    assert blocked.status_code == 403 and "guardian" in blocked.text.lower()
    api.ok(api.post("admin", f"/api/admin/users/{api.uid('sneha')}/guardian"))
    api.ok(api.post("sneha", "/api/projects/1/apply"))
    assert "GUARDIAN_CONSENT" in ledger_types(0)


def test_rejection_must_name_a_failed_target(api):
    mid = submitted(api)
    r = api.post("priya", f"/api/milestones/{mid}/decision", {"action": "reject", "criterion": "", "reason": "Not good"})
    assert r.status_code == 400


def test_unfair_rejection_can_be_disputed_and_settled_from_ledger_evidence(api):
    _, mid = run_sprint_to_review(api)
    api.ok(api.post("priya", f"/api/milestones/{mid}/decision",
                    {"action": "reject", "criterion": "Accuracy ≥ 85%", "reason": "Accuracy measured on the wrong split"}))
    did = api.ok(api.post("gowri", f"/api/milestones/{mid}/dispute", {"reason": "The split was the agreed held-out set."}))["id"]
    out = api.ok(api.post("admin", f"/api/disputes/{did}/decide", {"pct": 60, "note": "Target met on the agreed split"}))
    students_and_expert = sum(l["amount"] for l in out["payouts"] if l["label"] in ("Student", "Expert"))
    assert 0 < students_and_expert < 85000                      # paid in part, the rest returned to the sponsor
    types = ledger_types(1)
    assert {"REJECTED", "DISPUTE_OPENED", "SETTLED_BY_ADMIN"} <= set(types)


def test_silent_sponsor_cannot_be_skipped_before_the_window_ends(api):
    mid = submitted(api)
    early = api.post("gowri", f"/api/milestones/{mid}/auto-accept", {})
    assert early.status_code in (400, 409)


def test_admin_fast_forward_auto_accepts_a_reviewed_sprint_in_demo_mode(api):
    _, mid = run_sprint_to_review(api)
    api.ok(api.post("admin", f"/api/milestones/{mid}/auto-accept", {"fast_forward": True}))
    assert main.get_milestone(mid)["status"] == "accepted"
    assert "AUTO_ACCEPTED" in ledger_types(1)


def test_research_that_fails_is_still_paid_in_an_exploration_sprint(api):
    sc = api.ok(api.post("priya", "/api/projects/1/scope"))
    api.ok(api.post("priya", f"/api/projects/1/scope/{sc['id']}/approve"))
    m1 = api.ok(api.get("priya", "/api/projects/1"))["milestones"][0]
    api.ok(api.post("priya", f"/api/milestones/{m1['id']}/exploration", {"exploration": True}))   # chosen before work starts
    api.ok(api.post("priya", "/api/projects/1/match"))
    api.ok(api.post("priya", "/api/projects/1/team", {"user_ids": [api.uid(n) for n in ("meera", "gowri", "ananya", "rahul")]}))
    for n in ("gowri", "ananya", "rahul"):
        api.ok(api.post("meera", f"/api/projects/1/members/{api.uid(n)}/expert-review", {"decision": "approve"}))
    api.ok(api.post("priya", "/api/demo/accept-all/1"))
    api.ok(api.post("priya", f"/api/milestones/{m1['id']}/start"))
    api.ok(contribute(api, "gowri", "Tried three lighting corrections; none reached 85% accuracy. Method, data and results documented."))
    note = "Accuracy stayed at 71% across three approaches; documented why and what to try next."
    api.ok(api.post("gowri", f"/api/milestones/{m1['id']}/submit", {"metrics": {}, "negative": True, "note": note}))
    r = api.post("priya", f"/api/milestones/{m1['id']}/decision", {"action": "reject", "criterion": "Accuracy ≥ 85%",
                                                                  "reason": "Missed accuracy"})
    assert r.status_code == 400, "a documented negative result cannot be rejected for missing the target"


def test_leaving_midway_keeps_credit_for_accepted_work_and_removes_access(api):
    accept_sprint(api)
    before = api.ok(api.get("rahul", "/api/me/credits"))
    api.ok(api.post("rahul", "/api/projects/1/charter/exit"))
    after = api.ok(api.get("rahul", "/api/me/credits"))
    assert after == before or after.get("total") == before.get("total")
    assert api.ok(api.get("rahul", "/api/projects/1"))["brief"] is None
    assert "MEMBER_EXITED" in ledger_types(1)


def test_paid_project_turned_unpaid_refunds_locked_escrow_and_needs_re_acceptance(api):
    _, m1 = start_project_one(api)
    api.ok(api.post("priya", "/api/projects/1/charter", {"engagement": "knowledge"}))
    assert main.get_milestone(m1["id"])["escrow"] != "locked"
    assert "ESCROW_REFUNDED" in ledger_types(1)
    assert api.ok(api.get("gowri", "/api/projects/1"))["brief"] is None      # must accept the new version first


def test_unpaid_project_requires_acknowledging_there_is_no_payment(api):
    r = api.post("gowri", "/api/projects/2/charter/accept", {"engagement_ack": False})
    assert r.status_code in (400, 403)


def test_copied_work_found_later_freezes_then_claws_back_credit_and_pay(api):
    _, mid, _ = accept_sprint(api)
    cid = main.row("SELECT id FROM contributions WHERE milestone_id=? AND owner_id=?", (mid, api.uid("gowri")))["id"]
    did = api.ok(api.post("meera", f"/api/contributions/{cid}/challenge", {"reason": "Matches a published thesis"}))["id"]
    api.ok(api.post("admin", f"/api/disputes/{did}/credit-decision", {"outcome": "revoke", "note": "Confirmed copied"}))
    clawed = main.row("SELECT SUM(amount) s FROM payouts WHERE milestone_id=? AND user_id=?", (mid, api.uid("gowri")))["s"]
    assert clawed == 0
    assert {"CREDIT_FROZEN", "CREDIT_REVOKED"} <= set(ledger_types(1))
    assert ledger.verify(1)["ok"]


def test_copied_submission_is_flagged_and_blocks_submit(api):
    _, m1 = start_project_one(api)
    api.ok(api.post("priya", "/api/demo/sample-work/1"))
    flagged = main.rows("SELECT id FROM contributions WHERE milestone_id=? AND sim_status='flagged'", (m1["id"],))
    assert flagged
    assert api.post("gowri", f"/api/milestones/{m1['id']}/submit", {"metrics": {}}).status_code == 409


def test_undeclared_ai_use_is_refused(api):
    start_project_one(api)
    r = api.post("gowri", "/api/projects/1/contributions", {"title": "x", "content": "y", "human_pct": 100, "ai_declared": False})
    assert r.status_code == 400


def test_resume_upload_reads_skills_from_a_pdf(api):
    path = main.os.path.join(main.os.path.dirname(__file__), "fixtures", "resume.pdf")
    if not main.os.path.exists(path):
        pytest.skip("no fixture resume")
    data = base64.b64encode(open(path, "rb").read()).decode()
    api.ok(api.c.put("/api/me/resume", headers=api.h("rohan"), json={"name": "resume.pdf", "type": "application/pdf", "data": data}))
    profile = api.ok(api.get("rohan", "/api/me/resume"))["profile"]
    assert {"pytorch", "python"} <= set(profile["skills"])


def test_watermarked_deliverable_pdf_downloads_for_the_sponsor(api):
    _, mid = run_sprint_to_review(api)
    r = api.get("priya", f"/api/milestones/{mid}/deliverable.pdf")
    assert r.status_code == 200 and r.content[:4] == b"%PDF"


@pytest.mark.parametrize("who", ["priya", "meera", "gowri", "admin"])
def test_every_role_has_a_working_dashboard(api, who):
    assert api.get(who, "/api/dashboard").status_code == 200
