"""Build B, Verifiable Research Record: signed trust reports, portable credentials (W3C VC as JWT),
daily signed checkpoints, and checking any of them with only the public key."""
import json
import os
import subprocess
import sys

import jwt
import pytest

import ledger
import main
from helpers import accept_sprint

pytestmark = [pytest.mark.integration, pytest.mark.security]
TOOL = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "tools", "verify_record.py")


def run_tool(tmp_path, content, name="file.json"):
    path = tmp_path / name
    path.write_text(content if isinstance(content, str) else json.dumps(content), encoding="utf-8")
    return subprocess.run([sys.executable, TOOL, str(path), "--public-key", ledger.PUBLIC_HEX], capture_output=True, text=True)


# ---------- trust report ----------
def test_trust_report_is_signed_and_checks_with_only_the_public_key(api, tmp_path):
    accept_sprint(api)
    rep = api.ok(api.get("priya", "/api/projects/1/trust-report"))
    assert rep["format"] == "researchvault-trust-report-v1" and rep["signature"]["alg"] == "Ed25519"
    assert rep["ledger"]["ok"] is True and rep["payouts"] and rep["contributions"]
    assert run_tool(tmp_path, rep).returncode == 0
    assert api.ok(api.c.post("/api/verify-file", json={"content": json.dumps(rep)}))["valid"] is True


def test_changing_one_number_in_a_report_breaks_it(api, tmp_path):
    accept_sprint(api)
    rep = api.ok(api.get("priya", "/api/projects/1/trust-report"))
    rep["payouts"][0]["amount"] += 1
    assert run_tool(tmp_path, rep).returncode == 1
    assert api.ok(api.c.post("/api/verify-file", json={"content": json.dumps(rep)}))["valid"] is False


def test_report_never_contains_the_confidential_brief(api):
    accept_sprint(api)
    brief = main.row("SELECT brief FROM projects WHERE id=1")["brief"]
    raw = api.get("priya", "/api/projects/1/trust-report").text
    assert brief[:40] not in raw and "brief_hash" in raw


@pytest.mark.parametrize("who,code", [("priya", 200), ("gowri", 200), ("admin", 200), ("rohan", 403), ("kavita", 403)])
def test_only_sponsor_team_and_admin_can_download_a_report(api, who, code):
    accept_sprint(api)
    assert api.get(who, "/api/projects/1/trust-report").status_code == code


def test_trust_report_pdf_downloads(api):
    accept_sprint(api)
    r = api.get("priya", "/api/projects/1/trust-report.pdf")
    assert r.status_code == 200 and r.content[:4] == b"%PDF"


# ---------- portable credentials ----------
def _vc(api):
    _, mid, _ = accept_sprint(api)
    cred = main.row("SELECT cred_hash FROM credentials WHERE milestone_id=? AND user_id=?", (mid, api.uid("gowri")))
    return mid, cred["cred_hash"], api.c.get(f"/api/credentials/{cred['cred_hash']}/vc")


def test_credential_is_a_w3c_vc_that_verifies_offline(api, tmp_path):
    _, h, r = _vc(api)
    assert r.status_code == 200
    token = r.text.strip()
    head = jwt.get_unverified_header(token)
    assert head["alg"] == "EdDSA" and head["typ"] == "vc+jwt"
    vc = jwt.decode(token, ledger.PUBLIC, algorithms=["EdDSA"])           # only the public key is needed
    assert "https://www.w3.org/ns/credentials/v2" in vc["@context"] and "VerifiableCredential" in vc["type"]
    assert vc["credentialSubject"]["credentialCode"] == h
    assert run_tool(tmp_path, token, "cred.jwt").returncode == 0


def test_tampered_credential_fails(api, tmp_path):
    _, _, r = _vc(api)
    head, body, sig = r.text.strip().split(".")
    import base64
    data = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
    data["credentialSubject"]["role"] = "Lead author"
    forged = head + "." + base64.urlsafe_b64encode(json.dumps(data).encode()).decode().rstrip("=") + "." + sig
    assert run_tool(tmp_path, forged, "cred.jwt").returncode == 1
    assert api.ok(api.c.post("/api/verify-file", json={"content": forged}))["valid"] is False


def test_revoked_credit_shows_the_credential_as_revoked(api):
    mid, h, _ = _vc(api)
    cid = main.row("SELECT id FROM contributions WHERE milestone_id=? AND owner_id=?", (mid, api.uid("gowri")))["id"]
    did = api.ok(api.post("meera", f"/api/contributions/{cid}/challenge", {"reason": "Matches a published thesis"}))["id"]
    api.ok(api.post("admin", f"/api/disputes/{did}/credit-decision", {"outcome": "revoke", "note": "Confirmed"}))
    assert api.c.get(f"/api/credentials/{h}/status").json()["revoked"] is True
    vc = api.c.get(f"/api/credentials/{h}/vc").text.strip()
    res = api.ok(api.c.post("/api/verify-file", json={"content": vc}))
    assert res["valid"] is False and "revoked" in " ".join(res["reasons"]).lower()


def test_did_document_publishes_the_same_key(client):
    d = client.get("/.well-known/did.json").json()
    jwk = d["verificationMethod"][0]["publicKeyJwk"]
    import base64
    assert jwk["kty"] == "OKP" and jwk["crv"] == "Ed25519"
    assert base64.urlsafe_b64decode(jwk["x"] + "=" * (-len(jwk["x"]) % 4)) == ledger.PUBLIC_RAW


# ---------- checkpoints ----------
def test_a_saved_checkpoint_catches_history_rewritten_later(api, tmp_path):
    accept_sprint(api)
    cp = api.c.get("/api/checkpoints/today").json()
    assert cp["signature"]["alg"] == "Ed25519" and any(i["project_id"] == 1 for i in cp["items"])
    assert api.ok(api.c.post("/api/verify-file", json={"content": json.dumps(cp)}))["valid"] is True
    # An insider rewrites project 1's history and re-hashes everything (the chain links again).
    api.ok(api.post("admin", "/api/demo/tamper", {"project_id": 1, "mode": "rehash"}))
    res = api.ok(api.c.post("/api/verify-file", json={"content": json.dumps(cp)}))
    assert res["valid"] is False and any("project 1" in r.lower() for r in res["reasons"])


def test_checkpoints_list_is_public_and_signed(client):
    out = client.get("/api/checkpoints").json()
    assert out and all(c["signature"]["alg"] == "Ed25519" for c in out)


def test_unknown_file_gets_a_clear_answer(client):
    r = client.post("/api/verify-file", json={"content": "hello"})
    assert r.status_code == 200 and r.json()["valid"] is False and r.json()["type"] == "unknown"


# ---------- Demo samples on the Check page ----------

@pytest.mark.parametrize("kind,valid,type_", [
    ("report", True, "trust-report"), ("credential", True, "credential"), ("checkpoint", True, "checkpoint"),
    ("tampered-report", False, "trust-report"), ("tampered-credential", False, "credential"),
])
def test_demo_samples_check_as_expected(client, kind, valid, type_):
    s = client.get(f"/api/demo/sample-record/{kind}").json()
    assert s["content"] and s["label"]
    r = client.post("/api/verify-file", json={"content": s["content"]}).json()
    assert r["valid"] is valid and r["type"] == type_, r


def test_demo_samples_are_off_outside_demo_mode(client, monkeypatch):
    import main
    monkeypatch.setattr(main, "DEMO_MODE", False)
    assert client.get("/api/demo/sample-record/report").status_code == 403
