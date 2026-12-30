# ResearchVault AI: notes for Claude Code

ResearchVault AI is a research-collaboration platform: sponsors post problems, an expert and students work with
AI agents, and every action goes into a signed, tamper-evident ledger. Money is held in escrow and released with
the work, names and QR-verifiable credentials in one step (Fair Swap).

This project uses **ECC (Everything Claude Code)** by Affaan Mustafa (MIT, github.com/affaan-m/ECC):

- `.claude/settings.json` offers the ECC plugin (`ecc@ecc`) when you trust this folder. It brings ECC's agents,
  skills and commands.
- `.claude/rules/ecc/` holds ECC's rule packs for this stack: `common`, `python` (incl. FastAPI), `react`, `web`.
  Plugins cannot ship rules, so they live in the repo. Their licence is in `.claude/rules/ecc/LICENSE`.

## Commands

```bash
# backend (from backend/)
pip install -r requirements-dev.txt
python -m pytest -q --cov=. --cov-fail-under=80   # 185 tests, about 40 s (light password hashing inside tests only)
python -m pyflakes *.py tests/*.py ../tools/*.py
DEMO_MODE=1 uvicorn main:app --port 8000

# frontend (from frontend/)
npm ci && npm run lint && npm run build
npm run dev                                       # http://localhost:5173, proxies /api to :8000
```

CI (`.github/workflows/ci.yml`) runs all of the above on every push.

## Which ECC agent to use here

| Change touches | Run |
| --- | --- |
| Anything new | `planner` first, then `tdd-guide` (write the failing test first) |
| `ledger.py`, `rewards.py`, `credits.py`, money paths in `main.py` (fair_swap, escrow, disputes, clawback) | `security-reviewer` and `database-reviewer` |
| Any endpoint in `main.py` | `fastapi-reviewer`, `python-reviewer` |
| `frontend/src/**` | `react-reviewer` |
| Error handling, AI calls, file parsing | `silent-failure-hunter` |
| Before a commit | `code-reviewer` |

`docs/ECC_REVIEW.md` records the first ECC review of this codebase and what was fixed.

## Rules that must never break (each has tests in backend/tests)

1. **The ledger is append-only.** `ledger.py` has no update or delete function. Corrections and restores are new
   entries. Every entry is SHA-256 chained and Ed25519-signed; `ledger.verify()` must stay green after any change.
2. **Money moves all-or-nothing.** Endpoints that change payouts, escrow, credit or charters are wrapped in
   `@atomic` (`database.tx()`): one transaction under the global lock, rolled back on any error. New money
   endpoints must use it. A double click must never pay twice (`tests/test_money_safety.py`).
3. **Payouts freeze when the ledger is broken** (`freeze_if_broken`). Never bypass it.
4. **The confidential brief** is visible only to the sponsor and to selected members who accepted the current
   charter version (`gate(p, u, "brief")`). Not even the admin sees it.
5. **AI never decides money, access or credit.** Agent output is a pending proposal until its human owner approves.
   Untrusted text goes to the model through `ai.wrap_document()`.
6. **No secrets in code.** Token key: `RV_SECRET` (32+ chars) or `backend/.app_secret`; ledger key: `LEDGER_KEY` or
   `backend/.ledger_signing_key`. Both files are git-ignored.
7. **Demo mode is opt-in** (`DEMO_MODE=1`). Outside it, no account keeps the demo password and every
   `/api/demo/*` and `/api/stress/*` route, the no-password `/api/login` and the `/api/users` list return 403.
8. **Bounded inputs.** Use the `Rupees`, `Percent`, `Score` and `WindowHours` types for numbers from users.
9. **Links are secrets.** Invite and password tokens are stored only as hashes and never written to the ledger.
10. **Signed records stay checkable offline.** Trust reports and checkpoints sign the SHA-256 of canonical JSON;
    credentials are EdDSA `vc+jwt`. `tools/verify_record.py` must keep passing (`tests/test_record.py`).
11. **Fairness rules** (`tests/test_fairness.py`): cancelling after submitted work pays the kill fee; individual peer
    ratings are never shown to anyone or written to the ledger; nobody is ever charged to join; embargo at most
    12 months; students get at least 50% of every sprint (`tests/test_fairness_terms.py`).
12. **Sessions** (`tests/test_hardening.py`): the web app logs in with the HttpOnly `rv_session` cookie and must
    send `X-CSRF-Token` (copied from the `rv_csrf` cookie) on every request that changes something. Never put a
    token in localStorage again. Never set CORS to `*`. Keep the CSP free of `unsafe-inline` scripts and `unsafe-eval`.

## Layout

- `backend/main.py`: all API routes (FastAPI, sync endpoints, SQLite through `database.py` helpers).
- `backend/ledger.py`, `rewards.py`, `credits.py`, `integrity.py`, `ai.py`: domain logic.
- `backend/tests/`: pytest suite (`conftest.py` gives a fresh seeded database per test and an `api` helper).
- `frontend/src/`: React 18 + Vite, hash routes, `ui.jsx` shared components, `api.js` fetch wrapper.
- `tools/verify_ledger.py`: checks an exported ledger with only the public key, without trusting the server.
