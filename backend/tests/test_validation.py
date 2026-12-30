"""Input validation: values that used to cause negative payouts, 500 errors or cross-project reads."""
import base64

import pytest

import main
from conftest import start_project_one
from helpers import WORK, contribute

pytestmark = pytest.mark.integration


def submitted_sprint(api):
    _, m1 = start_project_one(api)
    for who in WORK:
        api.ok(contribute(api, who))
    api.ok(api.post("gowri", f"/api/milestones/{m1['id']}/submit", {"metrics": {}}))
    return m1["id"]


def test_negative_review_weights_are_refused(api):
    mid = submitted_sprint(api)
    weights = {api.uid("gowri"): 150, api.uid("ananya"): -50, api.uid("rahul"): 0}
    r = api.post("meera", f"/api/milestones/{mid}/review", {"weights": weights})
    assert r.status_code in (400, 422)


def test_review_scores_must_be_between_0_and_10_and_for_this_team(api):
    mid = submitted_sprint(api)
    weights = {api.uid("gowri"): 50, api.uid("ananya"): 30, api.uid("rahul"): 20}
    too_high = api.post("meera", f"/api/milestones/{mid}/review", {"weights": weights, "scores": {api.uid("gowri"): 1000}})
    outsider = api.post("meera", f"/api/milestones/{mid}/review", {"weights": weights, "scores": {api.uid("rohan"): 5}})
    assert too_high.status_code in (400, 422) and outsider.status_code in (400, 422)


@pytest.mark.parametrize("hours", [-1000, 0, 1000000000])
def test_acceptance_window_must_be_sensible(api, hours):
    r = api.post("priya", "/api/projects/1/charter", {"acceptance_window_hours": hours})
    assert r.status_code in (400, 422)
    assert api.get("priya", "/api/projects/1").status_code == 200


@pytest.mark.parametrize("budget", [-5, 10 ** 20])
def test_out_of_range_budget_is_refused_without_writing_anything(api, budget):
    versions = len(api.ok(api.get("priya", "/api/projects/1"))["charter_versions"])
    r = api.post("priya", "/api/projects/1/charter", {"budget": budget})
    assert r.status_code in (400, 422)
    assert len(api.ok(api.get("priya", "/api/projects/1"))["charter_versions"]) == versions
    assert api.post("priya", "/api/projects", {"title": "t", "summary": "s", "brief": "b", "budget": budget}).status_code in (400, 422)


def test_a_stale_scope_cannot_be_approved_after_work_started(api):
    old = api.ok(api.post("priya", "/api/projects/1/scope"))
    start_project_one(api)
    r = api.post("priya", f"/api/projects/1/scope/{old['id']}/approve")
    assert r.status_code == 409
    money = main.row("SELECT SUM(amount) s FROM milestones WHERE project_id=1")["s"]
    assert money == 150000


def test_simulate_cannot_read_another_projects_sprint(api):
    _, m1 = start_project_one(api)                      # Priya's project; Kavita sponsors project 3
    other = m1["id"]
    r = api.post("kavita", "/api/projects/3/simulate", {"milestone_id": other, "amount": 50000, "weights": {}})
    assert r.status_code in (400, 403, 404)


@pytest.mark.parametrize("payload", [{"file_b64": "abc", "file_name": "x.csv"},
                                     {"file_b64": base64.b64encode(b"%PDF-garbage").decode(), "file_name": "x.pdf"}])
def test_broken_leak_files_get_a_clear_error_not_a_crash(api, payload):
    r = api.post("admin", "/api/projects/3/leak-check", payload)
    assert r.status_code == 400


def test_email_with_spaces_or_capitals_cannot_create_a_second_identity(client):
    r = client.post("/api/signup", json={"name": "Copy", "email": "  GOWRI@college.example ", "password": "longenough1",
                                        "role": "student"})
    assert r.status_code == 409
