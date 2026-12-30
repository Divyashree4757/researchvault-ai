# ResearchVault AI

Trusted research collaboration for sponsors, experts and students: blind review, Fair Swap,
accountable AI agents, a signed hash-chained ledger and verified research credit.
An independent project.

**Focus area: C. Fair rewards and governance**, built on a trust-and-integrity layer (A), with cooperating, approval-gated agents (B).
"Most platforms store the work. ResearchVault stores the proof behind the work."

## Run it

Needs Python 3.10+ and Node.js 18+.

**Terminal 1: backend**
```
cd backend
python -m venv .venv
source .venv/bin/activate        (Windows: .venv\Scripts\activate)
pip install -r requirements.txt
DEMO_MODE=1 uvicorn main:app --reload --port 8000      (Windows: set DEMO_MODE=1, then uvicorn ...)
```
API docs: http://localhost:8000/docs

**Terminal 2: frontend**
```
cd frontend
npm install
npm run dev
```
Open http://localhost:5173. Phones on the same Wi-Fi can open the address Vite prints as "Network"
(needed for scanning Passport QR codes).

**Settings** (optional): copy `backend/.env.example` to `backend/.env`.
- `GEMINI_API_KEY`: without it, agents use built-in answers, so the demo never breaks.
- `DEMO_MODE=1` turns on presenter shortcuts (the example file sets it). Without it, demo mode is **off**: password login only,
  and no account keeps the demo password (see Security).
- `LEDGER_KEY`, `RV_SECRET`, `PUBLIC_URL`: see the comments in the file.

All demo accounts use the password `demo1234` (demo mode only; a start without demo mode replaces it, the next demo start restores it). "Reset demo data" on the login or Admin page starts over.

## Deploy (one public address)

The FastAPI server also serves the built React app, so the whole platform runs as one web service and QR codes open from any phone.

**Render (free):** push this folder to a GitHub repository, then on render.com choose **New → Blueprint** and pick the repository. `render.yaml` builds the `Dockerfile`, generates `RV_SECRET` and `LEDGER_KEY`, and keeps `DEMO_MODE=1`. Leave `GEMINI_API_KEY` empty for repeatable demo numbers. The first build takes a few minutes.

**Any Docker host:** `docker build -t researchvault . && docker run -p 8000:8000 -e RV_SECRET=... -e LEDGER_KEY=... researchvault`, then open port 8000.

Notes:
- On a free plan the disk is temporary: the database is re-seeded with the demo data whenever the service restarts or sleeps. Set `RV_DB_PATH` to a file on a persistent disk to keep data.
- A free service sleeps after about 15 minutes idle; the first visit after that takes up to a minute. Open it a few minutes before showing it.
- `DEMO_MODE=1` lets anyone with the link use the presenter shortcuts (log in as any demo user). All data is synthetic; set `DEMO_MODE=0` for anything real.

## Demo story (5 minutes)

Use "Viewing as" at the top right to switch people.

1. **Post** (Priya, sponsor): the retinopathy project. Charter v1 is public; the brief is sealed (outsider Rohan sees only its hash).
2. **Scope and match**: Run scoping agent → Approve → Run matching agent. Expert E02 is blocked for a declared conflict. Why? on each match % explains the score. Confirm team. **Dr. Meera** then reviews each proposed student blind (alias, skills, match, conflict status) and approves, sends back or rejects with a reason.
3. **Charter**: every clause is listed. Try: cut payment to ₹0 → change alert, re-acceptance needed → Restore funded terms → accept (demo shortcut records each member).
4. **Fund**: Sprints → Lock ₹1,00,000 in escrow. No money, no work.
5. **Work** (Ananya): Workspace. The agent runs on the self-hosted model because the data is Confidential. Ask agent → Approve and credit to me (AI label). Load file with hidden instruction → blocked and logged. Add a contribution: the AI-use declaration is required. Demo: add teammates' work (one copied, flagged 89%).
6. **Catch** (Dr. Meera): Workspace → Reviewed: clear.
7. **Submit** (Ananya) → **Blind review** (Dr. Meera, 50/30/20) → **Fair Swap** (Priya approves): ₹25,783 / ₹18,643 / ₹15,074 / ₹25,500, every line explained (Why?), names revealed, certificates and research credit issued.
8. **Unpaid project** (Prof. Kavita): second project → Approve → certificates and credit, ₹0.
9. **Proof tab**: Prove this project (13/13), Time Machine, Proof Graph, What if?, AI Red-Team (5/5).
10. **AI team** (Ananya): Run Researcher → approve → hand to Builder → approve → hand to Reviewer; Dr. Meera accepts the recommendation. Every step is a ledger entry.
11. **Stress test** (Admin): Trust & AI stress test → Run all nine.
12. **Verify** (Admin): Ledger → Demo: edit an old entry → integrity fails, payouts frozen. Restore → a LEDGER_RESTORED entry records the incident. Try "edit and re-hash the chain": the signatures still catch it.
13. **Leak** (Admin): Demo: load a leaked file → Trace leak → traced to one member's copy. Ledger tab → Access log shows who opened what, and who was refused.
14. **Passport** (Ananya): research credit, reputation, QR code → scan with a phone → public list of her verified contributions.

