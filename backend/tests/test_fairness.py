"""Fixes for problems people report on other research and freelance platforms.

1. Hidden fees: the sponsor and team see the exact split of a sprint before money is locked.
2. Work thrown away on a scope change: cancelling a sprint after work was submitted pays a kill fee.
3. Unequal effort in student teams: students rate each other's share; the expert sees the summary.
4. Fake offers: anyone can check a project offer publicly before joining.
"""
import pytest

from conftest import start_project_one
from helpers import contribute, run_sprint_to_review


def first_sprint(api):
    return api.ok(api.get("priya", "/api/projects/1"))["milestones"][0]


# ---------- 1. Fee breakdown before funding ----------

def test_quote_shows_every_rupee_before_funding(api):
    project, m1 = start_project_one(api)
    m2 = project["milestones"][1]  # not funded yet
    q = api.ok(api.get("priya", f"/api/milestones/{m2['id']}/quote"))
    assert q["amount"] == m2["amount"]
    assert sum(line["amount"] for line in q["lines"]) == m2["amount"]
    labels = [line["label"] for line in q["lines"]]
    assert labels[:2] == ["Platform fee", "AI compute reserve"]
    assert "Expert lead" in labels and "Student pool" in labels
    assert q["kill_fee_pct"] == 50
    assert q["acceptance_window_hours"] == 72
    # Students on the team can see the same numbers.
    assert api.ok(api.get("gowri", f"/api/milestones/{m2['id']}/quote"))["lines"] == q["lines"]


def test_quote_is_private_to_the_project(api):
    start_project_one(api)
    assert api.get("rohan", f"/api/milestones/{first_sprint(api)['id']}/quote").status_code == 403


# ---------- 2. Kill fee on cancellation ----------

def test_cancel_after_work_pays_kill_fee_and_refunds_the_rest(api):
    project, mid = run_sprint_to_review(api)
    amount = first_sprint(api)["amount"]
    r = api.ok(api.post("priya", f"/api/milestones/{mid}/cancel", {"reason": "Our product direction changed this month."}))
    assert r["kill_fee"] == amount // 2
    assert r["refunded"] == amount - amount // 2
    pays = api.ok(api.get("gowri", f"/api/milestones/{mid}/payouts"))
    paid_people = {p["user_id"] for p in pays if p["user_id"]}
    assert {api.uid(n) for n in ("gowri", "ananya", "rahul", "meera")} <= paid_people
    assert sum(p["amount"] for p in pays) == amount // 2
    m = first_sprint(api)
    assert m["status"] == "cancelled" and m["escrow"] == "released"
    ledger = api.ok(api.get("priya", "/api/projects/1/ledger"))
    events = [e["type"] for e in ledger["entries"]]
    assert "SPRINT_CANCELLED" in events and "ESCROW_REFUNDED" in events
    assert api.ok(api.get("priya", "/api/projects/1/ledger/verify"))["ok"]


def test_cancel_before_any_work_refunds_everything(api):
    start_project_one(api)
    m = first_sprint(api)
    r = api.ok(api.post("priya", f"/api/milestones/{m['id']}/cancel", {"reason": "Funding was approved by mistake."}))
    assert r["kill_fee"] == 0 and r["refunded"] == m["amount"]


def test_only_the_sponsor_can_cancel_and_must_say_why(api):
    start_project_one(api)
    mid = first_sprint(api)["id"]
    assert api.post("gowri", f"/api/milestones/{mid}/cancel", {"reason": "I want to stop this sprint now."}).status_code == 403
    assert api.post("priya", f"/api/milestones/{mid}/cancel", {"reason": "no"}).status_code == 422


def test_cancelled_sprint_cannot_be_cancelled_twice_and_next_sprint_can_start(api):
    project, m1 = start_project_one(api)
    api.ok(api.post("priya", f"/api/milestones/{m1['id']}/cancel", {"reason": "Scope moved to the second sprint."}))
    assert api.post("priya", f"/api/milestones/{m1['id']}/cancel", {"reason": "Scope moved to the second sprint."}).status_code == 409
    api.ok(api.post("priya", f"/api/milestones/{project['milestones'][1]['id']}/start"))


