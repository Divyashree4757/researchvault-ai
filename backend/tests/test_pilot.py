"""Build A, pilot readiness: invite links, invite-only sign-up, password-reset links, clean start, pilot analytics."""
import pytest

import ledger
import main
from helpers import accept_sprint

pytestmark = pytest.mark.integration


def invite(api, who, **body):
    r = api.post(who, "/api/invites", body)
    return r


def join(client, token, email, name="New Person", password="longpassword1"):
    return client.post("/api/signup", json={"name": name, "email": email, "password": password, "role": "student",
                                            "invite": token})


# ---------- invite links ----------
def test_admin_invite_gives_the_role_and_is_single_use(api, client):
    r = api.ok(invite(api, "admin", role="expert", email="new.expert@lab.example"))
    assert r["link"].endswith(r["token"]) and r["expires_at"]
    info = client.get(f"/api/invites/{r['token']}").json()
    assert info["role"] == "expert" and info["valid"] is True
    made = client.post("/api/signup", json={"name": "Dr. New", "email": "new.expert@lab.example", "password": "longpassword1",
                                            "role": "student", "invite": r["token"]})
    assert made.status_code == 200 and made.json()["user"]["role"] == "expert"   # the invite decides the role
    assert made.json()["user"]["verify_level"] >= 1                              # the inviter vouched for them
    again = join(client, r["token"], "someone.else@lab.example")
    assert again.status_code == 410


def test_invite_for_a_named_email_only_works_for_that_email(api, client):
    r = api.ok(invite(api, "admin", role="student", email="asha@college.example"))
    assert join(client, r["token"], "other@college.example").status_code == 403
    assert join(client, r["token"], "Asha@College.example").status_code == 200


def test_expired_invite_is_refused(api, client):
    r = api.ok(invite(api, "admin", role="student"))
    main.run("UPDATE invites SET expires_at='2000-01-01 00:00:00'")
    assert join(client, r["token"], "late@college.example").status_code == 410
    assert client.get(f"/api/invites/{r['token']}").json()["valid"] is False


def test_sponsor_invites_students_to_their_own_project_and_they_arrive_as_applicants(api, client):
    r = api.ok(invite(api, "priya", role="student", project_id=1))
    made = api.ok(join(client, r["token"], "invited@college.example"))
    m = main.row("SELECT status FROM members WHERE project_id=1 AND user_id=?", (made["user"]["id"],))
    assert m and m["status"] == "applied"


@pytest.mark.parametrize("who,body", [
    ("priya", {"role": "sponsor"}),                    # sponsors invite only students and experts
    ("priya", {"role": "student", "project_id": 3}),  # and only to their own projects
    ("gowri", {"role": "student"}),                   # students cannot invite
    ("admin", {"role": "admin"}),                     # nobody can create an admin by invite
])
def test_invite_permissions(api, who, body):
    assert invite(api, who, **body).status_code in (400, 403)


def test_invite_only_mode_refuses_sign_up_without_an_invite(api, client, monkeypatch):
    monkeypatch.setattr(main, "INVITE_ONLY", True)
    r = client.post("/api/signup", json={"name": "X", "email": "x@college.example", "password": "longpassword1", "role": "student"})
    assert r.status_code == 403
    ok = api.ok(invite(api, "admin", role="student"))
    assert join(client, ok["token"], "x@college.example").status_code == 200


def test_invite_tokens_are_never_written_to_the_ledger(api, client):
    r = api.ok(invite(api, "admin", role="student"))
    join(client, r["token"], "trace@college.example")
    assert not any(r["token"] in e["payload"] for e in main.rows("SELECT payload FROM ledger"))
    types = {e["type"] for e in ledger.entries(0)}
    assert {"INVITE_CREATED", "INVITE_USED"} <= types


# ---------- password reset links ----------
def test_reset_link_sets_a_new_password_and_ends_old_sessions(api, client):
    old = api.h("rahul")
    assert client.get("/api/me", headers=old).status_code == 200
    link = api.ok(api.post("admin", f"/api/admin/users/{api.uid('rahul')}/reset-link"))
    assert client.post("/api/password-reset", json={"token": link["token"], "password": "short"}).status_code == 400
    assert client.post("/api/password-reset", json={"token": link["token"], "password": "brand-new-pass"}).status_code == 200
    assert client.get("/api/me", headers=old).status_code == 401                      # old session ended
    main.LOGIN_FAILURES.clear()
    assert client.post("/api/login/password", json={"email": "rahul@college.example", "password": "brand-new-pass"}).status_code == 200
    assert client.post("/api/password-reset", json={"token": link["token"], "password": "another-pass1"}).status_code == 410


def test_only_admins_issue_reset_links(api):
    assert api.post("priya", f"/api/admin/users/{api.uid('rahul')}/reset-link").status_code == 403


# ---------- clean start ----------
def test_clean_start_has_only_an_admin_and_a_one_time_setup_link():
    out = main.bootstrap_clean(admin_email="founder@researchvault.example")
    users = main.rows("SELECT email, role FROM users")
    assert users == [{"email": "founder@researchvault.example", "role": "admin"}]
    assert not main.rows("SELECT id FROM projects")
    assert out["setup_link"] and "/reset/" in out["setup_link"]


# ---------- analytics ----------
def test_pilot_analytics_counts_real_activity(api):
    before = api.ok(api.get("admin", "/api/admin/analytics"))
    accept_sprint(api)
    after = api.ok(api.get("admin", "/api/admin/analytics"))
    assert after["milestones_accepted"] == before["milestones_accepted"] + 1
    assert after["money_released"] == before["money_released"] + 85000      # students and expert, not fees
    assert after["users"]["student"] >= 3 and len(after["weeks"]) == 8


def test_only_admins_see_analytics(api):
    assert api.get("priya", "/api/admin/analytics").status_code == 403
