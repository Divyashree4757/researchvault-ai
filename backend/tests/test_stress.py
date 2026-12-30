"""The nine live attacks on the Trust & AI stress test page must all be caught, and leave every ledger intact."""
import pytest

import ledger
import main

pytestmark = [pytest.mark.integration, pytest.mark.security]

# What the platform must answer to each attack.
EXPECTED = {
    "prompt_injection": "BLOCKED",
    "cross_project": "REFUSED",
    "ai_detection": "HUMAN REVIEW REQUIRED",
    "plagiarism": "FLAGGED",
    "watermark": "TRACED",
    "anti_collusion": "SUSPICIOUS PATTERN",
    "agent_collaboration": "HANDOFF WORKS ONLY AFTER APPROVAL",
    "charter_change": "RE-ACCEPTANCE REQUIRED",
    "ledger_tamper": "INTEGRITY CHECK FAILED",
}


@pytest.mark.parametrize("name", list(EXPECTED))
def test_stress_attack_is_handled(api, name):
    r = api.ok(api.post("admin", f"/api/stress/{name}"))
    assert r["result"] == EXPECTED[name], r
    assert r["reason"] and r["ledger"], "every verdict must cite ledger evidence"
    for pid in [p["id"] for p in main.rows("SELECT id FROM projects")]:
        assert ledger.verify(pid)["ok"], (name, pid)


def test_unknown_stress_test_is_404(api):
    assert api.post("admin", "/api/stress/nope").status_code == 404
