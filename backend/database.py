"""SQLite storage. One file, no server to install."""
import json
import os
import sqlite3
import threading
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
CREATE TABLE IF NOT EXISTS demo_backup (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ledger_id INTEGER, payload TEXT
);
"""

TABLES = ["users", "projects", "charters", "acceptances", "members", "milestones", "contributions",
          "agent_actions", "disputes", "payouts", "credentials", "credits", "ledger", "access_log", "file_copies", "collusion_flags", "demo_backup"]

db = sqlite3.connect(DB_PATH, check_same_thread=False)
db.row_factory = sqlite3.Row


RESUME_COLUMNS = [("resume_name", "TEXT"), ("resume_type", "TEXT"), ("resume_data", "TEXT"),
                  ("resume_hash", "TEXT"), ("resume_uploaded_at", "TEXT"),
                  ("resume_profile", "TEXT"), ("password_hash", "TEXT"), ("verify_level", "INTEGER DEFAULT 0")]

# Disputes also carry challenges to research credit (kind='credit').
LEDGER_COLUMNS = [("sig", "TEXT")]
EXTRA_COLUMNS = {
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
    for col, typ in LEDGER_COLUMNS:  # HMAC signature per entry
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
    db.commit()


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


def run(sql, args=()):
    with LOCK:
        cur = db.execute(sql, args)
        db.commit()
        return cur.lastrowid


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