def test_switching_to_unpaid_cannot_take_back_money_for_submitted_work(api):
    start_project_one(api)
    api.ok(contribute(api, "gowri"))
    r = api.post("priya", "/api/projects/1/charter", {"engagement": "knowledge"})
    assert r.status_code == 409
    assert "cancel" in r.json()["detail"].lower()


# ---------- 3. Peer ratings ----------

def peer(api, who, shares):
    mid = first_sprint(api)["id"]
    return api.post(who, f"/api/milestones/{mid}/peer-ratings", {"shares": {api.uid(k): v for k, v in shares.items()}})


def test_peer_ratings_summary_for_the_expert_only(api):
    start_project_one(api)
    for who in ("gowri", "ananya", "rahul"):
        api.ok(contribute(api, who))
    api.ok(peer(api, "gowri", {"ananya": 70, "rahul": 30}))
    api.ok(peer(api, "ananya", {"gowri": 80, "rahul": 20}))
    api.ok(peer(api, "rahul", {"gowri": 60, "ananya": 40}))
    mid = first_sprint(api)["id"]
    s = api.ok(api.get("meera", f"/api/milestones/{mid}/peer-ratings"))
    by = {x["user_id"]: x for x in s["students"]}
    assert by[api.uid("gowri")]["average_share"] == 70
    assert by[api.uid("rahul")]["average_share"] == 25
    assert by[api.uid("rahul")]["raters"] == 2
    assert s["missing"] == []
    # The expert reviews blind, so the flag uses the same display name as the summary.
    assert len(s["flags"]) == 1 and by[api.uid("rahul")]["name"] in s["flags"][0]
    # No individual ratings are exposed, even to the expert.
    assert "ratings" not in str(s).lower().replace("peer-ratings", "")
    # Students only learn whether they have rated, never what others said.
    mine = api.ok(api.get("gowri", f"/api/milestones/{mid}/peer-ratings"))
    assert mine == {"submitted": True, "missing_count": 0}
    assert api.get("priya", f"/api/milestones/{mid}/peer-ratings").status_code == 403


def test_peer_ratings_must_cover_teammates_and_add_to_100(api):
    start_project_one(api)
    assert peer(api, "gowri", {"ananya": 70, "rahul": 20}).status_code == 400
    assert peer(api, "gowri", {"gowri": 50, "ananya": 50}).status_code == 400
    assert peer(api, "gowri", {"ananya": 100}).status_code == 400
    assert peer(api, "rohan", {"ananya": 50, "rahul": 50}).status_code == 403


def test_peer_ratings_can_be_changed_until_review_then_close(api):
    project, mid = run_sprint_to_review(api)
    r = api.post("gowri", f"/api/milestones/{mid}/peer-ratings",
                 {"shares": {api.uid("ananya"): 50, api.uid("rahul"): 50}})
    assert r.status_code == 409


def test_peer_rating_values_are_not_written_to_the_ledger(api):
    start_project_one(api)
    api.ok(peer(api, "gowri", {"ananya": 73, "rahul": 27}))
    entries = api.ok(api.get("admin", "/api/projects/1/ledger"))["entries"]
    rated = [e for e in entries if e["type"] == "PEER_RATED"]
    assert rated and all("73" not in e["text"] and "27" not in e["text"] for e in rated)


# ---------- 4. Public offer check ----------

def test_offer_check_is_public_and_shows_escrow(client, api):
    start_project_one(api)
    r = client.get("/api/public/offers/1")
    assert r.status_code == 200
    o = r.json()
    assert o["exists"] and o["sponsor_verified"]
    assert o["escrow_locked"] == first_sprint(api)["amount"]
    assert o["ledger_ok"] is True
    assert "brief" not in o and "brief_hash" not in o
    assert any("never" in rule.lower() and "fee" in rule.lower() for rule in o["rules"])


def test_offer_check_flags_unfunded_paid_offers_and_unknown_ids(client):
    o = client.get("/api/public/offers/1").json()
    assert o["escrow_locked"] == 0
    assert any("no money" in f.lower() for f in o["warnings"])
    missing = client.get("/api/public/offers/9999").json()
    assert missing["exists"] is False and missing["warnings"]


def test_invite_lookup_names_the_project_for_the_offer_check(client, api):
    inv = api.ok(api.post("priya", "/api/invites", {"role": "student", "project_id": 1}))
    info = client.get(f"/api/invites/{inv['token']}").json()
    assert info["project_id"] == 1
