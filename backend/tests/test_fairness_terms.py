"""Charter limits that protect students, and checks on the expert's review before it counts.

- Embargo: a sponsor can delay publication, but never by more than 12 months.
- Minimum student share: students always get at least half of every sprint's money, and part of it equally.
- Review checks: weight given to someone with no work, contributors given nothing, scores that contradict the
  weights, weights far from what teammates report, or a large share to someone from the expert's own organisation
  must be confirmed by the expert and are recorded for the admin.
"""
import pytest

from conftest import start_project_one
from helpers import WORK, contribute


def charter_change(api, body):
    start_project_one(api)
    return api.post("priya", "/api/projects/1/charter", body)


def terms(api):
    return api.ok(api.get("priya", "/api/projects/1"))["charter"]["terms"]


# ---------- Embargo cap ----------

def test_embargo_can_change_up_to_12_months(api):
    r = api.ok(charter_change(api, {"embargo_months": 6}))
    assert any("Embargo: 3 → 6 months" in c for c in r["changes"])
    t = terms(api)
    assert t["embargo_months"] == 6 and "6-month embargo" in t["ip"]


@pytest.mark.parametrize("months", [13, 24, -1])
def test_embargo_over_12_months_is_refused(api, months):
    assert charter_change(api, {"embargo_months": months}).status_code == 422


# ---------- Minimum student share ----------

def test_sponsor_can_adjust_expert_share_within_the_student_minimum(api):
    api.ok(charter_change(api, {"expert_share": 20, "equal_share": 50}))
    t = terms(api)
    assert t["split"]["expert"] == 20 and t["split"]["equal"] == 50
    m2 = api.ok(api.get("priya", "/api/projects/1"))["milestones"][1]
    q = api.ok(api.get("priya", f"/api/milestones/{m2['id']}/quote"))
    expert = next(x for x in q["lines"] if x["label"] == "Expert lead")
    assert "20% role share" in expert["explanation"]
    assert q["student_minimum_pct"] == 50 and q["student_share_pct"] >= 50


def test_expert_share_that_leaves_students_under_half_is_refused(api):
    r = charter_change(api, {"expert_share": 45})
    assert r.status_code == 400
    assert "at least 50%" in r.json()["detail"]


def test_equal_part_has_a_floor(api):
    assert charter_change(api, {"equal_share": 10}).status_code == 422


def test_default_quote_states_the_guarantee(api):
    start_project_one(api)
    m2 = api.ok(api.get("priya", "/api/projects/1"))["milestones"][1]
    q = api.ok(api.get("priya", f"/api/milestones/{m2['id']}/quote"))
    assert q["student_share_pct"] == 59.5


# ---------- Review checks ----------

def submit(api, who=("gowri", "ananya", "rahul")):
    project, m1 = start_project_one(api)
    for w in who:
        api.ok(contribute(api, w))
    api.ok(api.post("gowri", f"/api/milestones/{m1['id']}/submit", {"metrics": {}}))
    return m1["id"]


def review(api, mid, weights, scores=None, confirm=False):
    w = {api.uid(k): v for k, v in weights.items()}
    s = {api.uid(k): v for k, v in (scores or {k: 8 for k in weights}).items()}
    return api.post("meera", f"/api/milestones/{mid}/review", {"weights": w, "scores": s, "confirm": confirm})


def test_weight_for_someone_with_no_work_needs_confirmation(api):
    mid = submit(api, ("gowri", "ananya"))
    r = review(api, mid, {"gowri": 50, "ananya": 30, "rahul": 20})
    assert r.status_code == 409
    d = r.json()["detail"]
    assert d["code"] == "review_checks"
    assert any("no contributions" in w for w in d["warnings"])
    assert "Rahul" not in str(d)  # the expert still sees aliases only
    ok = review(api, mid, {"gowri": 50, "ananya": 30, "rahul": 20}, confirm=True)
    assert ok.status_code == 200
    ledger = api.ok(api.get("admin", "/api/projects/1/ledger"))["entries"]
    assert any(e["type"] == "REVIEW_CHECKS_CONFIRMED" for e in ledger)


