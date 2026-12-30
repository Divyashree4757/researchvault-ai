"""Login tokens (JWT). Each token carries only the user id; the role is read from the database on every request."""
import hashlib
import hmac
import os
import secrets
import time

import jwt

_SECRET_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".app_secret")


def _load_secret() -> str:
    """The key that signs login tokens. Never a value written in the source code.
    RV_SECRET from the environment if it is at least 32 characters; otherwise a random key created once and kept
    in backend/.app_secret (not committed). A guessable key would let anyone sign an admin token."""
    env = os.environ.get("RV_SECRET", "").strip()
    if len(env) >= 32:
        return env
    if env:
        print("WARNING: RV_SECRET is shorter than 32 characters and is ignored; using backend/.app_secret instead.")
    if os.path.exists(_SECRET_FILE):
        with open(_SECRET_FILE, encoding="utf-8") as f:
            saved = f.read().strip()
        if len(saved) >= 32:
            return saved
    fresh = secrets.token_hex(32)
    fd = os.open(_SECRET_FILE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(fresh)
    return fresh


SECRET = _load_secret()


TOKEN_HOURS = 12


def make_token(uid: int, version: int = 0) -> str:
    """Tokens expire after 12 hours. `tv` is the user's token version: a password reset raises it, so every
    login made before the reset stops working."""
    return jwt.encode({"uid": uid, "tv": int(version or 0), "exp": int(time.time()) + TOKEN_HOURS * 3600},
                      SECRET, algorithm="HS256")


def read_claims(token: str) -> dict:
    """Rejects tokens that are unsigned, signed with another key, expired, or missing an expiry."""
    return jwt.decode(token, SECRET, algorithms=["HS256"], options={"require": ["exp", "uid"]})


def read_token(token: str) -> int:
    return int(read_claims(token)["uid"])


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
