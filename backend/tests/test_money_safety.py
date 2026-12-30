"""Money and ledger safety under double clicks, concurrent requests and failures half-way."""
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi import HTTPException

import database
import ledger
import main
from helpers import run_sprint_to_review

pytestmark = [pytest.mark.integration, pytest.mark.security]


def _concurrently(fn, n=8):
    def call(_):
        try:
            return fn()
        except HTTPException as e:
            return e
    with ThreadPoolExecutor(max_workers=n) as pool:
        return list(pool.map(call, range(n)))


def test_concurrent_approvals_pay_a_sprint_exactly_once(api):
    _, mid = run_sprint_to_review(api)
    sponsor = main.user_by_id(api.uid("priya"))
    results = _concurrently(lambda: main.decide(mid, main.DecisionIn(action="approve"), sponsor))
    assert sum(1 for r in results if not isinstance(r, HTTPException)) == 1
    total = main.row("SELECT SUM(amount) s FROM payouts WHERE milestone_id=? AND label IN ('Student','Expert')", (mid,))["s"]
    assert total == 85000                                   # ₹1,00,000 minus fee and AI reserve, paid once
    assert main.row("SELECT COUNT(*) n FROM credentials WHERE milestone_id=?", (mid,))["n"] == 4   # 3 students + the expert (Mentor)
    assert ledger.verify(1)["ok"]


def test_failure_half_way_through_fair_swap_leaves_nothing_half_paid(api, monkeypatch):
    _, mid = run_sprint_to_review(api)
    calls = {"n": 0}
    real_append = ledger.append

    def flaky_append(*a, **kw):
        if a[1] == "PAYOUT":
            calls["n"] += 1
            if calls["n"] == 3:
                raise RuntimeError("disk full")
        return real_append(*a, **kw)

    monkeypatch.setattr(ledger, "append", flaky_append)
    with pytest.raises(RuntimeError):
        main.decide(mid, main.DecisionIn(action="approve"), main.user_by_id(api.uid("priya")))
    monkeypatch.setattr(ledger, "append", real_append)

    assert main.get_milestone(mid)["status"] == "submitted"           # still waiting, can be retried
    assert not main.rows("SELECT id FROM payouts WHERE milestone_id=?", (mid,))
    assert ledger.verify(1)["ok"]
    result = api.ok(api.post("priya", f"/api/milestones/{mid}/decision", {"action": "approve"}))   # the retry pays once
    assert sum(l["amount"] for l in result["payouts"]) == 100000


def test_two_ledger_entries_can_never_share_a_sequence_number():
    e = main.row("SELECT * FROM ledger WHERE project_id=3 ORDER BY seq LIMIT 1")
    with pytest.raises(Exception):
        database.run("INSERT INTO ledger (project_id, seq, type, actor, obo, payload, ts, prev_hash, hash, sig, sig_alg) "
                     "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                     (3, e["seq"], "FORGED", "x", "", "{}", e["ts"], e["prev_hash"], e["hash"], e["sig"], e["sig_alg"]))


def test_startup_upgrade_never_re_signs_a_forged_unsigned_chain():
    pid = 3
    target = main.row("SELECT * FROM ledger WHERE project_id=? ORDER BY seq LIMIT 1 OFFSET 3", (pid,))
    main.run("UPDATE ledger SET payload=? WHERE id=?", (target["payload"].replace("}", ', "forged": 1}', 1), target["id"]))
    prev = main.row("SELECT hash FROM ledger WHERE project_id=? AND seq=?", (pid, target["seq"] - 1))["hash"]
    for e in main.rows("SELECT * FROM ledger WHERE project_id=? AND seq>=? ORDER BY seq", (pid, target["seq"])):
        e["prev_hash"] = prev
        h = ledger.sha256(ledger._body(e))
        main.run("UPDATE ledger SET prev_hash=?, hash=?, sig=NULL, sig_alg=NULL WHERE id=?", (prev, h, e["id"]))
        prev = h
    assert not ledger.verify(pid)["ok"]
    ledger.upgrade_signatures()                                   # what a restart would run
    assert not ledger.verify(pid)["ok"], "a forged chain must stay broken after a restart"


def test_commercialisation_is_declared_once_per_project(api):
    # Give project 2 (knowledge-sharing, unpaid) some verified credit, as an accepted sprint would.
    main.run("INSERT INTO credits (project_id, user_id, kind, points, status, created_at) VALUES (2, ?, 'sprint', 5, 'verified', ?)",
             (api.uid("gowri"), main.now()))
    first = api.ok(api.post("kavita", "/api/projects/2/commercialise", {"revenue": 400000}))
    assert first["pool"] == 20000
    again = api.post("kavita", "/api/projects/2/commercialise", {"revenue": 400000})
    assert again.status_code == 409
    assert main.row("SELECT COUNT(*) n FROM ledger WHERE project_id=2 AND type='COMMERCIALISED'")["n"] == 1