## Agentic collaboration, review and integrity

| Feature | Where | Backend | Human approval point |
| --- | --- | --- | --- |
| Researcher → Builder → Reviewer agents | Project → AI team | `POST /api/projects/{id}/agents/run`, `POST /api/agents/{id}/decide`, `GET /api/projects/{id}/agents` | Owner approves Researcher and Builder output; the expert decides on the Reviewer's recommendation. Only approved output is handed on. |
| Expert approves proposed team members | Project → Scope and team (as the expert) | `POST /api/projects/{id}/members/{uid}/expert-review`, `.../sponsor-recheck` | Expert: approve, request review (back to sponsor) or reject with a reason. Work cannot start until done. |
| AI-content analysis + None/Low/Medium/High declaration | Workspace (contribution form and table) | `POST /api/projects/{id}/contributions`, `POST /api/contributions/{id}/ai-review` | Expert confirms the declaration or corrects the share. A flag never penalises by itself. |
| "Why did this person receive credit?" | Workspace → Why credit? | `GET /api/contributions/{id}/credit-why` | Shows owner, AI share, agent, approval, review, acceptance, credit and ledger entries. |
| Watermarked files with per-viewer copy IDs | Workspace → Download watermarked CSV; Sprints → watermarked PDF | `GET /api/projects/{id}/dataset.csv`, `GET /api/milestones/{id}/deliverable.pdf` | Every issue and download is logged (`file_copies`, ledger, access log). |
| Leak trace by copy ID (PoC) | Admin → Leak tracing (paste text or attach PDF/CSV) | `POST /api/projects/{id}/leak-check` | Admin investigates; the trace shows which issued copy, not who shared it. |
| Anti-collusion monitor | Admin → Anti-collusion monitor | `POST /api/admin/collusion/scan`, `POST /api/admin/collusion/{id}/decide` | Admin clears or escalates with a written note. Never an automatic verdict. |
| Sprint results collected while contributing | Workspace → "Result this work shows" (optional); Sprints → submit form fills itself | `POST /api/projects/{id}/contributions` (`evidence`), `GET /api/milestones/{id}/evidence` | Values like "86.4% accuracy", "1.4 s", "Rs 4,800" or "report attached" are read from each contribution, or declared by its author, and logged (EVIDENCE). At submit, the team checks and can correct each value; each shows the contribution and ledger entry it came from. Empty fields are taken from the evidence on the server. |
| Trust & AI stress test (9 live tests) | Trust & AI stress test (admin) | `POST /api/stress/{test}` | Runs the real checks on a labelled synthetic sandbox project. |

## Corner cases

These corner cases are handled:


| Case | How to show it |
| --- | --- |
| Student quits midway | Charter → Decline and exit. Credit kept, access revoked; their work in the open sprint is reviewed and paid pro-rata at its Fair Swap. |
| Sponsor goes silent | Sprints shows the auto-accept time (72 h, checked by the server). Admin: Demo: fast-forward the window. |
| Research fails | Make a sprint an exploration sprint before it starts; submit a documented negative result; it is paid and credited; rejection is only allowed if documentation is missing. |
| AI wrote most of it | AI label on every contribution; credit goes to the human owner. |
| Unfair rejection | Rejection must name a failed target and a reason; revise twice or dispute; admin decides from ledger evidence. |
| Contribution gaming | Split by blind-review impact weights, not counts. |
| Expected pay on unpaid project | ₹0 on every card; separate acknowledgement of the engagement model at acceptance. |
| Paid becomes unpaid | New charter version; locked escrow is refunded (ESCROW_REFUNDED); re-accept or leave with credit; restoring paid terms needs the sprint re-funded. |
| Unpaid work commercialised | Charter → Commercialisation clause → Declare commercial use: 5% of revenue, split by research credit. |
| Under 18 | Guardian consent required before joining a paid project (Sneha). |
| Accepted work found copied later | Workspace → Challenge: credit frozen; Admin restores or revokes; revoke adds a correction entry and a clawback. |

## Design changes, and why

