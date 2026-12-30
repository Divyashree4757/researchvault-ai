#!/usr/bin/env python3
"""Check a ResearchVault ledger export WITHOUT trusting the ResearchVault server.

    pip install cryptography
    python verify_ledger.py ledger_export.json --public-key <64 hex characters>

1. Recomputes every entry's SHA-256 hash from its contents and the previous entry's hash.
2. Checks every entry's Ed25519 signature with the public key.

Get the public key from a source you trust (the platform's /api/ledger/public-key page, a printed
certificate, the university's website) and pass it with --public-key. Without it, the key inside the
export file is used, which only proves the file is self-consistent, not who signed it.
Exit code 0 = intact, 1 = broken.
"""
import argparse
import hashlib
import json
import sys

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

GENESIS = "0" * 64


def body(e):
    return json.dumps([e["project_id"], e["seq"], e["type"], e["actor"], e["obo"] or "", e["payload"], e["ts"],
                       e["prev_hash"]], separators=(",", ":"), ensure_ascii=False)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("export", help="JSON file from GET /api/projects/{id}/ledger/export")
    ap.add_argument("--public-key", help="Ed25519 public key, 64 hex characters, from a trusted source")
    a = ap.parse_args()
    with open(a.export, encoding="utf-8") as f:
        data = json.load(f)
    key_hex = a.public_key or data["public_key"]["public_key_hex"]
    if not a.public_key:
        print("Note: no --public-key given; using the key inside the file (self-consistency check only).")
    key = Ed25519PublicKey.from_public_bytes(bytes.fromhex(key_hex))
    print(f"Public key fingerprint: {hashlib.sha256(bytes.fromhex(key_hex)).hexdigest()[:16]}")

    prev = GENESIS
    entries = sorted(data["entries"], key=lambda e: e["seq"])
    for e in entries:
        where = f"Entry #{e['seq']} ({e['type']})"
        if e["prev_hash"] != prev:
            print(f"BROKEN  {where}: does not link to the entry before it.")
            sys.exit(1)
        if hashlib.sha256(body(e).encode("utf-8")).hexdigest() != e["hash"]:
            print(f"BROKEN  {where}: its contents were changed after it was written (hash mismatch).")
            sys.exit(1)
        if e.get("sig_alg") != "ed25519" or not e.get("sig"):
            print(f"BROKEN  {where}: no Ed25519 signature.")
            sys.exit(1)
        try:
            key.verify(bytes.fromhex(e["sig"]), e["hash"].encode())
        except (InvalidSignature, ValueError):
            print(f"BROKEN  {where}: the signature does not match this public key.")
            sys.exit(1)
        prev = e["hash"]
    print(f"OK      All {len(entries)} entries of project {data['project_id']} link correctly and carry valid Ed25519 signatures.")


if __name__ == "__main__":
    main()
