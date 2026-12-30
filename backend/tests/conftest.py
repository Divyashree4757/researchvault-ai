"""Shared test setup.

Every test runs against a throwaway SQLite database and a fixed test signing key, in demo mode, with the
hosted AI switched off so answers are deterministic. The database is re-seeded before each test.
"""
import os
import sys
import tempfile

import pytest

_TMP = tempfile.mkdtemp(prefix="rv-tests-")
os.environ["RV_DB_PATH"] = os.path.join(_TMP, "test.db")
os.environ["LEDGER_KEY"] = "11" * 32          # fixed Ed25519 seed for tests only
os.environ["RV_SECRET"] = "test-secret-" + "x" * 40
os.environ["DEMO_MODE"] = "1"
os.environ["GEMINI_API_KEY"] = ""
os.environ["RV_LIGHT_HASH_FOR_TESTS"] = "1"   # light Argon2id in tests only (see auth._argon_settings)

BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND)

import main  # noqa: E402
import seed  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

PASSWORD = "demo1234"
EMAILS = {
    "priya": "priya@netra.example",      # sponsor, Netra Health
    "meera": "meera@uni.example",        # expert
    "vikram": "vikram@uni.example",      # expert with a declared conflict of interest
    "gowri": "gowri@college.example",
    "ananya": "ananya@college.example",
    "rahul": "rahul@college.example",
    "rohan": "rohan@college.example",    # student who is not on the project team
    "admin": "admin@researchvault.example",
    "kavita": "kavita@eit.example",
    "sneha": "sneha@college.example",    # under 18
}


@pytest.fixture(autouse=True)
def fresh_db(request):
    """Reset to the seeded demo data before every API test (unit tests don't touch the database)."""
    if request.node.get_closest_marker("unit"):
        yield
        return
    seed.seed()
    main.seed_history()
    yield


@pytest.fixture(scope="session")
def client():
    with TestClient(main.app) as c:
        yield c


class Api:
    """Small helper: log in as a demo user and call the API with their token."""

    def __init__(self, client):
        self.c = client
        self._tokens = {}

    def token(self, who):
        if who not in self._tokens:
            r = self.c.post("/api/login/password", json={"email": EMAILS[who], "password": PASSWORD})
            assert r.status_code == 200, r.text
            self._tokens[who] = r.json()["token"]
        return self._tokens[who]

    def h(self, who):
        return {"Authorization": "Bearer " + self.token(who)}

    def uid(self, who):
        return main.row("SELECT id FROM users WHERE email=?", (EMAILS[who],))["id"]

    def get(self, who, path, **kw):
        return self.c.get(path, headers=self.h(who), **kw)

    def post(self, who, path, json=None, **kw):
        return self.c.post(path, headers=self.h(who), json=json if json is not None else {}, **kw)

    def ok(self, r):
        assert r.status_code < 300, f"{r.status_code}: {r.text}"
        return r.json()


@pytest.fixture
def api(client):
    return Api(client)


def start_project_one(api):
    """The demo spine for project 1 up to a funded, running Sprint 1:
    scope -> approve -> match -> team -> expert approves students -> everyone accepts -> fund and start."""
    sc = api.ok(api.post("priya", "/api/projects/1/scope"))
    api.ok(api.post("priya", f"/api/projects/1/scope/{sc['id']}/approve"))
    api.ok(api.post("priya", "/api/projects/1/match"))
    team = [api.uid(n) for n in ("meera", "gowri", "ananya", "rahul")]
    api.ok(api.post("priya", "/api/projects/1/team", {"user_ids": team}))
    for n in ("gowri", "ananya", "rahul"):
        api.ok(api.post("meera", f"/api/projects/1/members/{api.uid(n)}/expert-review", {"decision": "approve"}))
    api.ok(api.post("priya", "/api/demo/accept-all/1"))
    project = api.ok(api.get("priya", "/api/projects/1"))
    m1 = project["milestones"][0]
    api.ok(api.post("priya", f"/api/milestones/{m1['id']}/start"))
    return project, m1


@pytest.fixture
def started(api):
    return start_project_one(api)