- **Focus area moved from A to C.** Reward, credit and governance logic is the most complete and best enforced part; trust features support it.
- **Engagement models:** stipend/honorarium and institutional credit added next to funded and knowledge-sharing.
- **Charter:** now states schedule, people (roles, eligibility, time), authorship, data sensitivity, negative results, mediation and clawback.
- **Data sensitivity labels** decide which AI model may see project content (Confidential and Restricted: self-hosted only).
- **Verified Research Credit**, separate from money and reputation, backed by ledger entries, with challenge, freeze, restore and revoke.
- **Ledger entries are signed** (HMAC) so a rebuilt chain is detected, and restores and corrections are recorded as new entries.
- **Security hardening** after an internal audit (see below).

## Security: what is enforced and what is a demo shortcut

Enforced by the server: the access gate (brief, workspace, dataset), sponsor sees no work before acceptance, escrow before work,
every member accepts the current charter before work, verified identity to post or apply, guardian consent for minors,
conflict-of-interest blocking, expert leads need verification level 2, flagged work blocks submission, only the owner approves
agent output, AI-use declaration required, rejection needs a failed target, auto-accept only after the window, payouts and credit
freeze when the ledger fails verification, dataset download limit (5) with every download logged, access log for protected views,
token expiry (12 h, tokens without an expiry are refused), PBKDF2 password hashing, one account per email (case-insensitive),
a brake on password guessing (5 wrong tries in 5 minutes → wait), no secret written in the code (`RV_SECRET` of 32+ characters or a
random key kept in `backend/.app_secret`), money operations in single transactions (a double click never pays twice),
bounded numeric inputs, zip-bomb-safe resume parsing, and leak marks keyed with a server secret so nobody can forge a teammate's.

Demo shortcuts, all switched off by `DEMO_MODE=0`: "Viewing as" (log in as anyone without a password) and the public user list;
demo buttons (accept for every member, add teammates' work, leaked file, tamper and restore, fast-forward the acceptance window,
reset). Each needs the right role (sponsor or admin) even in demo mode.

## Architecture

- `frontend/` React + Vite, role-based screens.
- `backend/main.py` FastAPI. Every route passes the access gate. Every change writes a ledger entry.
- `backend/ledger.py` append-only SHA-256 hash chain; every entry HMAC-signed; `verify()` recomputes hashes and signatures.
- `backend/rewards.py` split engine; every rupee has an explanation. Percentages live in the charter.
- `backend/credits.py` research-credit rules and levels.
- `backend/ai.py` scoping and workspace agents (Gemini when allowed, built-in otherwise). Agents return text for a human to approve; they have no tools.
- `backend/integrity.py` TF-IDF similarity against a reference set and every other member's work; trap records; prompt-injection detection.
- `backend/seed.py` synthetic users and five projects (funded, knowledge-sharing, a completed funded project, stipend, institutional credit).

## Simplifications (what production would use)

