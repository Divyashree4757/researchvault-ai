import React, { useEffect, useState } from 'react'
import {
  GraduationCap, BadgeCheck, ShieldCheck, ShieldAlert, ArrowRight, ChevronDown, ChevronUp, Link2, RefreshCw,
  Snowflake, Ban, PauseCircle, Info, X, Sparkles, FileText, Award, Star, IndianRupee,
} from 'lucide-react'
import { api, inr, MODEL_NAME } from '../api.js'
import { useApp, Btn, Pill, Alert } from '../ui.jsx'
import { go } from '../App.jsx'

// Research credit is academic recognition, never money. All numbers come from /api (calculate_verified_credit).
const STATUS = {
  verified: ['Verified', 'ok', BadgeCheck],
  under_review: ['Under review', 'warn', Snowflake],
  paused: ['Verification paused', 'bad', PauseCircle],
  revoked: ['Revoked', '', Ban],
}

export function StatusPill({ status }) {
  const [label, tone, Icon] = STATUS[status] || STATUS.verified
  return <Pill tone={tone} icon={Icon}>{label}</Pill>
}

export function WhatIsCredit() {
  const [open, setOpen] = useState(false)
  return (
    <span className="credit-info">
      <button type="button" className="why-btn" aria-expanded={open} onClick={e => { e.stopPropagation(); setOpen(!open) }}><Info size={11} /> What is this?</button>
      {open && (
        <div className="why-box" role="note">
          <b>Verified Research Credit</b>
          <div className="why-line ok">Academic recognition for research work that was reviewed, accepted at a Fair Swap and written to the ledger.</div>
          <div className="why-line">Not money: payment is shown separately. Not reputation: reputation scores quality and reliability.</div>
          <div className="why-line bad">Applying, being matched, joining a team or rejected work never earns credit.</div>
        </div>)}
    </span>
  )
}

export function LevelBar({ level, points, dark }) {
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row between small"><b className="row" style={{ gap: 6 }}><GraduationCap size={14} />{level.name}</b>
        <span className={dark ? '' : 'muted'}>{level.next ? `${points} / ${level.next} credits` : `${points} credits · top level`}</span></div>
      <div className={'lvl' + (dark ? ' dark' : '')}><i style={{ width: level.progress + '%' }} /></div>
      <span className={'small ' + (dark ? 'lvl-note' : 'muted')}>{level.next ? `${level.to_next} credits to ${level.next_name}` : 'Highest level reached'}</span>
    </div>
  )
}

/* ---------- Dashboard: the main credit card ---------- */
export function CreditCard({ credit }) {
  const c = credit
  const empty = !c.verified && !c.historical
  return (
    <div className="credit-card">
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <span className="eyebrow row" style={{ color: 'var(--gold-bright)', gap: 6 }}><GraduationCap size={15} />Verified Research Credit</span>
        <WhatIsCredit />
      </div>
      <div className="row" style={{ alignItems: 'baseline', gap: 10 }}>
        <span className="credit-num" key={c.verified}>{c.verified}</span><span className="credit-unit">credits</span>
      </div>
      {empty ? <p className="small" style={{ margin: 0, color: 'var(--navy-muted)' }}>Complete and verify research contributions to earn credit.</p> : (
        <ul className="credit-checks">
          <li><BadgeCheck size={14} />{c.counts.contributions} verified contribution{c.counts.contributions === 1 ? '' : 's'}</li>
          <li><BadgeCheck size={14} />{c.counts.milestones} accepted sprint{c.counts.milestones === 1 ? '' : 's'}{c.counts.milestones && !c.counts.contributions ? ' (as reviewer)' : ''}</li>
          <li><BadgeCheck size={14} />{c.counts.projects_completed} project{c.counts.projects_completed === 1 ? '' : 's'} completed</li>
        </ul>)}
      {c.paused > 0 && <div className="credit-warn"><ShieldAlert size={14} />Credit verification paused for {c.paused} credits</div>}
      {c.under_review > 0 && <div className="credit-warn soft"><Snowflake size={14} />{c.under_review} credits under review</div>}
      <LevelBar level={c.level} points={c.verified} dark />
      <div><Btn kind="gold" onClick={() => go('credits')}>View credit details<ArrowRight size={15} /></Btn></div>
    </div>
  )
}

