"""Login tokens (JWT). Each token carries only the user id; the role is read from the database on every request."""
import hashlib
import hmac
import os
import time

import jwt

SECRET = os.environ.get("RV_SECRET", "").strip() or "researchvault-demo-secret-change-me-32b"


TOKEN_HOURS = 12


def make_token(uid: int) -> str:
    """Tokens expire after 12 hours; PyJWT rejects expired tokens in read_token."""
    return jwt.encode({"uid": uid, "exp": int(time.time()) + TOKEN_HOURS * 3600}, SECRET, algorithm="HS256")


def read_token(token: str) -> int:
    return int(jwt.decode(token, SECRET, algorithms=["HS256"])["uid"])


DEMO_PASSWORD = "demo1234"


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 120_000)
    return salt.hex() + "$" + digest.hex()


def check_password(password: str, stored: str) -> bool:
    try:
        salt_hex, digest_hex = stored.split("$")
        digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), 120_000)
        return hmac.compare_digest(digest.hex(), digest_hex)
    except Exception:
        return False