| Mocked here | Production |
| --- | --- |
| Escrow and payouts as database rows | Licensed payment-escrow partner |
| Admin clicks "Verify ID" / "Verify institution" | KYC provider, institute SSO or email verification |
| Similarity against a small reference set plus platform work | Plagiarism API |
| AI-content likelihood from heuristic signals (uniformity, phrasing, style) | A trained AI-text classifier, still used only to trigger human review |
| Anti-collusion rules over review and contribution records | Graph-based anomaly detection over a larger history |
| Copy IDs in CSV headers, zero-width fingerprints, trap rows, PDF watermark and metadata | Robust invisible watermarking that survives re-typing and screenshots |
| Ledger key in a local file | Key in a KMS/HSM; latest hash anchored daily to a public chain |
| "Self-hosted model" is the built-in answer engine | A model hosted on our own servers (for example an open-weights model) |
| Auto-accept checked when someone claims it | A scheduled job that accepts at the deadline |
| Result detection by pattern matching (number + unit near the target's words) | Structured result files (for example an evaluation JSON) attached to each contribution |
| SQLite | PostgreSQL |

All people, money and data are synthetic.

## Pilot readiness, verifiable records and fairness fixes

**Pilot readiness.** Admins and sponsors create single-use invite links (`#/join/...`); the invite decides the role, can be
locked to one email and expires. `INVITE_ONLY=1` turns off open sign-up. Admins issue password links (`#/reset/...`); a new
password ends every old session. A fresh non-demo database starts empty with one admin and prints a setup link. The Admin page
shows pilot numbers by week (active users, contributions, accepted sprints, money released).

**Verifiable Research Record.** Every project can export a signed trust report (JSON and PDF) covering the charter versions,
team, results, contribution hashes, payouts, disputes and ledger head; the confidential brief is never included, only its hash.
Credentials download as W3C Verifiable Credentials 2.0 (`vc+jwt`, EdDSA) with a `did:web` issuer
(`/.well-known/did.json`) and a revocation status URL. A signed daily checkpoint lists every project's ledger head. The public
**Check a record** page (`#/check`) and `tools/verify_record.py` (offline, needs only the public key) verify any of these files.
The ledger is tamper-evident, not tamper-proof: a saved checkpoint or report exposes a later rewrite.

**Fixes for problems people report on other platforms**

| Problem people report elsewhere | What ResearchVault does |
| --- | --- |
| Fees found out only at payout | "Where the money goes" breakdown for every sprint, visible to sponsor and team before escrow is locked |
| Work thrown away when a sponsor changes scope | Cancelling a sprint after work was submitted pays a 50% kill fee from escrow; the work stays with its authors. A sponsor cannot switch a project to unpaid to pull back money for submitted work |
| Unequal effort in student teams | Students split 100 points between teammates; the expert sees averages only (never who gave what) and a flag for anyone rated far below an even share. Advisory: the blind review still decides |
| Fake internship and research offers | Public offer check by project number or invite link: verified sponsor, money actually in escrow, record intact, and a reminder that ResearchVault never charges students to join |
| Authorship disputes | Already covered: the charter fixes authorship order before work starts and every member must accept it |
| Long publication embargoes | The sponsor can set an embargo of 0 to 12 months, never more |
| Senior people taking most of the money | Students always receive at least 50% of every sprint, and at least 20% of their pool is shared equally |
| Careless or biased reviews | Rule-based checks before a review counts: weight for someone with no work, a contributor given 0%, scores that contradict weights, weights far from teammates' ratings, or a large share to someone from the expert's own organisation. The expert can confirm anyway; the confirmation is recorded for the admin |

## Production readiness and roadmap

This is a working prototype, not a commercial product. Passing tests does not make it ready for real customers or real money.

| Area | Now | Needed for production |
| --- | --- | --- |
| Login sessions | Done: HttpOnly, SameSite=Lax cookie (Secure over HTTPS) with a double-submit CSRF check | Server-side session list to sign out one device |
| API access | Done: no other website allowed unless listed in `CORS_ORIGINS` | – |
| Page security | Done: Content-Security-Policy (scripts only from the site), HSTS over HTTPS, no framing | Self-host the Google fonts to drop the last outside source |
| Passwords | Done: Argon2id (19 MiB, 2 passes); old PBKDF2 hashes are upgraded at the next login | – |
| Payments and escrow | Simulated | Compliant payment provider and a licensed escrow partner |
| Database | SQLite; old unsigned ledger entries show as broken | PostgreSQL and a one-time signed migration |
| Reliability | Project and Dashboard pages can stay on "Loading" if the server fails | Retry and recovery |

**Planned phases** (phase 1 is built; the others are not)

1. **Security hardening (built):** cookie sessions with CSRF check, restricted CORS, CSP and Argon2id passwords.
2. **Financial infrastructure:** compliant payments, escrow partnership and transaction reconciliation.
3. **AI improvements:** more reliable research evaluation, plagiarism detection and explainable scoring.
4. **Scalability:** Redis, monitoring, backups, logging and recovery.
5. **Real-world validation:** a pilot with universities, research teams and sponsors, with feedback and measured reliability.

## Quality: ECC review, tests and CI

The project is set up for **ECC (Everything Claude Code)** by Affaan Mustafa (MIT, github.com/affaan-m/ECC): `.claude/settings.json`
offers the ECC plugin, `.claude/rules/ecc/` holds its rules for Python/FastAPI, React and web, and `CLAUDE.md` says which ECC agent
reviews which part. ECC's security, FastAPI/Python, React and database reviewers were run on the whole codebase; every confirmed
finding was reproduced with a failing test first and then fixed. See [docs/ECC_REVIEW.md](docs/ECC_REVIEW.md).

```
cd backend && pip install -r requirements-dev.txt && python -m pytest -q --cov=. --cov-fail-under=80
cd frontend && npm run lint
```

176 backend tests (unit, API, security, corner cases, the 9 stress-test attacks, pilot, verifiable records, fairness and hardening), 84% line coverage of the backend. GitHub Actions
(`.github/workflows/ci.yml`) runs the tests, Python lint, ESLint and the production build on every push.

## AI tools used

- Claude (Anthropic) helped design the system and write the code and documentation.
- ECC (Everything Claude Code) agents and rules were used to review the code and drive the test-first fixes.
- Gemini API is used at runtime by the scoping and workspace agents.