/* ---------- Dashboard: three separate concepts ---------- */
export function ImpactCard({ credit, reputation, earned, role }) {
  return (
    <div className="card stack">
      <h3>My research impact <small>three separate measures</small></h3>
      <div className="impact">
        <div><span className="v">{credit.verified}</span><span className="l"><GraduationCap size={13} />Research credits</span></div>
        <div><span className="v">{credit.counts.projects}</span><span className="l"><FileText size={13} />Projects</span></div>
        <div><span className="v">{credit.counts.contributions}</span><span className="l"><Award size={13} />Contributions</span></div>
      </div>
      <div className="impact-row"><span className="row"><Star size={14} />Reputation</span><b>{reputation ? `${reputation.total}/100` : 'New'}</b>
        <span className="small muted">quality and reliability of accepted work</span></div>
      <div className="impact-row"><span className="row"><IndianRupee size={14} />{role === 'expert' ? 'Fees earned' : 'Money earned'}</span><b>{inr(earned)}</b>
        <span className="small muted">payment from escrow, kept separate from credit</span></div>
    </div>
  )
}

/* ---------- Dashboard: "credit earned" moment ---------- */
export function CreditNotice({ award, uid }) {
  const key = 'rv_credit_seen_' + uid
  const read = () => { try { return Number(localStorage.getItem(key) || 0) } catch { return 0 } }
  const [seen, setSeen] = useState(read)
  if (!award || award.id <= seen) return null
  const mark = () => { try { localStorage.setItem(key, String(award.id)) } catch { /* private window */ } setSeen(award.id) }
  return (
    <div className="credit-notice" role="status">
      <span className="burst"><GraduationCap size={22} /></span>
      <div style={{ minWidth: 0 }}>
        <span className="eyebrow" style={{ color: 'var(--gold)' }}>Research credit earned</span>
        <div className="serif" style={{ fontSize: 22, lineHeight: 1.2 }}>+{award.credits} Verified Research Credits</div>
        <div className="small">Reason: {award.reasons.join(' · ')}</div>
        <div className="small muted">Project: {award.project} · Evidence: ledger entry #{award.seq}</div>
      </div>
      <div className="row" style={{ alignSelf: 'center' }}>
        <Btn kind="primary" icon={Link2} onClick={() => { mark(); go('credits/' + award.credit_id) }}>View evidence</Btn>
        <button className="btn ghost small" aria-label="Dismiss" onClick={mark}><X size={15} /></button>
      </div>
    </div>
  )
}

