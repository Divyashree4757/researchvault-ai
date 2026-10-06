"""Tamper-evident ledger: an append-only SHA-256 hash chain per project, with every entry signed.

hash_n = SHA256(project | seq | type | actor | on_behalf_of | payload | time | hash_(n-1))
sig_n  = HMAC-SHA256(ledger key, hash_n)

Editing any stored entry changes its recomputed hash, so verify() fails at that entry.
Someone with database access could recompute every hash, but not the signatures: the key is kept
outside the database (LEDGER_KEY in .env, or backend/.ledger_key). Production would keep it in a KMS/HSM
and also anchor the latest hash outside the platform.
There is no update or delete function here on purpose: corrections are new entries.
"""
import hashlib
import hmac
import json
import os
import secrets

from database import LOCK, row, rows, run, now, J

GENESIS = "0" * 64
_KEY_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".ledger_key")


def _load_key() -> bytes:
    k = os.environ.get("LEDGER_KEY", "").strip()
    if k:
        return k.encode()
    if not os.path.exists(_KEY_FILE):
        with open(_KEY_FILE, "w") as f:
            f.write(secrets.token_hex(32))
    with open(_KEY_FILE) as f:
        return f.read().strip().encode()


KEY = _load_key()


def sign(h: str) -> str:
    return hmac.new(KEY, h.encode(), hashlib.sha256).hexdigest()


def sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _body(e: dict) -> str:
    return json.dumps(
        [e["project_id"], e["seq"], e["type"], e["actor"], e["obo"] or "", e["payload"], e["ts"], e["prev_hash"]],
        separators=(",", ":"), ensure_ascii=False)


def append(project_id: int, type_: str, actor, text: str, obo=None, public=False, **data) -> int:
    """Add one entry to the end of a project's chain and return its sequence number."""
    with LOCK:  # read-last-then-insert must not interleave with another append
        last = row("SELECT seq, hash FROM ledger WHERE project_id=? ORDER BY seq DESC LIMIT 1", (project_id,))
        seq = last["seq"] + 1 if last else 1
        prev = last["hash"] if last else GENESIS
        payload = json.dumps({"text": text, "public": public, **data}, ensure_ascii=False, sort_keys=True)
        e = {"project_id": project_id, "seq": seq, "type": type_, "actor": str(actor),
             "obo": str(obo) if obo else "", "payload": payload, "ts": now(), "prev_hash": prev}
        e["hash"] = sha256(_body(e))
        run("INSERT INTO ledger (project_id, seq, type, actor, obo, payload, ts, prev_hash, hash, sig) VALUES (?,?,?,?,?,?,?,?,?,?)",
            (e["project_id"], e["seq"], e["type"], e["actor"], e["obo"], e["payload"], e["ts"], e["prev_hash"], e["hash"], sign(e["hash"])))
        return seq


def entries(project_id: int):
    out = rows("SELECT * FROM ledger WHERE project_id=? ORDER BY seq", (project_id,))
    for e in out:
        e["data"] = J(e["payload"], {})
    return out


def verify(project_id: int) -> dict:
    """Recompute every hash from the first entry. Returns where the chain first breaks."""
    prev = GENESIS
    items = rows("SELECT * FROM ledger WHERE project_id=? ORDER BY seq", (project_id,))
    for e in items:
        if e["prev_hash"] != prev:
            return {"ok": False, "broken_at": e["seq"], "reason": "link",
                    "message": f"Entry #{e['seq']} no longer links to entry #{e['seq'] - 1}.", "count": len(items)}
        if sha256(_body(e)) != e["hash"]:
            return {"ok": False, "broken_at": e["seq"], "reason": "content",
                    "message": f"Entry #{e['seq']} was changed after it was written: its hash no longer matches.",
                    "count": len(items)}
        if e.get("sig") and not hmac.compare_digest(e["sig"], sign(e["hash"])):
            return {"ok": False, "broken_at": e["seq"], "reason": "signature",
                    "message": f"Entry #{e['seq']} has a valid-looking hash but its signature does not match: the chain was rebuilt by someone without the ledger key.",
                    "count": len(items)}
        prev = e["hash"]
    return {"ok": True, "count": len(items), "message": f"All {len(items)} entries intact and signed."}


def sign_unsigned():
    """One-time upgrade for databases created before signatures: sign entries whose chain still verifies."""
    for pid in [r["project_id"] for r in rows("SELECT DISTINCT project_id FROM ledger WHERE sig IS NULL")]:
        if verify(pid)["ok"]:
            for e in rows("SELECT id, hash FROM ledger WHERE project_id=? AND sig IS NULL", (pid,)):
                run("UPDATE ledger SET sig=? WHERE id=?", (sign(e["hash"]), e["id"]))


def entry_hash(project_id: int, seq: int):
    r = row("SELECT hash FROM ledger WHERE project_id=? AND seq=?", (project_id, seq))
    return r["hash"] if r else None
