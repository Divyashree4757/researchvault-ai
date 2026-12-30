"""Tamper-evident ledger: hash chain, Ed25519 signatures, automatic payout freeze, independent verification."""
import json
import os
import subprocess
import sys

import pytest

import ledger
import main
from conftest import start_project_one
from helpers import contribute, run_sprint_to_review

pytestmark = [pytest.mark.integration, pytest.mark.security]
TOOL = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "tools", "verify_ledger.py")


def project_ids():
    return [r["id"] for r in main.rows("SELECT id FROM projects")] + [0]


def test_every_seeded_chain_verifies():
    for pid in project_ids():
        assert ledger.verify(pid)["ok"], pid


def test_editing_one_stored_entry_is_detected_at_that_entry():
    target = main.row("SELECT * FROM ledger WHERE project_id=3 ORDER BY seq LIMIT 1 OFFSET 4")
    main.run("UPDATE ledger SET payload=? WHERE id=?", (target["payload"].replace("}", ', "x": 1}', 1), target["id"]))
    v = ledger.verify(3)
    assert v["ok"] is False and v["broken_at"] == target["seq"] and v["reason"] == "content"


def test_rehashing_the_chain_without_the_private_key_still_fails_on_signatures(api):
    start_project_one(api)
    api.ok(contribute(api, "gowri"))
    r = api.ok(api.post("admin", "/api/demo/tamper", {"project_id": 1, "mode": "rehash"}))
    assert r["verify"]["ok"] is False and r["verify"]["reason"] == "signature"


def test_tampering_freezes_payouts_until_restored(api):
    _, mid = run_sprint_to_review(api)
    api.ok(api.post("admin", "/api/demo/tamper", {"project_id": 1, "mode": "edit"}))
    blocked = api.post("priya", f"/api/milestones/{mid}/decision", {"action": "approve"})
    assert blocked.status_code == 409 and "frozen" in blocked.text.lower()
    assert not main.rows("SELECT id FROM payouts WHERE milestone_id=?", (mid,))

    restored = api.ok(api.post("admin", "/api/demo/restore", {"project_id": 1}))
    assert restored["verify"]["ok"] is True
    assert main.row("SELECT type FROM ledger WHERE project_id=1 ORDER BY seq DESC LIMIT 1")["type"] == "LEDGER_RESTORED"
    api.ok(api.post("priya", f"/api/milestones/{mid}/decision", {"action": "approve"}))


def test_corrections_are_new_entries_and_never_rewrite_history(api):
    start_project_one(api)
    before = {e["seq"]: e["hash"] for e in ledger.entries(1)}
    api.ok(api.post("admin", "/api/projects/1/ledger/correction", {"ref_seq": 2, "reason": "Budget line was mislabelled"}))
    after = {e["seq"]: e["hash"] for e in ledger.entries(1)}
    assert all(after[s] == h for s, h in before.items())     # nothing old changed
    assert len(after) == len(before) + 1 and ledger.verify(1)["ok"]


def test_ledger_has_no_update_or_delete_function():
    assert not any(n.startswith(("update", "delete", "edit", "remove")) for n in dir(ledger))


def test_public_key_is_published_without_login(client):
    r = client.get("/api/ledger/public-key")
    assert r.status_code == 200 and len(r.json()["public_key_hex"]) == 64


@pytest.mark.parametrize("tamper", [False, True])
def test_independent_verifier_tool_agrees_with_the_server(api, tmp_path, tamper):
    export = api.ok(api.get("admin", "/api/projects/3/ledger/export"))
    if tamper:
        export["entries"][3]["payload"] = export["entries"][3]["payload"].replace("{", '{"x":1,', 1)
    path = tmp_path / "ledger.json"
    path.write_text(json.dumps(export), encoding="utf-8")
    key = api.c.get("/api/ledger/public-key").json()["public_key_hex"]
    res = subprocess.run([sys.executable, TOOL, str(path), "--public-key", key], capture_output=True, text=True)
    assert res.returncode == (1 if tamper else 0), res.stdout + res.stderr