/* ---------- Credit details page ---------- */
export default function CreditsPage({ openId }) {
  const { tick, toast, user } = useApp()
  const [d, setD] = useState(null)
  const [open, setOpen] = useState(openId || null)
  useEffect(() => { api('/me/credits').then(setD).catch(e => toast(e.message, true)) }, [tick, toast])
  useEffect(() => {
    if (!openId || !d) return
    setOpen(openId)
    setTimeout(() => document.getElementById('credit-' + openId)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150)
  }, [openId, d])
  if (!d) return <p className="muted">Loading your credit…</p>
  if (user.role === 'sponsor' || user.role === 'admin') {
    return <Alert tone="info" icon={Info} title="Research credit is earned by researchers">Sponsors and admins do not earn research credit. Students and experts earn it when their work is accepted at a Fair Swap.</Alert>
  }
  return (
    <>
      <div className="page-head">
        <div><div className="eyebrow row" style={{ gap: 6 }}><GraduationCap size={14} />Verified Research Credit</div>
          <h1>{d.verified} credits</h1>
          <p className="sub" style={{ margin: '4px 0 0' }}>Every credit below comes from accepted work and points to its ledger entry. Nothing here is typed in by hand.</p></div>
        <Btn kind="gold" icon={Award} onClick={() => go('passport')}>Research Passport</Btn>
      </div>
      {d.paused > 0 && (
        <Alert tone="bad" icon={ShieldAlert} title="⚠ Credit verification paused">
          Your historical credit exists, but verification is currently unavailable because the project ledger has been tampered with. {d.paused} credits are not counted as verified until the ledger is restored.
        </Alert>)}
      {d.under_review > 0 && <Alert tone="warn" icon={Snowflake} title={`${d.under_review} credits under review`}>Someone challenged accepted work. Those credits are frozen, not deleted, until an admin restores or revokes them.</Alert>}
      <div className="grid g3">
        <div className="card stack"><span className="eyebrow">Level</span><LevelBar level={d.level} points={d.verified} /></div>
        <div className="card stack">
          <span className="eyebrow">Totals</span>
          <div className="row between small"><span>Verified</span><b>{d.verified}</b></div>
          <div className="row between small"><span>Under review</span><b>{d.under_review}</b></div>
          <div className="row between small"><span>Verification paused</span><b>{d.paused}</b></div>
          <div className="row between small"><span>Revoked after review</span><b>{d.revoked}</b></div>
        </div>
        <div className="card stack">
          <span className="eyebrow">How credit is earned</span>
          {d.rules.map(r => <div key={r.label} className="row between small"><span>{r.label}</span><b>+{r.points}</b></div>)}
        </div>
      </div>
      {!d.projects.length ? (
        <div className="card stack" style={{ alignItems: 'center', textAlign: 'center', padding: 36 }}>
          <GraduationCap size={30} color="var(--gold)" />
          <h2 className="serif" style={{ fontSize: 22 }}>0 credits</h2>
          <p className="muted" style={{ margin: 0 }}>Complete and verify research contributions to earn credit. Applying or joining a team does not count.</p>
          <Btn onClick={() => go('projects')}>Browse projects</Btn>
        </div>
      ) : d.projects.map(g => (
        <div key={g.project_id} className="card stack credit-project">
          <div className="row between">
            <div style={{ minWidth: 0 }}><span className="eyebrow">Project</span><h3 style={{ margin: '2px 0' }}>{g.title}</h3>
              <span className="small muted">Role: {g.role} · {MODEL_NAME[g.model] || g.model}{g.status === 'completed' ? ' · completed' : ''}</span></div>
            <div className="row">
              <Pill tone={g.ledger_ok ? 'ok' : 'bad'} icon={g.ledger_ok ? ShieldCheck : ShieldAlert}>{g.ledger_ok ? 'Ledger intact' : 'Ledger broken'}</Pill>
              <span className="credit-total">{g.verified}<small> credits</small></span>
            </div>
          </div>
          <div className="credit-list">
            {g.items.map(it => (
              <div key={it.id} id={'credit-' + it.id} className={'credit-item ' + it.status + (open === it.id ? ' open' : '')}>
                <div className="credit-row">
                  <span className={'credit-pts ' + it.status}>+{it.points}</span>
                  <div style={{ minWidth: 0 }}>
                    <b>{it.reason}</b>
                    <div className="small muted">{it.label}{it.milestone && !it.reason.includes(it.milestone) ? ` · ${it.milestone}` : ''} · {it.date.slice(0, 10)} · {it.role}</div>
                    {it.status !== 'verified' && <div className="small" style={{ marginTop: 2 }}>{it.status_message}{it.note ? ` ${it.note}` : ''}</div>}
                  </div>
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    <StatusPill status={it.status} />
                    <a className="seq-chip" href={`#/projects/${g.project_id}/ledger`} title="Ledger entry">#{it.ledger_seq}</a>
                    <Btn kind="small" onClick={() => setOpen(open === it.id ? null : it.id)}>{open === it.id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}View evidence</Btn>
                  </div>
                </div>
                {open === it.id && <Evidence id={it.id} />}
              </div>))}
          </div>
          <div className="row between small"><span className="muted">Project total (verified)</span><b>{g.verified} credits</b></div>
        </div>))}
    </>
  )
}

