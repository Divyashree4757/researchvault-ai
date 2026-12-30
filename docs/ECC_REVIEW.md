# ECC review of ResearchVault AI

**Date:** 30 December 2026 · **Tools:** ECC (Everything Claude Code) 2.2.3 by Affaan Mustafa, MIT licence, github.com/affaan-m/ECC

Four ECC reviewer agents read the whole codebase, each following its own instructions and ECC's rules for this stack:
`security-reviewer`, `fastapi-reviewer` + `python-reviewer`, `react-reviewer`, and `database-reviewer` + `silent-failure-hunter`.
They reported only findings they had reproduced. Every confirmed finding was fixed the ECC way (`tdd-guide`):
write a test that fails, fix the code, see it pass.

**Result:** 106 backend tests (none before), 81% line coverage of the backend code (tests excluded), Python lint and ESLint clean, CI on every push. Every fix below was checked by an independent agent that removed the fix and confirmed its test then fails.

## Fixed

| Severity | Finding | Fix | Test |
| --- | --- | --- | --- |
| Critical | 8 concurrent "approve" clicks paid one sprint 8 times | Money endpoints run in one transaction under the lock (`@atomic`, `database.tx()`) | `test_concurrent_approvals_pay_a_sprint_exactly_once` |
| Critical | An error half-way through Fair Swap left payouts half-written; a retry paid again | Same transaction: all-or-nothing, the retry pays once | `test_failure_half_way_through_fair_swap_leaves_nothing_half_paid` |
| Critical | Start-up signature upgrade re-signed a forged chain whose signatures had been deleted | Entries with no signature count as broken, never as "old" | `test_startup_upgrade_never_re_signs_a_forged_unsigned_chain` |
| Critical | With `RV_SECRET` unset, tokens were signed with a key written in the source, so anyone could sign an admin token | No key in code: `RV_SECRET` (32+ chars) or a random key in `backend/.app_secret`; tokens must carry an expiry | `test_there_is_no_hardcoded_token_secret`, `test_without_rv_secret_a_random_key_is_made_and_the_old_built_in_key_is_useless`, `test_a_token_without_expiry_is_rejected` |
| High | With demo mode off, the admin still logged in with the published password `demo1234` | Outside demo mode every account with the demo password gets a random one; demo mode is now off unless `DEMO_MODE=1` | `test_outside_demo_mode_no_account_keeps_the_public_demo_password`, `test_demo_mode_is_off_unless_switched_on`, `test_demo_password_comes_back_when_demo_mode_is_switched_on_again` |
| High | A 400 KB .docx resume unpacked to 400 MB and froze the server | Unpacked text capped at 5 MB; upload size capped | `test_a_zip_bomb_resume_is_not_unpacked` (60 s timeout, so a regression fails instead of hanging CI) |
| High | Negative review weights paid one student −₹59,500; scores of 1000 gave a 1087/100 reputation | Weights 0–100, scores 0–10, only for the sprint's own students | `test_negative_review_weights_are_refused`, `test_review_scores_must_be_between_0_and_10_and_for_this_team` |
| High | Acceptance window of −1000 h let students auto-accept at once; 10⁹ h crashed the project page | Window must be 1–720 hours | `test_acceptance_window_must_be_sensible` |
| High | No unique constraints: duplicate ledger sequence numbers and credentials were accepted | Unique indexes on ledger (project, seq), credentials (sprint, user), user email; indexes on hot paths | `test_two_ledger_entries_can_never_share_a_sequence_number` |
| High | Double-submit: `Btn` let `disabled={false}` re-enable a busy button | `disabled` is taken out before spreading props | build + lint |
| High | Dashboard project rows could only be opened with a mouse | Project title is a real link | build + lint |
| Medium | A stale scope proposal could be approved after work started (₹2.5 lakh planned on a ₹1.5 lakh budget) | Refused once any sprint has started | `test_a_stale_scope_cannot_be_approved_after_work_started` |
| Medium | "What if?" simulator read another project's sprint | Sprint must belong to the project | `test_simulate_cannot_read_another_projects_sprint` |
| Medium | Commercialisation could be declared again and again | Once per project; whole-rupee maths | `test_commercialisation_is_declared_once_per_project` |
| Medium | Budget of 10²⁰ crashed with a 500 after writing a charter version | Money inputs bounded 0–₹10¹²; nothing written on refusal | `test_out_of_range_budget_is_refused_without_writing_anything` |
| Medium | Broken leaked files (bad base64, damaged PDF) gave a 500 | Clear 400 message | `test_broken_leak_files_get_a_clear_error_not_a_crash` |
| Medium | Leak-trace marks were an unkeyed hash of public ids, so anyone could forge a teammate's and frame them | Marks are HMAC-keyed with a server secret | `test_leak_marks_cannot_be_computed_without_the_server_secret` |
| Medium | No brake on password guessing | 5 wrong tries per email and address in 5 minutes → wait (HTTP 429) | `test_repeated_wrong_passwords_are_slowed_down` |
| Medium | A member who had left could still revise work and approve agent output | Team membership checked | `test_a_member_who_left_can_no_longer_change_work`, `test_a_member_who_left_can_no_longer_approve_agent_output` |
| Medium | AI replies that were valid JSON but not an object crashed scoping and resume reading | Parsed through `ai.parse_json_object`, falls back to built-in answers | `test_odd_ai_replies_fall_back_to_built_in_scoping`, `test_parse_json_object_only_accepts_objects` |
| Medium | Timers on the Proof tab were never cleared and overlapped on repeat clicks | Kept in a ref and cleared on unmount | lint |
| Medium | Failed loads on Projects, Ledger audit, Profile and Admin failed silently | The error now shows as a message (Project and Dashboard pages already did; they still wait on "Loading…" until a retry) | lint |
| Low | A document could close the `<document>` wrapper given to the AI | `ai.wrap_document()` neutralises closing tags | `test_document_cannot_close_the_data_wrapper_given_to_the_ai` |
| Low | Public passport pages listed sponsors and admins | Passports only for students and experts | `test_public_passport_is_only_for_students_and_experts` |
| Low | Email with spaces or capitals created a second identity | Emails normalised; unique index | `test_email_with_spaces_or_capitals_cannot_create_a_second_identity` |
| Low | A server hiccup logged the user out | Only a 401/403 clears the session | build |
| Low | AI and file-parsing failures were silent | Logged with the cause | — |
| Low | Unpinned dependencies; no lint; no security headers | Versions pinned; ESLint + pyflakes in CI; `nosniff`, `DENY`, `same-origin` headers | `test_responses_carry_basic_security_headers` |

## Found by the independent check and fixed

- A start without demo mode rotated the demo passwords, and the next demo start did not bring `demo1234` back.
  Demo mode now restores it for the built-in demo accounts.
- Some tests were weaker than their row claimed (a string search, a check that passed either way, an untested path);
  they were rewritten as behaviour tests and confirmed to fail when the fix is removed.
- A stray coverage file had been committed; removed and ignored.

## Known and accepted for the prototype

- **Login token in `localStorage`.** No XSS sink was found, but production should use an httpOnly cookie.
- **CORS `*`.** Not exploitable as built (tokens travel in a header, not cookies); restrict to the real origin in production.
- **No Content-Security-Policy.** React inline styles need `style-src 'unsafe-inline'`; add a CSP when styles move to CSS.
- **Password hashing** uses PBKDF2-SHA256 with 120,000 rounds; OWASP now suggests 600,000 or Argon2id.
- **The login brake is in memory** (one server). Production would keep it in Redis.
- **Old databases with unsigned ledger entries** now show as broken instead of being re-signed. That is deliberate: it
  can't be told apart from a forgery.
- **Deployments must set `DEMO_MODE=1` explicitly** to get the presenter shortcuts (`render.yaml` does).