def test_contributor_given_nothing_is_flagged(api):
    mid = submit(api)
    r = review(api, mid, {"gowri": 70, "ananya": 30, "rahul": 0})
    assert r.status_code == 409
    assert any("0%" in w for w in r.json()["detail"]["warnings"])


def test_scores_that_contradict_weights_are_flagged(api):
    mid = submit(api)
    r = review(api, mid, {"gowri": 50, "ananya": 30, "rahul": 20}, {"gowri": 6, "ananya": 7, "rahul": 9.5})
    assert r.status_code == 409
    assert any("highest score" in w for w in r.json()["detail"]["warnings"])


def test_weights_far_from_peer_ratings_are_flagged(api):
    project, m1 = start_project_one(api)
    mid = m1["id"]
    for w in WORK:
        api.ok(contribute(api, w))
    for rater, shares in {"gowri": {"ananya": 20, "rahul": 80}, "ananya": {"gowri": 20, "rahul": 80},
                          "rahul": {"gowri": 50, "ananya": 50}}.items():
        api.ok(api.post(rater, f"/api/milestones/{mid}/peer-ratings",
                        {"shares": {api.uid(k): v for k, v in shares.items()}}))
    api.ok(api.post("gowri", f"/api/milestones/{mid}/submit", {"metrics": {}}))
    r = review(api, mid, {"gowri": 50, "ananya": 40, "rahul": 10})
    assert r.status_code == 409
    assert any("teammates" in w for w in r.json()["detail"]["warnings"])


def test_large_share_to_the_experts_own_organisation_is_flagged(api):
    import main
    main.run("UPDATE users SET org='Bangalore Eye Institute' WHERE lower(email)='gowri@college.example'")
    mid = submit(api)
    r = review(api, mid, {"gowri": 60, "ananya": 25, "rahul": 15})
    assert r.status_code == 409
    assert any("your own organisation" in w for w in r.json()["detail"]["warnings"])


def test_a_clean_review_needs_no_confirmation(api):
    mid = submit(api)
    assert review(api, mid, {"gowri": 50, "ananya": 30, "rahul": 20}, {"gowri": 9, "ananya": 8, "rahul": 7}).status_code == 200


# ---------- Admin view and demo of the review checks ----------

def test_admin_sees_reviews_recorded_despite_checks(api):
    mid = submit(api, ("gowri", "ananya"))
    api.ok(review(api, mid, {"gowri": 50, "ananya": 30, "rahul": 20}, confirm=True))
    got = api.ok(api.get("admin", "/api/admin/review-checks"))
    assert len(got) == 1
    item = got[0]
    assert item["project_id"] == 1 and item["expert"] == "Dr. Meera Rao"
    assert item["sprint"].startswith("Sprint 1") and any("no contributions" in w for w in item["warnings"])
    assert item["ledger_seq"] > 0
    assert api.get("meera", "/api/admin/review-checks").status_code == 403


def test_stress_test_shows_the_review_checks(api):
    r = api.ok(api.post("admin", "/api/stress/review_checks"))
    assert r["result"] == "CHECKS RAISED" and r["tone"] == "warn"
    text = " ".join(r["evidence"])
    assert "no contributions" in text and "own organisation" in text and "highest score" in text
    assert r["ledger"]
    # Repeatable, and the other sandbox tests still work afterwards.
    assert api.ok(api.post("admin", "/api/stress/review_checks"))["result"] == "CHECKS RAISED"
    assert api.ok(api.post("admin", "/api/stress/anti_collusion"))["result"] == "SUSPICIOUS PATTERN"
    assert any(x["sandbox"] for x in api.ok(api.get("admin", "/api/admin/review-checks")))