function Entry({ e, highlight }) {
  if (!e) return null
  return (
    <div className={'ev-entry' + (highlight ? ' hl' : '')}>
      <div className="row between"><span className="row"><span className="seq-chip">#{e.seq}</span><span className="mono small" style={{ color: 'var(--gold)' }}>{e.type}</span></span><span className="small muted">{e.ts}</span></div>
      <div className="small" style={{ marginTop: 4 }}>{e.text}</div>
      <div className="hs">prev {e.prev_hash.slice(0, 16)}… → hash {e.hash.slice(0, 16)}…</div>
    </div>
  )
}

function Evidence({ id }) {
  const { toast, tick } = useApp()
  const [d, setD] = useState(null)
  const [check, setCheck] = useState(null)
  useEffect(() => { api(`/credits/${id}/evidence`).then(setD).catch(e => toast(e.message, true)) }, [id, tick, toast])
  if (!d) return <p className="small muted" style={{ padding: '8px 0 0 52px' }}>Loading evidence…</p>
  const v = check || d.verify
  const verify = async () => {
    try {
      const r = await api(`/projects/${d.project.id}/ledger/verify`)
      setCheck(r); toast(r.ok ? `Ledger verified. ${r.message}` : `Integrity check failed at entry #${r.broken_at}`, !r.ok)
    } catch (e) { toast(e.message, true) }
  }
  return (
    <div className="credit-evidence">
      <div className="grid g2" style={{ gap: 14 }}>
        <div className="stack" style={{ gap: 8 }}>
          <span className="eyebrow">How this credit was earned</span>
          {d.contribution && (
            <div className="small"><b>{d.contribution.title}</b> · file hash <span className="mono">{d.contribution.file_hash.slice(0, 14)}…</span> · Human {d.contribution.human_pct}% · AI {d.contribution.ai_pct}% · {Math.round(d.contribution.similarity * 100)}% similar</div>)}
          {d.milestone && <div className="small"><b>{d.milestone.title}</b> · {d.milestone.status}{Object.keys(d.milestone.metrics || {}).length ? ' · ' + Object.entries(d.milestone.metrics).map(([k, x]) => `${k}: ${x}`).join(' · ') : ''}</div>}
          <div className="ev-steps">
            {d.steps.map(s => (
              <div key={s.label} className={'ev-step' + (s.entry ? ' ok' : '')}>
                <span className="dot">{s.entry ? '✓' : '·'}</span><span>{s.label}</span>{s.entry && <span className="seq-chip">#{s.entry.seq}</span>}
              </div>))}
            <div className="ev-step ok gold"><span className="dot">✓</span><span>Research credit awarded</span>{d.award && <span className="seq-chip">#{d.award.seq}</span>}</div>
          </div>
        </div>
        <div className="stack" style={{ gap: 8 }}>
          <span className="eyebrow">Ledger entry behind this credit</span>
          <Entry e={d.award} highlight />
          {d.changes.map(e => <Entry key={e.seq} e={e} />)}
          <div className={'alert ' + (v.ok ? 'ok' : 'bad')} style={{ padding: '8px 12px' }}>{v.ok ? <ShieldCheck size={16} /> : <ShieldAlert size={16} />}<div className="small">{v.ok ? v.message : `Verification paused: ${v.message}`}</div></div>
          <div className="row">
            <Btn kind="small" icon={RefreshCw} onClick={verify}>Verify ledger now</Btn>
            <Btn kind="small" icon={Link2} onClick={() => go(`projects/${d.project.id}/ledger`)}>Open project ledger</Btn>
            {d.contribution && <Btn kind="small" icon={Sparkles} onClick={() => go(`projects/${d.project.id}/proof`)}>Proof graph</Btn>}
          </div>
        </div>
      </div>
    </div>
  )
}
