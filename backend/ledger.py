"""Tamper-evident ledger: an append-only SHA-256 hash chain per project, with every entry digitally signed.

hash_n = SHA256(project | seq | type | actor | on_behalf_of | payload | time | hash_(n-1))
sig_n  = Ed25519_sign(private key, hash_n)        (elliptic-curve signature, RFC 8032)

Editing any stored entry changes its recomputed hash, so verify() fails at that entry.
Someone with database access could recompute every hash, but not the signatures: the PRIVATE key is kept
outside the database (LEDGER_KEY in the environment, or backend/.ledger_signing_key). The PUBLIC key is
published at /api/ledger/public-key, so anyone - an auditor, a university, a judge - can check every
signature themselves without trusting this server (see tools/verify_ledger.py).

Older databases were signed with HMAC-SHA256 (a shared secret). On start-up, upgrade_signatures() checks
those entries with the old key and, if the chain is intact, re-signs them with Ed25519 and records the key
upgrade as a new ledger entry. Production would keep the private key in a KMS/HSM and also anchor the
latest hash outside the platform.
There is no update or delete function for entries here on purpose: corrections are new entries.
"""
import hashlib
import hmac
import json
import os
import secrets

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey

from database import LOCK, row, rows, run, now, J

GENESIS = "0" * 64
ALG = "ed25519"
LEGACY_ALG = "hmac-sha256"
_DIR = os.path.dirname(os.path.abspath(__file__))
_KEY_FILE = os.path.join(_DIR, ".ledger_signing_key")   # Ed25519 private key seed (hex), created on first run
_LEGACY_KEY_FILE = os.path.join(_DIR, ".ledger_key")     # old HMAC secret, only read to upgrade old entries


def _load_private_key() -> Ed25519PrivateKey:
    """LEDGER_KEY may be a 64-hex-character Ed25519 seed or any secret text (its SHA-256 becomes the seed),
    so a hosting platform's generated random value works as it is."""
    k = os.environ.get("LEDGER_KEY", "").strip()
    if k:
        try:
            seed = bytes.fromhex(k) if len(k) == 64 else None
        except ValueError:
            seed = None
        if seed is None:
            seed = hashlib.sha256(b"researchvault-ed25519-seed:" + k.encode()).digest()
        return Ed25519PrivateKey.from_private_bytes(seed)
    if not os.path.exists(_KEY_FILE):
        fd = os.open(_KEY_FILE, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w") as f:
            f.write(secrets.token_bytes(32).hex())
    with open(_KEY_FILE) as f:
        return Ed25519PrivateKey.from_private_bytes(bytes.fromhex(f.read().strip()))


def _load_legacy_key():
    k = os.environ.get("LEDGER_KEY", "").strip()
    if k:
        return k.encode()
    if os.path.exists(_LEGACY_KEY_FILE):
        with open(_LEGACY_KEY_FILE) as f:
            return f.read().strip().encode()
    return None


_PRIVATE = _load_private_key()
PUBLIC = _PRIVATE.public_key()
PUBLIC_RAW = PUBLIC.public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
PUBLIC_HEX = PUBLIC_RAW.hex()
PUBLIC_PEM = PUBLIC.public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()
FINGERPRINT = hashlib.sha256(PUBLIC_RAW).hexdigest()[:16]
_LEGACY = _load_legacy_key()


def sign(h: str) -> str:
    """Ed25519 signature (128 hex characters) over a hash string."""
    return _PRIVATE.sign(h.encode()).hex()


def check(h: str, sig_hex: str, public_hex: str = None) -> bool:
    """True if sig_hex is a valid Ed25519 signature of h. Needs only the public key."""
    try:
        key = PUBLIC if not public_hex else Ed25519PublicKey.from_public_bytes(bytes.fromhex(public_hex))
        key.verify(bytes.fromhex(sig_hex), h.encode())
        return True
    except (InvalidSignature, ValueError, TypeError):
        return False


def _legacy_ok(h: str, sig_hex: str) -> bool:
    return bool(_LEGACY) and hmac.compare_digest(sig_hex, hmac.new(_LEGACY, h.encode(), hashlib.sha256).hexdigest())


def public_key() -> dict:
    return {"algorithm": "Ed25519 (RFC 8032, elliptic curve Curve25519)", "public_key_hex": PUBLIC_HEX,
            "public_key_pem": PUBLIC_PEM, "fingerprint": FINGERPRINT,
            "signs": "the SHA-256 hash of each ledger entry, and each credential code"}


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
        run("INSERT INTO ledger (project_id, seq, type, actor, obo, payload, ts, prev_hash, hash, sig, sig_alg) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (e["project_id"], e["seq"], e["type"], e["actor"], e["obo"], e["payload"], e["ts"], e["prev_hash"],
             e["hash"], sign(e["hash"]), ALG))
        return seq


