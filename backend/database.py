"""SQLite storage. One file, no server to install."""
import json
import os
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone, timedelta

DB_PATH = os.environ.get("RV_DB_PATH") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "researchvault.db")
IST = timezone(timedelta(hours=5, minutes=30))

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, email TEXT, role TEXT NOT NULL, org TEXT,
  skills TEXT DEFAULT '[]', level INTEGER DEFAULT 5, coi TEXT DEFAULT '[]',
  verified INTEGER DEFAULT 0, is_minor INTEGER DEFAULT 0, guardian_consent INTEGER DEFAULT 0,
  bio TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sponsor_id INTEGER NOT NULL, title TEXT NOT NULL, summary TEXT, brief TEXT, brief_hash TEXT,
  model TEXT NOT NULL, budget INTEGER DEFAULT 0, skills TEXT DEFAULT '[]', duration TEXT,
  status TEXT DEFAULT 'open', revealed INTEGER DEFAULT 0, created_at TEXT
);
CREATE TABLE IF NOT EXISTS charters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL, version INTEGER NOT NULL, terms TEXT NOT NULL, created_at TEXT
);
CREATE TABLE IF NOT EXISTS acceptances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL, user_id INTEGER NOT NULL, version INTEGER NOT NULL,
  engagement_ack TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL, user_id INTEGER NOT NULL, kind TEXT NOT NULL, alias TEXT,
  status TEXT DEFAULT 'applied', match_score INTEGER, reason TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS milestones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL, seq INTEGER NOT NULL, title TEXT, deliverable TEXT,
  amount INTEGER DEFAULT 0, targets TEXT DEFAULT '[]', skills TEXT DEFAULT '[]',
  status TEXT DEFAULT 'planned', escrow TEXT DEFAULT 'none', submitted_at TEXT,
  metrics TEXT, tries INTEGER DEFAULT 0, weights TEXT, scores TEXT, decision TEXT
);
CREATE TABLE IF NOT EXISTS contributions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL, milestone_id INTEGER NOT NULL, owner_id INTEGER NOT NULL,
  title TEXT, content TEXT, file_hash TEXT, human_pct INTEGER DEFAULT 100, ai_pct INTEGER DEFAULT 0,
  similarity REAL DEFAULT 0, sim_source TEXT, sim_status TEXT DEFAULT 'ok',
  agent_action_id INTEGER, ledger_seq INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS agent_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL, owner_id INTEGER NOT NULL, kind TEXT, prompt TEXT, document TEXT,
  output TEXT, status TEXT DEFAULT 'pending', injection INTEGER DEFAULT 0, source TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS disputes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL, milestone_id INTEGER NOT NULL, raised_by INTEGER NOT NULL,
  reason TEXT, status TEXT DEFAULT 'open', pct INTEGER, note TEXT, decided_by INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS payouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL, milestone_id INTEGER NOT NULL, user_id INTEGER, label TEXT,
  amount INTEGER, explanation TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS credentials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL, milestone_id INTEGER, user_id INTEGER NOT NULL, title TEXT, role TEXT,
  contribution TEXT, ai_share INTEGER, reviewer TEXT, ledger_seq INTEGER, cred_hash TEXT, issued_at TEXT
);
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL, seq INTEGER NOT NULL, type TEXT NOT NULL, actor TEXT, obo TEXT,
  payload TEXT, ts TEXT, prev_hash TEXT, hash TEXT
);
CREATE TABLE IF NOT EXISTS credits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL, milestone_id INTEGER, contribution_id INTEGER, user_id INTEGER NOT NULL,
  kind TEXT NOT NULL, points INTEGER NOT NULL, reason TEXT, role TEXT, status TEXT DEFAULT 'verified',
  ledger_seq INTEGER, change_seq INTEGER, note TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS access_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER, user_id INTEGER, resource TEXT, allowed INTEGER, reason TEXT, ts TEXT
);
CREATE TABLE IF NOT EXISTS file_copies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER, user_id INTEGER, copy_id TEXT, kind TEXT, issued_at TEXT, downloads INTEGER DEFAULT 0, last_download TEXT
);
CREATE TABLE IF NOT EXISTS collusion_flags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pair_key TEXT, user_a INTEGER, user_b INTEGER, risk INTEGER, evidence TEXT, status TEXT DEFAULT 'open',
  decided_by INTEGER, note TEXT, ledger_seq INTEGER, created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS invites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT UNIQUE NOT NULL, role TEXT NOT NULL, email TEXT, project_id INTEGER,
  created_by INTEGER, created_at TEXT, expires_at TEXT, used_by INTEGER, used_at TEXT
);
CREATE TABLE IF NOT EXISTS reset_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT UNIQUE NOT NULL, user_id INTEGER NOT NULL, created_by INTEGER,
  created_at TEXT, expires_at TEXT, used_at TEXT
);
CREATE TABLE IF NOT EXISTS peer_ratings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    milestone_id INTEGER NOT NULL,
    rater_id INTEGER NOT NULL,
    shares TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(milestone_id, rater_id)
);
CREATE TABLE IF NOT EXISTS checkpoints (
  id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT UNIQUE NOT NULL, body TEXT NOT NULL, signature TEXT NOT NULL, created_at TEXT
);
CREATE TABLE IF NOT EXISTS demo_backup (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ledger_id INTEGER, payload TEXT
);
"""

TABLES = ["users", "projects", "charters", "acceptances", "members", "milestones", "contributions",
          "agent_actions", "disputes", "payouts", "credentials", "credits", "ledger", "access_log", "file_copies", "collusion_flags", "invites", "reset_tokens", "checkpoints", "peer_ratings", "demo_backup"]

db = sqlite3.connect(DB_PATH, check_same_thread=False)
db.row_factory = sqlite3.Row


RESUME_COLUMNS = [("resume_name", "TEXT"), ("resume_type", "TEXT"), ("resume_data", "TEXT"),
                  ("resume_hash", "TEXT"), ("resume_uploaded_at", "TEXT"),
                  ("resume_profile", "TEXT"), ("password_hash", "TEXT"), ("verify_level", "INTEGER DEFAULT 0"),
                  ("token_version", "INTEGER DEFAULT 0")]  # raised on password reset: older logins stop working

# Disputes also carry challenges to research credit (kind='credit').
LEDGER_COLUMNS = [("sig", "TEXT"), ("sig_alg", "TEXT")]
EXTRA_COLUMNS = {
    "credentials": [("sig", "TEXT")],  # Ed25519 signature over the credential code
    "agent_actions": [("parent_id", "INTEGER"), ("milestone_id", "INTEGER"), ("decided_by", "INTEGER"), ("decided_at", "TEXT"),
                      ("note", "TEXT"), ("ledger_seq", "INTEGER"), ("decision_seq", "INTEGER")],
    "members": [("expert_review", "TEXT"), ("expert_reason", "TEXT"), ("expert_note", "TEXT")],
    "contributions": [("ai_level", "TEXT"), ("ai_likelihood", "REAL"), ("ai_confidence", "TEXT"), ("ai_signals", "TEXT"),
                      ("ai_review", "TEXT"), ("ai_reviewed_by", "INTEGER"), ("evidence", "TEXT")],
}
MILESTONE_COLUMNS = [("kind", "TEXT DEFAULT 'delivery'"), ("outcome", "TEXT")]
DISPUTE_COLUMNS = [("kind", "TEXT DEFAULT 'rejection'"), ("contribution_id", "INTEGER"), ("credit_ids", "TEXT")]


def init_db():
    db.executescript(SCHEMA)
    have = {r["name"] for r in db.execute("PRAGMA table_info(users)").fetchall()}
    for col, typ in RESUME_COLUMNS:  # upgrade databases created before resumes existed
        if col not in have:
            db.execute(f"ALTER TABLE users ADD COLUMN {col} {typ}")
    have = {r["name"] for r in db.execute("PRAGMA table_info(ledger)").fetchall()}
    for col, typ in LEDGER_COLUMNS:  # digital signature per entry (Ed25519) and its algorithm
        if col not in have:
            db.execute(f"ALTER TABLE ledger ADD COLUMN {col} {typ}")
    for table, cols in EXTRA_COLUMNS.items():
        have = {r["name"] for r in db.execute(f"PRAGMA table_info({table})").fetchall()}
        for col, typ in cols:
            if col not in have:
                db.execute(f"ALTER TABLE {table} ADD COLUMN {col} {typ}")
    have = {r["name"] for r in db.execute("PRAGMA table_info(milestones)").fetchall()}
    for col, typ in MILESTONE_COLUMNS:  # exploration sprints and documented outcomes
        if col not in have:
            db.execute(f"ALTER TABLE milestones ADD COLUMN {col} {typ}")
    have = {r["name"] for r in db.execute("PRAGMA table_info(disputes)").fetchall()}
    for col, typ in DISPUTE_COLUMNS:
        if col not in have:
            db.execute(f"ALTER TABLE disputes ADD COLUMN {col} {typ}")
    _create_indexes()
    db.commit()


# Indexes for the hot paths, and UNIQUE constraints the logic relies on. A unique index that an old database
# already violates is created as a plain index instead, with a warning, so the app still starts.
INDEXES = [
    ("ux_ledger_project_seq", "ledger(project_id, seq)", True),
    ("ux_credentials_milestone_user", "credentials(milestone_id, user_id)", True),
    ("ux_users_email", "users(lower(email))", True),
    ("ix_contributions_milestone", "contributions(milestone_id, owner_id)", False),
    ("ix_members_project_user", "members(project_id, user_id)", False),
    ("ix_acceptances_project_user", "acceptances(project_id, user_id, version)", False),
    ("ix_charters_project_version", "charters(project_id, version)", False),
    ("ix_payouts_milestone", "payouts(milestone_id)", False),
    ("ix_credits_user", "credits(user_id)", False),
    ("ix_credits_milestone", "credits(milestone_id)", False),
    ("ix_disputes_contribution", "disputes(contribution_id, status)", False),
    ("ix_access_log_project", "access_log(project_id)", False),
]


def _create_indexes():
    for name, target, unique in INDEXES:
        try:
            db.execute(f"CREATE {'UNIQUE ' if unique else ''}INDEX IF NOT EXISTS {name} ON {target}")
        except sqlite3.IntegrityError:
            print(f"WARNING: existing rows break the unique rule {target}; created a plain index. Check for duplicates.")
            db.execute(f"CREATE INDEX IF NOT EXISTS {name}_nonunique ON {target}")


def now():
    return datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S")


# FastAPI runs sync endpoints on several threads; one shared connection must be used one call at a time.
LOCK = threading.RLock()


def rows(sql, args=()):
    with LOCK:
        return [dict(r) for r in db.execute(sql, args).fetchall()]


def row(sql, args=()):
    with LOCK:
        r = db.execute(sql, args).fetchone()
        return dict(r) if r else None


_tx_depth = 0  # > 0 while a tx() block is open; only touched while LOCK is held


def run(sql, args=()):
    with LOCK:
        cur = db.execute(sql, args)
        if not _tx_depth:
            db.commit()
        return cur.lastrowid


@contextmanager
def tx():
    """All-or-nothing block for multi-step operations (payouts + escrow + ledger + credentials).

    Holds the global lock for the whole block, so a second request for the same action waits and then sees the
    finished state (no double payouts on double clicks), and rolls every write back if anything fails half-way.
    Nested tx() blocks join the outer one."""
    global _tx_depth
    with LOCK:
        _tx_depth += 1
        try:
            yield
        except BaseException:
            _tx_depth -= 1
            if not _tx_depth:
                db.rollback()
            raise
        _tx_depth -= 1
        if not _tx_depth:
            db.commit()


def J(text, default=None):
    if text is None or text == "":
        return default
    try:
        return json.loads(text)
    except (TypeError, ValueError):
        return default


def dumps(obj):
    return json.dumps(obj, ensure_ascii=False)


def wipe():
    with LOCK:
        for t in TABLES:
            db.execute(f"DELETE FROM {t}")
        db.execute("DELETE FROM sqlite_sequence")
        db.commit()
