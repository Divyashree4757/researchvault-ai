"""Security hardening for real pilot users: cookie sessions, CSRF, CORS, CSP and Argon2id passwords."""
import hashlib
import os

import auth
import main
from conftest import EMAILS, PASSWORD

WEB = {"X-RV-Client": "web"}


def web_login(client, who="gowri", headers=None):
    client.cookies.clear()
    r = client.post("/api/login/password", json={"email": EMAILS[who], "password": PASSWORD}, headers={**WEB, **(headers or {})})
    assert r.status_code == 200, r.text
    return r


def set_cookie_headers(r):
    return [v for k, v in r.headers.multi_items() if k.lower() == "set-cookie"]


# ---------- Cookie sessions ----------

def test_web_login_sets_httponly_cookie_and_hides_the_token(client):
    r = web_login(client)
    assert "token" not in r.json()
    session = next(c for c in set_cookie_headers(r) if c.startswith("rv_session="))
    low = session.lower()
    assert "httponly" in low and "samesite=lax" in low and "path=/" in low
    assert "secure" not in low  # plain http in tests
    csrf = next(c for c in set_cookie_headers(r) if c.startswith("rv_csrf="))
    assert "httponly" not in csrf.lower()


def test_cookie_is_secure_behind_https_proxy(client):
    r = web_login(client, headers={"X-Forwarded-Proto": "https"})
    session = next(c for c in set_cookie_headers(r) if c.startswith("rv_session="))
    assert "secure" in session.lower()


def test_api_clients_still_get_a_bearer_token(client):
    r = client.post("/api/login/password", json={"email": EMAILS["gowri"], "password": PASSWORD})
    assert r.json()["token"]


def test_cookie_session_reads_without_csrf_but_writes_need_it(client):
    web_login(client, "priya")
    assert client.get("/api/me").json()["email"] == EMAILS["priya"]
    body = {"role": "student", "project_id": 1}
    assert client.post("/api/invites", json=body).status_code == 403
    assert client.post("/api/invites", json=body, headers={"X-CSRF-Token": "wrong"}).status_code == 403
    ok = client.post("/api/invites", json=body, headers={"X-CSRF-Token": client.cookies.get("rv_csrf")})
    assert ok.status_code == 200, ok.text


def test_bearer_requests_need_no_csrf(api):
    assert api.post("priya", "/api/invites", {"role": "student", "project_id": 1}).status_code == 200


def test_logout_clears_the_cookies(client):
    web_login(client)
    r = client.post("/api/logout", headers={"X-CSRF-Token": client.cookies.get("rv_csrf")})
    assert r.status_code == 200
    assert client.get("/api/me").status_code == 401


def test_password_reset_ends_cookie_sessions_too(client, api):
    browser = client.__class__(main.app)  # Rahul's own browser, separate from the admin's
    web_login(browser, "rahul")
    assert browser.get("/api/me").status_code == 200
    link = api.ok(api.post("admin", f"/api/admin/users/{api.uid('rahul')}/reset-link"))
    token = link["link"].split("/")[-1]
    assert client.post("/api/password-reset", json={"token": token, "password": "a-brand-new-pass"}).status_code == 200
    assert browser.get("/api/me").status_code == 401


# ---------- CORS and headers ----------

def test_cors_does_not_allow_other_websites(client):
    r = client.get("/api/health", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in {k.lower() for k in r.headers}
    pre = client.options("/api/login/password", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    assert pre.headers.get("access-control-allow-origin") is None


def test_security_headers_and_csp(client):
    r = client.get("/api/health")
    csp = r.headers["content-security-policy"]
    for part in ("default-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'"):
        assert part in csp
    assert "'unsafe-eval'" not in csp and "script-src 'self'" in csp
    assert "googleapis" not in csp and "gstatic" not in csp  # fonts are bundled; nothing loads from other sites
    assert r.headers["x-content-type-options"] == "nosniff"
    assert "strict-transport-security" not in {k.lower() for k in r.headers}
    https = client.get("/api/health", headers={"X-Forwarded-Proto": "https"})
    assert "max-age" in https.headers["strict-transport-security"]


# ---------- Passwords ----------

def test_new_passwords_use_argon2id():
    h = auth.hash_password("correct horse battery")
    assert h.startswith("argon2id$")
    assert auth.check_password("correct horse battery", h)
    assert not auth.check_password("wrong", h)
    assert auth.hash_password("same") != auth.hash_password("same")


def test_light_test_hashing_never_reaches_a_real_server():
    """The variable alone, without pytest in the process, must leave the strong settings in place."""
    import subprocess
    import sys
    env = {**os.environ, "RV_LIGHT_HASH_FOR_TESTS": "1"}
    out = subprocess.run([sys.executable, "-c", "import auth; print(auth.ARGON_M, auth.ARGON_T)"],
                         cwd=os.path.dirname(auth.__file__), env=env, capture_output=True, text=True, timeout=60)
    assert out.stdout.split() == [str(auth.STRONG_ARGON[0]), str(auth.STRONG_ARGON[1])], out.stderr
    assert auth.STRONG_ARGON == (19 * 1024, 2, 1)


def test_old_pbkdf2_hashes_still_work_and_are_upgraded_on_login(client):
    salt = os.urandom(16)
    old = salt.hex() + "$" + hashlib.pbkdf2_hmac("sha256", PASSWORD.encode(), salt, 120_000).hex()
    main.run("UPDATE users SET password_hash=? WHERE lower(email)=?", (old, EMAILS["ananya"]))
    assert auth.needs_rehash(old)
    r = client.post("/api/login/password", json={"email": EMAILS["ananya"], "password": PASSWORD})
    assert r.status_code == 200
    stored = main.row("SELECT password_hash FROM users WHERE lower(email)=?", (EMAILS["ananya"],))["password_hash"]
    assert stored.startswith("argon2id$") and not auth.needs_rehash(stored)