def entries(project_id: int):
    out = rows("SELECT * FROM ledger WHERE project_id=? ORDER BY seq", (project_id,))
    for e in out:
        e["data"] = J(e["payload"], {})
    return out


def _sig_ok(e) -> bool:
    if (e.get("sig_alg") or LEGACY_ALG) == ALG:
        return check(e["hash"], e["sig"])
    return _legacy_ok(e["hash"], e["sig"])


def verify(project_id: int) -> dict:
    """Recompute every hash from the first entry and check every signature. Returns where the chain first breaks."""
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
        if not e.get("sig") or not _sig_ok(e):
            return {"ok": False, "broken_at": e["seq"], "reason": "signature",
                    "message": f"Entry #{e['seq']} has a valid-looking hash but its Ed25519 signature does not verify "
                               "with the published public key: the chain was rebuilt by someone without the private signing key.",
                    "count": len(items)}
        prev = e["hash"]
    return {"ok": True, "count": len(items), "algorithm": "Ed25519", "fingerprint": FINGERPRINT,
            "message": f"All {len(items)} entries intact and signed (Ed25519, key {FINGERPRINT})."}


def upgrade_signatures():
    """Start-up upgrade for databases signed before Ed25519 (with HMAC, or not at all).
    Only a chain that still verifies under the old scheme is re-signed; a broken chain is left as it is,
    so the break stays visible. Each upgraded project gets a new ledger entry recording the key upgrade."""
    for pid in [r["project_id"] for r in rows(
            "SELECT DISTINCT project_id FROM ledger WHERE sig_alg IS NULL OR sig_alg != ?", (ALG,))]:
        old = rows("SELECT * FROM ledger WHERE project_id=? AND (sig_alg IS NULL OR sig_alg != ?) ORDER BY seq", (pid, ALG))
        prev, ok = GENESIS, True
        for e in rows("SELECT * FROM ledger WHERE project_id=? ORDER BY seq", (pid,)):
            legacy = (e.get("sig_alg") or LEGACY_ALG) != ALG
            # Every entry must carry a signature that checks under its own scheme. An entry with no signature is
            # treated as broken, never as "old": otherwise someone could forge the chain, delete the signatures and
            # let this upgrade re-sign the forgery at the next restart.
            if e["prev_hash"] != prev or sha256(_body(e)) != e["hash"] or not e.get("sig") or \
                    not (_legacy_ok(e["hash"], e["sig"]) if legacy else check(e["hash"], e["sig"])):
                ok = False
                break
            prev = e["hash"]
        if not ok:
            continue
        with LOCK:
            for e in old:
                run("UPDATE ledger SET sig=?, sig_alg=? WHERE id=?", (sign(e["hash"]), ALG, e["id"]))
        append(pid, "SIGNATURES_UPGRADED", "system",
               f"Entries #{old[0]['seq']}–#{old[-1]['seq']} were checked with the previous HMAC key, found intact, "
               f"and re-signed with Ed25519 (public key {FINGERPRINT}). Anyone can now verify them with the public key.",
               public=True, fingerprint=FINGERPRINT)


def entry_hash(project_id: int, seq: int):
    r = row("SELECT hash FROM ledger WHERE project_id=? AND seq=?", (project_id, seq))
    return r["hash"] if r else None
