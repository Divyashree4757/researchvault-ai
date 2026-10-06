# ResearchVault AI

Trusted research collaboration for sponsors, experts and students: blind review, Fair Swap,
accountable AI agents, a signed hash-chained ledger and verified research credit.
Gardenia 2K26 Hackathon · Collaborative Research Ecosystem.

**Focus area: C. Fair rewards and governance**, built on a trust-and-integrity layer (A).
"Most platforms store the work. ResearchVault stores the proof behind the work."

## Run it

Needs Python 3.10+ and Node.js 18+.

**Terminal 1: backend**
```
cd backend
python -m venv .venv
source .venv/bin/activate        (Windows: .venv\Scripts\activate)
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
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
- `DEMO_MODE=1` (default) turns on presenter shortcuts. Set `0` for anything real (see Security).
- `LEDGER_KEY`, `RV_SECRET`, `PUBLIC_URL`: see the comments in the file.

All demo accounts use the password `demo1234`. "Reset demo data" on the login or Admin page starts over.

## Demo story (5 minutes)

Use "Viewing as" at the top right to switch people.

1. **Post** (Priya, sponsor): the retinopathy project. Charter v1 is public; the brief is sealed (outsider Rohan sees only its hash).
2. **Scope and match**: Run scoping agent → Approve → Run matching agent. Expert E02 is blocked for a declared conflict. Why? on each match % explains the score. Confirm team.
3. **Charter**: every clause from the handout is listed. Try: cut payment to ₹0 → change alert, re-acceptance needed → Restore funded terms → accept (demo shortcut records each member).
4. **Fund**: Sprints → Lock ₹1,00,000 in escrow. No money, no work.
5. **Work** (Ananya): Workspace. The agent runs on the self-hosted model because the data is Confidential. Ask agent → Approve and credit to me (AI label). Load file with hidden instruction → blocked and logged. Add a contribution: the AI-use declaration is required. Demo: add teammates' work (one copied, flagged 89%).
6. **Catch** (Dr. Meera): Workspace → Reviewed: clear.
7. **Submit** (Ananya) → **Blind review** (Dr. Meera, 50/30/20) → **Fair Swap** (Priya approves): ₹25,783 / ₹18,643 / ₹15,074 / ₹25,500, every line explained (Why?), names revealed, certificates and research credit issued.
8. **Unpaid project** (Prof. Kavita): second project → Approve → certificates and credit, ₹0.
9. **Proof tab**: Prove this project (13/13), Time Machine, Proof Graph, What if?, AI Red-Team (5/5).
10. **Verify** (Admin): Ledger → Demo: edit an old entry → integrity fails, payouts frozen. Restore → a LEDGER_RESTORED entry records the incident. Try "edit and re-hash the chain": the signatures still catch it.
11. **Leak** (Admin): Demo: load a leaked file → Trace leak → traced to one member's copy. Ledger tab → Access log shows who opened what, and who was refused.
12. **Passport** (Ananya): research credit, reputation, QR code → scan with a phone → public list of her verified contributions.

## Corner cases (panel twist)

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

## What changed after Round 2, and why

- **Focus area moved from A to C.** Reward, credit and governance logic is the most complete and best enforced part; trust features support it.
- **Engagement models:** stipend/honorarium and institutional credit added next to funded and knowledge-sharing (the handout lists four).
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
token expiry (12 h), PBKDF2 password hashing, one account per email.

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
| Similarity against a small reference set plus platform work | Plagiarism API and AI-text detection |
| Watermark overlay on previews; trap rows in datasets | Invisible per-viewer watermarking of files |
| Ledger key in a local file | Key in a KMS/HSM; latest hash anchored daily to a public chain |
| "Self-hosted model" is the built-in answer engine | A model hosted on our own servers (for example an open-weights model) |
| Auto-accept checked when someone claims it | A scheduled job that accepts at the deadline |
| SQLite | PostgreSQL |

All people, money and data are synthetic.

## AI tools used

- Claude (Anthropic) helped design the system and write the code and documentation.
- Gemini API is used at runtime by the scoping and workspace agents.
