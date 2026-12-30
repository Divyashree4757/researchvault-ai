#!/usr/bin/env python3
"""Check a ResearchVault trust report, daily checkpoint or verifiable credential WITHOUT trusting the server.

    pip install cryptography pyjwt
    python verify_record.py trust-report.json --public-key <64 hex characters>
    python verify_record.py credential.jwt     --public-key <64 hex characters>
    python verify_record.py checkpoint.json    --public-key <64 hex characters>

What it checks, using only the public key:
- trust report / checkpoint: the SHA-256 digest of the canonical JSON (sorted keys, no spaces, UTF-8) without the
  "signature" field matches, and the Ed25519 signature over that digest is valid.
- credential: the JWT (W3C Verifiable Credential, typ vc+jwt) carries a valid EdDSA (Ed25519) signature.

It cannot tell whether a credential was revoked later or whether the live ledger still matches: the server's
/api/verify-file and /api/credentials/<code>/status pages answer that. Get the public key from a source you trust
(the platform's /api/ledger/public-key page, its /.well-known/did.json, or a printed copy).
Exit code 0 = valid, 1 = not valid, 2 = could not read the file.
"""
import argparse
import hashlib
import json
import sys

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey


def canonical(doc) -> str:
    return json.dumps(doc, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def check_document(doc: dict, key: Ed25519PublicKey) -> str:
    sig = doc.get("signature") or {}
    body = {k: v for k, v in doc.items() if k != "signature"}
    digest = hashlib.sha256(canonical(body).encode("utf-8")).hexdigest()
    if sig.get("digest") != digest:
        return "Something in this file was changed after it was signed (digest mismatch)."
    try:
        key.verify(bytes.fromhex(sig.get("value", "")), digest.encode())
    except (InvalidSignature, ValueError):
        return "The signature does not match this public key."
    return ""


def check_credential(token: str, key: Ed25519PublicKey):
    import jwt
    try:
        return jwt.decode(token, key, algorithms=["EdDSA"]), ""
    except jwt.InvalidTokenError as e:
        return None, f"The credential's signature is not valid ({e.__class__.__name__})."


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("file", help="trust report (.json), checkpoint (.json) or credential (.jwt)")
    ap.add_argument("--public-key", required=True, help="Ed25519 public key, 64 hex characters, from a trusted source")
    a = ap.parse_args()
    try:
        text = open(a.file, encoding="utf-8").read().strip()
        key = Ed25519PublicKey.from_public_bytes(bytes.fromhex(a.public_key))
    except (OSError, ValueError) as e:
        print(f"ERROR   {e}")
        sys.exit(2)
    print(f"Public key fingerprint: {hashlib.sha256(bytes.fromhex(a.public_key)).hexdigest()[:16]}")

    if text.count(".") == 2 and not text.startswith("{"):
        vc, problem = check_credential(text, key)
        if problem:
            print("INVALID " + problem)
            sys.exit(1)
        s = vc.get("credentialSubject", {})
        print(f"VALID   Credential for {s.get('name')}: {s.get('role')} on \"{s.get('project')}\" (code {s.get('credentialCode')}).")
        print("        For revocation, open its status page: " + str(vc.get("credentialStatus", {}).get("id")))
        return

    try:
        doc = json.loads(text)
    except ValueError:
        print("ERROR   Not a trust report, checkpoint or credential.")
        sys.exit(2)
    kind = {"researchvault-trust-report-v1": "Trust report", "researchvault-checkpoint-v1": "Checkpoint"}.get(doc.get("format"))
    if not kind:
        print("ERROR   Not a trust report, checkpoint or credential.")
        sys.exit(2)
    problem = check_document(doc, key)
    if problem:
        print(f"INVALID {kind}: {problem}")
        sys.exit(1)
    if kind == "Trust report":
        p, lg = doc["project"], doc["ledger"]
        print(f"VALID   Trust report for \"{p['title']}\", issued {doc['issued_at']}; ledger head #{lg['head_seq']} {lg['head_hash'][:16]}…")
    else:
        print(f"VALID   Checkpoint for {doc['day']}: {len(doc['items'])} project ledgers.")


if __name__ == "__main__":
    main()
