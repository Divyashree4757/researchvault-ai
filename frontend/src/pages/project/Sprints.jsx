import React, { useEffect, useState } from 'react'
import { Ban, Users, ReceiptText, Lock, Unlock, Wallet, Send, Gavel, Clock, FileCheck2, BadgeIndianRupee, IdCard, Award, RotateCcw, Scale, Check, X, FlaskConical, Undo2, Download } from 'lucide-react'
import { api, inr, isPaid, MODEL_NAME, download } from '../../api.js'
import { useApp, Btn, Pill, useAction, Alert, Locked, Why } from '../../ui.jsx'

const STATUS = { planned: ['Not started', ''], in_progress: ['In progress', 'warn'], submitted: ['Submitted for review', 'warn'],
  accepted: ['Accepted', 'ok'], rejected: ['Rejected', 'bad'], disputed: ['In dispute', 'bad'], cancelled: ['Cancelled', ''] }
const ESCROW = { none: null, locked: ['Escrow locked', 'gold', Lock], released: ['Escrow released', 'ok', Unlock], refunded: ['Escrow refunded', '', Undo2] }
const DOC_TARGET = 'Documented method and results (a negative result counts)'
const DEMO_RESULTS = ['87.4%', '1.6 s', '₹4,800 phone', 'Yes', '83.1%']

export default function Sprints({ p, me }) {
  const { tick } = useApp()
  const [work, setWork] = useState(null)
  const [disputes, setDisputes] = useState([])
  useEffect(() => {
    if (me.can_private) api(`/projects/${p.id}/workspace`).then(setWork).catch(() => setWork(null))
    if (me.role === 'admin') api('/admin/disputes').then(setDisputes).catch(() => {})
  }, [p.id, me.can_private, me.role, tick])
  if (!p.milestones.length) return <Locked title="No sprints yet">The sponsor creates sprints by approving the scoping agent's proposal.</Locked>
  return (
    <div className="stack" style={{ gap: 16 }}>
      {!p.all_accepted && <Alert tone="warn" icon={Lock} title="Work is locked">Every team member must accept the current charter before any sprint can be funded or started.</Alert>}
      {p.milestones.map(m => <Milestone key={m.id} m={m} p={p} me={me} work={work} dispute={disputes.find(d => d.milestone_id === m.id && d.status === 'open')} />)}
    </div>
  )
}

function Milestone({ m, p, me, work, dispute }) {
  const [run, busy] = useAction()
  // A sprint's money follows its own escrow: one paid before a switch to unpaid stays paid; a refunded one shows ₹0.
  const funded = m.escrow === 'released' || m.escrow === 'locked' || (isPaid(p.model) && m.status !== 'accepted' && m.escrow !== 'refunded')
  const [st, tone] = STATUS[m.status] || [m.status, '']
  const esc = ESCROW[m.escrow] || null
  const prevOk = m.seq === 1 || ['accepted', 'cancelled'].includes(p.milestones.find(x => x.seq === m.seq - 1)?.status)
  const contribs = (work?.contributions || []).filter(c => c.milestone_id === m.id)
  return (
    <section className="card stack" style={{ gap: 14 }}>
      <div className="row between">
        <div><div className="eyebrow">Sprint {m.seq}</div><h3 className="serif" style={{ fontSize: 20, margin: 0 }}>{m.title.replace(/^Sprint \d+:\s*/, '')}</h3>
          <div className="small muted">{m.deliverable}</div></div>
        <div className="row">
          {m.kind === 'exploration' && <Pill tone="violet" icon={FlaskConical}>Exploration sprint</Pill>}
          <Pill tone={tone}>{st}</Pill>
          {esc && <Pill tone={esc[1]} icon={esc[2]}>{esc[0]}</Pill>}
          <b className="serif" style={{ fontSize: 20 }}>{funded ? inr(m.amount) : '₹0'}</b>
        </div>
      </div>
      <div className="row">{m.targets.map(t => <Pill key={t}>{t}{m.metrics?.[t] ? ` → ${m.metrics[t]}` : ''}</Pill>)}</div>

      {m.status === 'planned' && funded && (me.is_sponsor || me.can_private) && <PriceBreakdown m={m} />}
      {m.status === 'planned' && (me.is_sponsor
        ? <div className="row"><Btn kind="gold" icon={funded ? Wallet : Send} busy={busy} as="sponsor" disabled={!p.all_accepted || !prevOk}
            onClick={() => run(() => api(`/milestones/${m.id}/start`, { method: 'POST' }), funded ? `${inr(m.amount)} locked in escrow. The sprint can start.` : 'Sprint started')}>
            {funded ? `Lock ${inr(m.amount)} in escrow` : 'Start sprint (no escrow)'}</Btn>
            {!prevOk && <span className="small muted">Finish the previous sprint first.</span>}
            {!p.all_accepted && <span className="small muted">Waiting for every member to accept the charter.</span>}
            <Btn kind="small" icon={FlaskConical} busy={busy} onClick={() => run(() => api(`/milestones/${m.id}/exploration`, { method: 'POST', body: { exploration: m.kind !== 'exploration' } }),
              m.kind === 'exploration' ? 'Now a delivery sprint' : 'Now an exploration sprint: a documented negative result is a valid deliverable')}>
              {m.kind === 'exploration' ? 'Make it a delivery sprint' : 'Make it an exploration sprint'}</Btn></div>
        : <p className="muted" style={{ margin: 0 }}>{funded ? 'Waiting for the sponsor to lock this sprint\'s money in escrow. No money, no work.' : 'Waiting for the sponsor to start this sprint.'}</p>)}

      {m.kind === 'exploration' && m.status !== 'accepted' && <Alert tone="info" icon={FlaskConical} title="Exploration sprint">The research may fail. A well-documented negative result is a valid deliverable and is paid and credited in full; the sponsor can only reject it if the method and results are not documented.</Alert>}
      {m.status === 'in_progress' && isPaid(p.model) && m.escrow !== 'locked' && (me.is_sponsor
        ? <div className="row"><Btn kind="gold" icon={Wallet} busy={busy} as="sponsor" disabled={!p.all_accepted} onClick={() => run(() => api(`/milestones/${m.id}/start`, { method: 'POST' }), `${inr(m.amount)} locked in escrow under the new charter`)}>Lock {inr(m.amount)} in escrow (charter changed)</Btn></div>
        : <Alert tone="warn" icon={Lock} title="Waiting for escrow">The charter now pays for this sprint. The sponsor must lock its money in escrow before the team can submit.</Alert>)}
      {m.status === 'in_progress' && <InProgress m={m} p={p} me={me} contribs={contribs} run={run} busy={busy} />}
      {m.status === 'submitted' && <Submitted m={m} p={p} me={me} contribs={contribs} run={run} busy={busy} />}
      {m.status === 'rejected' && <Rejected m={m} me={me} run={run} busy={busy} />}
      {m.status === 'disputed' && <Disputed m={m} me={me} dispute={dispute} run={run} busy={busy} />}
      {m.status === 'accepted' && <FairSwap m={m} p={p} me={me} funded={funded} contribs={contribs} />}
      {['in_progress', 'submitted'].includes(m.status) && me.kind === 'student' && me.can_act && !Object.keys(m.weights || {}).length && <PeerRating m={m} p={p} me={me} contribs={contribs} />}
      {['in_progress', 'submitted'].includes(m.status) && me.is_sponsor && !Object.keys(m.weights || {}).length && <CancelSprint m={m} p={p} funded={funded} run={run} busy={busy} />}
      {m.status === 'cancelled' && <Alert tone="info" icon={Ban} title="Sprint cancelled by the sponsor">
        {m.decision?.reason ? `Reason: ${m.decision.reason.replace(/[.\s]+$/, '')}. ` : ''}{m.decision?.kill_fee ? `${inr(m.decision.kill_fee)} kill fee paid to the team for work already done; ${inr(m.decision.refunded)} refunded. ` : m.decision?.refunded ? `${inr(m.decision.refunded)} refunded; no work had been submitted. ` : ''}Work submitted in this sprint stays with its authors.</Alert>}
    </section>
  )
}

function InProgress({ m, me, contribs, run, busy }) {
  const [vals, setVals] = useState({})
  const [neg, setNeg] = useState(false)
  const [note, setNote] = useState('')
  const [ev, setEv] = useState({ evidence: {}, missing: [] })
  const flagged = contribs.some(c => c.sim_status === 'flagged')
  // Results are collected while the team contributes: each value below comes from a recorded contribution.
  useEffect(() => {
    if (!me.can_act) return
    api(`/milestones/${m.id}/evidence`).then(r => {
      setEv(r)
      setVals(v => ({ ...Object.fromEntries(Object.entries(r.evidence).map(([t, e]) => [t, e.value])), ...Object.fromEntries(Object.entries(v).filter(([, x]) => x)) }))
    }).catch(() => {})
  }, [m.id, contribs.length, me.can_act])
  return (
    <div className="stack">
      <Alert tone="info" title={`Team is working. ${contribs.length} contribution${contribs.length === 1 ? '' : 's'} recorded so far.`}>
        Use the Workspace tab for the AI agent and contributions.{m.tries ? ` Revision attempt ${m.tries} of 2.` : ''}</Alert>
      {me.can_act && (
        <div className="stack" style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
          <div className="row between"><div><b>Submit results against the targets</b>
            <div className="small muted">Filled in from the team's contributions as they were recorded. Check each value; you can still correct it.</div></div>
            <Btn kind="small" onClick={() => setVals(Object.fromEntries(m.targets.map((t, i) => [t, /on-device/i.test(t) ? '83.1%' : DEMO_RESULTS[i] || 'Yes'])))}>Fill demo results</Btn></div>
          <div className="grid g4" style={{ gap: 10 }}>
            {m.targets.map(t => <div key={t} className="field"><label htmlFor={`v-${m.id}-${t}`}>{t}</label>
              <input id={`v-${m.id}-${t}`} className="input" value={vals[t] || ''} onChange={e => setVals({ ...vals, [t]: e.target.value })} placeholder="Achieved" />
              {ev.evidence[t] ? <span className="small muted" title={ev.evidence[t].snippet ? `"${ev.evidence[t].snippet}"` : ''}>
                {vals[t] && vals[t] !== ev.evidence[t].value ? `Edited. Contribution showed ${ev.evidence[t].value}` : 'From'} “{ev.evidence[t].title}” by {ev.evidence[t].by} · {ev.evidence[t].how === 'declared' ? 'declared' : 'read from the text'} · ledger #{ev.evidence[t].ledger_seq}
                {ev.evidence[t].meets === false && <b style={{ color: 'var(--warn)' }}> · below target</b>}</span>
                : t.startsWith('Documented method') ? null : <span className="small" style={{ color: 'var(--warn)' }}>No contribution shows this yet</span>}</div>)}
          </div>
          {m.kind === 'exploration' && (
            <div className="stack" style={{ gap: 6 }}>
              <label className="check"><input type="checkbox" checked={neg} onChange={e => setNeg(e.target.checked)} />This is a documented negative result (the approach did not reach the targets)</label>
              {neg && <textarea className="input" aria-label="What was tried and learned" placeholder="What was tried, what happened, what was learned" value={note} onChange={e => setNote(e.target.value)} />}
            </div>)}
          <div className="row"><Btn kind="primary" icon={Send} busy={busy} disabled={!contribs.length || flagged || (neg && !note.trim())}
            onClick={() => run(() => api(`/milestones/${m.id}/submit`, { method: 'POST', body: { metrics: vals, negative: neg, note } }), neg ? 'Negative result submitted with its documentation.' : 'Sprint submitted. File hashes recorded in the ledger.')}>Submit sprint</Btn>
            {flagged && <span className="small" style={{ color: 'var(--bad)' }}>A contribution is flagged for similarity. Clear or revise it first.</span>}
            {!contribs.length && <span className="small muted">Add at least one contribution first.</span>}</div>
        </div>
      )}
    </div>
  )
}

function Submitted({ m, p, me, contribs, run, busy }) {
  // Students in this sprint: the current team, plus anyone who left mid-sprint after contributing (paid pro-rata by review).
  const students = p.team.filter(t => t.kind === 'student' && (t.status === 'selected' || (t.status === 'exited' && contribs.some(c => c.owner_id === t.user_id))))
  const defaults = [50, 30, 20], dscore = [9, 8.5, 7.5]
  const [w, setW] = useState(() => Object.fromEntries(students.map((s, i) => [s.user_id, defaults[i] ?? 0])))
  const [sc, setSc] = useState(() => Object.fromEntries(students.map((s, i) => [s.user_id, dscore[i] ?? 8])))
  const [mode, setMode] = useState('')
  const [crit, setCrit] = useState('')
  const [reason, setReason] = useState('')
  const [checks, setChecks] = useState(null)
  const reviewed = Object.keys(m.weights || {}).length > 0
  const isExpert = me.kind === 'expert' && me.can_act
  const total = Object.values(w).reduce((a, b) => a + Number(b || 0), 0)
  return (
    <div className="grid g2">
      <div className="stack">
        <div className="preview" data-mark={me.is_sponsor ? 'PREVIEW · WATERMARKED · NOT FOR USE' : 'SUBMITTED · HASHES RECORDED'} role="img" aria-label="Deliverable preview" />
        <div className="small muted">{me.is_sponsor ? 'You see results and a watermarked preview. The full deliverable is released only at the Fair Swap.' : `Submitted ${m.submitted_at}.`}</div>
        {m.outcome?.negative && <Alert tone="info" icon={FlaskConical} title="Documented negative result">{m.outcome.note}</Alert>}
        {me.can_private && <FileBtn m={m} label={me.is_sponsor ? 'Download watermarked preview (PDF)' : 'Download deliverable (PDF)'} />}
        {m.auto_accept_at && <div className="small row" style={{ gap: 6 }}><Clock size={14} />If the sponsor stays silent, this sprint is auto-accepted at <b style={{ display: 'inline' }}>{m.auto_accept_at}</b> ({p.charter.terms.acceptance_window_hours || 72} h window, checked by the server).</div>}
        {(me.can_act || me.role === 'admin') && m.auto_accept_at && new Date(m.auto_accept_at.replace(' ', 'T')) <= new Date() && (
          <Btn icon={Clock} busy={busy} onClick={() => run(() => api(`/milestones/${m.id}/auto-accept`, { method: 'POST', body: {} }), r => 'Acceptance window passed. Auto-accepted and paid.' + creditLine(r, me))}>Claim auto-acceptance</Btn>)}
        {me.role === 'admin' && (
          <Btn icon={Clock} busy={busy} as="admin" onClick={() => run(() => api(`/milestones/${m.id}/auto-accept`, { method: 'POST', body: { fast_forward: true } }), r => 'Demo: window fast-forwarded. Auto-accepted and paid.' + creditLine(r, me))}>
            Demo: fast-forward the {p.charter.terms.acceptance_window_hours || 72} h window</Btn>)}
      </div>
      <div className="stack">
        <div className="card" style={{ background: 'var(--sunk)' }}>
          <h3><Scale size={15} />Blind expert review <small>{reviewed ? 'done' : 'waiting'}</small></h3>
          {isExpert && !reviewed ? (
            <div className="stack">
              <span className="small muted">You see submissions by alias only. Weights decide 60% of the student pool and must add up to 100%.</span>
              {students.map(s => (
                <div key={s.user_id} className="stack" style={{ gap: 4, borderBottom: '1px solid var(--line)', paddingBottom: 8 }}>
                  <div className="row between"><b>Submission from {s.name}</b>
                    <div className="row"><label className="small muted" htmlFor={`w-${s.user_id}`}>Weight %</label>
                      <input id={`w-${s.user_id}`} className="input" style={{ width: 70 }} type="number" value={w[s.user_id]} onChange={e => setW({ ...w, [s.user_id]: e.target.value })} />
                      <label className="small muted" htmlFor={`s-${s.user_id}`}>Score /10</label>
                      <input id={`s-${s.user_id}`} className="input" style={{ width: 70 }} type="number" step="0.5" value={sc[s.user_id]} onChange={e => setSc({ ...sc, [s.user_id]: e.target.value })} /></div></div>
                  <span className="small muted">{contribs.filter(c => c.owner === s.name).map(c => c.title).join('; ') || 'No contributions in this sprint'}</span>
                </div>))}
              <div className="row"><Btn kind="primary" busy={busy} disabled={Math.abs(total - 100) > 1} as="expert"
                onClick={() => { setChecks(null); run(() => api(`/milestones/${m.id}/review`, { method: 'POST', body: {
                  weights: Object.fromEntries(Object.entries(w).map(([k, v]) => [k, Number(v)])), scores: Object.fromEntries(Object.entries(sc).map(([k, v]) => [k, Number(v)])) } })
                  .catch(e => { if (e.data?.code === 'review_checks') { setChecks(e.data.warnings); return null } throw e }),
                  r => r ? 'Blind review recorded' : 'Check the points below before recording') }}>
                Record review</Btn><span className="small muted">Total {total}%</span></div>
              {checks && <Alert tone="warn" title="Review checks">
                <ul style={{ margin: '4px 0 8px', paddingLeft: 18 }}>{checks.map(c => <li key={c}>{c}</li>)}</ul>
                <div className="row"><span className="small muted">Change the weights above, or record anyway. Confirmed checks are shown to the admin.</span>
                  <Btn kind="small" busy={busy} as="expert" onClick={() => run(() => api(`/milestones/${m.id}/review`, { method: 'POST', body: {
                    weights: Object.fromEntries(Object.entries(w).map(([k, v]) => [k, Number(v)])), scores: Object.fromEntries(Object.entries(sc).map(([k, v]) => [k, Number(v)])), confirm: true } }),
                    'Blind review recorded with the checks noted', () => setChecks(null))}>Record anyway</Btn></div>
              </Alert>}
            </div>
          ) : reviewed ? (
            <div className="tbl"><table><tbody>{students.map(s => <tr key={s.user_id}><td>{s.name}</td><td className="num">{m.weights[s.user_id] ?? 0}%</td><td className="num">{m.scores?.[s.user_id] ?? '–'}/10</td></tr>)}</tbody></table></div>
          ) : <p className="muted small" style={{ margin: 0 }}>The expert reviews each submission by alias, without names or colleges.</p>}
          {isExpert && !reviewed && <PeerSummary m={m} />}
        </div>
        {me.is_sponsor && (
          <div className="card stack">
            <h3><Gavel size={15} />Your decision</h3>
            <div className="row">
              <Btn kind="gold" icon={Check} busy={busy} disabled={!reviewed} as="sponsor" onClick={() => run(() => api(`/milestones/${m.id}/decision`, { method: 'POST', body: { action: 'approve' } }), r => 'Fair Swap complete: work, payment, names and certificates released.' + creditLine(r, me))}>Approve</Btn>
              <Btn busy={busy} onClick={() => setMode(mode === 'changes' ? '' : 'changes')}>Request changes</Btn>
              <Btn kind="danger" icon={X} busy={busy} onClick={() => setMode(mode === 'reject' ? '' : 'reject')}>Reject</Btn>
            </div>
            {!reviewed && <span className="small muted">Approve unlocks after the expert's blind review.</span>}
            {mode === 'reject' && (
              <div className="stack">
                <span className="small"><b>Which agreed target was not met?</b> Rejection without a failed target is not allowed.</span>
                {m.kind === 'exploration' && <span className="small muted">Exploration sprint: you can only reject it if the method and results are not documented.</span>}
                {(m.kind === 'exploration' ? m.targets.filter(t => t === DOC_TARGET) : m.targets).map(t => <label key={t} className="check"><input type="radio" name={`crit-${m.id}`} checked={crit === t} onChange={() => setCrit(t)} />{t}{m.metrics?.[t] ? ` (submitted: ${m.metrics[t]})` : ''}</label>)}
                <textarea className="input" aria-label="Reason and evidence" placeholder="Reason and evidence" value={reason} onChange={e => setReason(e.target.value)} />
                <div className="row"><Btn kind="primary" busy={busy} disabled={!crit || !reason.trim()} as="sponsor"
                  onClick={() => run(() => api(`/milestones/${m.id}/decision`, { method: 'POST', body: { action: 'reject', criterion: crit, reason } }), 'Rejected with reason. The team can revise or dispute.')}>Reject with reason</Btn>
                  <Btn kind="small" onClick={() => { setCrit(m.targets[0]); setReason(`Submitted ${m.metrics?.[m.targets[0]] || 'result'} does not meet "${m.targets[0]}". Test log attached.`) }}>Fill demo reason</Btn></div>
              </div>)}
            {mode === 'changes' && (
              <div className="stack">
                <textarea className="input" aria-label="What should change" placeholder="What should change?" value={reason} onChange={e => setReason(e.target.value)} />
                <div><Btn kind="primary" busy={busy} disabled={!reason.trim()} onClick={() => run(() => api(`/milestones/${m.id}/decision`, { method: 'POST', body: { action: 'changes', reason } }), 'Changes requested. The sprint is back in progress.')}>Send request</Btn></div>
              </div>)}
          </div>
        )}
      </div>
    </div>
  )
}

function Rejected({ m, me, run, busy }) {
  const [reason, setReason] = useState('Server accuracy 87.4% meets the target; the on-device gap is a hardware limit not stated in the charter.')
  return (
    <div className="stack">
      <Alert tone="bad" icon={X} title={`Rejected. Failed target: ${m.decision?.criterion}`}>{m.decision?.reason}
        <Why title="Why rejected" lines={[
          ['', `Agreed target in the charter: ${m.decision?.criterion}`],
          ['bad', `Submitted: ${m.metrics?.[m.decision?.criterion] || 'no value given'}`],
          ['', `Sponsor's reason: ${m.decision?.reason}`],
          ['ok', 'Rejection names an agreed target, so it is allowed'],
          ['', `Team can revise (${2 - (m.tries || 0)} of 2 left) or dispute; the admin decides from ledger evidence`]]} /></Alert>
      {me.can_act && (
        <div className="grid g2">
          <div className="card stack"><h3><RotateCcw size={15} />Revise <small>{2 - (m.tries || 0)} of 2 attempts left</small></h3>
            <div><Btn busy={busy} disabled={(m.tries || 0) >= 2} onClick={() => run(() => api(`/milestones/${m.id}/revise`, { method: 'POST' }), 'Back in progress for revision')}>Revise and resubmit</Btn></div></div>
          <div className="card stack"><h3><Scale size={15} />Dispute <small>admin decides from ledger evidence</small></h3>
            <textarea className="input" aria-label="Why the rejection is unfair" value={reason} onChange={e => setReason(e.target.value)} />
            <div><Btn kind="primary" busy={busy} disabled={!reason.trim()} onClick={() => run(() => api(`/milestones/${m.id}/dispute`, { method: 'POST', body: { reason } }), 'Dispute opened. The admin will review the evidence.')}>Raise dispute</Btn></div></div>
        </div>)}
    </div>
  )
}

function Disputed({ m, me, dispute, run, busy }) {
  return (
    <div className="stack">
      <Alert tone="warn" icon={Scale} title="In dispute">Rejected for "{m.decision?.criterion}". The admin compares the charter targets, submitted results and ledger history, then decides.</Alert>
      {me.role === 'admin' && dispute && (
        <div className="row">
          <Btn busy={busy} onClick={() => run(() => api(`/disputes/${dispute.id}/decide`, { method: 'POST', body: { pct: 100, note: 'Targets met as written.' } }), r => 'Admin decision recorded: 100% released.' + creditLine(r, me))}>Release 100%</Btn>
          <Btn kind="gold" busy={busy} as="admin" onClick={() => run(() => api(`/disputes/${dispute.id}/decide`, { method: 'POST', body: { pct: 70, note: 'Server target met; on-device target partly met.' } }), r => 'Admin decision recorded: 70% released, 30% refunded.' + creditLine(r, me))}>Release 70%</Btn>
          <Btn busy={busy} onClick={() => run(() => api(`/disputes/${dispute.id}/decide`, { method: 'POST', body: { pct: 0, note: 'Target not met; revise within 7 days.' } }), 'Admin decision recorded: revise')}>Ask for revision</Btn>
        </div>)}
      {me.role !== 'admin' && <span className="small muted">Switch to the admin to decide this dispute.</span>}
    </div>
  )
}

function FairSwap({ m, p, me, funded, contribs }) {
  const { tick } = useApp()
  const [pay, setPay] = useState([])
  useEffect(() => { if (me.can_private) api(`/milestones/${m.id}/payouts`).then(setPay).catch(() => {}) }, [m.id, me.can_private, tick])
  const d = m.decision || {}
  const total = pay.reduce((a, b) => a + b.amount, 0)
  const how = d.mode === 'auto' ? 'Auto-accepted after the sponsor stayed silent' : d.mode === 'dispute' ? `Settled by admin: ${d.pct}% released` : 'Accepted by the sponsor'
  const tiles = [
    [FileCheck2, 'Full work', 'to the sponsor, watermark removed'],
    [BadgeIndianRupee, 'Payment', funded ? `${inr(d.amount)} released from escrow` : `₹0 by agreement (${(MODEL_NAME[p.model] || '').toLowerCase()})`],
    [IdCard, 'Names', 'aliases revealed to the team and sponsor'],
    [Award, 'Credentials', 'QR-verified Passport entries issued'],
  ]
  return (
    <div className="stack">
      <div className="row between"><b>Fair Swap: all four released in one step</b><Pill tone="ok" icon={Check}>{how}</Pill></div>
      <div className="swap">{tiles.map(([Icon, t, s]) => <div key={t} className="tile on"><Icon size={18} /><b>{t}</b><span>{s}</span></div>)}</div>
      {me.can_private && contribs.length > 0 && <FileBtn m={m} label="Download the full deliverable (PDF, watermarked for you)" />}
      {me.can_private ? (
        <div className="tbl"><table>
          <thead><tr><th>Paid to</th><th>Why</th><th className="num">Amount</th></tr></thead>
          <tbody>{pay.map(x => {
            const mine = contribs.filter(c => c.owner_id === x.user_id)
            const ai = mine.length ? Math.round(mine.reduce((a, c) => a + c.ai_pct, 0) / mine.length) : null
            const w = m.weights?.[x.user_id], sc = m.scores?.[x.user_id]
            return <tr key={x.id}><td><b>{x.name}</b></td><td className="small">{x.explanation}</td>
              <td className="num">{inr(x.amount)}
                <Why title={`Why ${inr(x.amount)}`} lines={[
                  ['', x.explanation],
                  x.label === 'Student' && w != null ? ['', `Blind review weight ${w}% · score ${sc ?? '–'}/10`] : null,
                  x.label === 'Student' ? ['', `${mine.length} accepted contribution${mine.length === 1 ? '' : 's'}${ai != null ? `, ${ai}% AI-assisted (credited to this person, AI does not earn)` : ''}`] : null,
                  x.label === 'Expert' ? ['', 'Role share agreed in the charter before work began'] : null,
                  x.label === 'AI compute reserve' ? ['', 'Covers the agent\'s compute cost. The AI itself earns nothing.'] : null,
                  ['ok', `Sprint ${d.mode === 'auto' ? 'auto-accepted after 72 hours' : d.mode === 'dispute' ? `settled by admin at ${d.pct}%` : 'accepted by the sponsor'}`],
                  ['ok', 'Recorded as a PAYOUT entry in the hash-chained ledger']]} /></td></tr>
          })}
            <tr className="total"><td colSpan={2}>Total</td><td className="num">{inr(total)}</td></tr></tbody></table></div>
      ) : <span className="small muted">Amounts are private to the project.</span>}
    </div>
  )
}

// "Research credit earned" line for the toast after a Fair Swap. Numbers come from the server.
function creditLine(r, me) {
  const list = r?.credits || []
  if (!list.length) return ''
  const mine = list.find(x => x.user_id === me?.id)
  if (mine) return ` 🎓 Research credit earned: +${mine.credits} Verified Research Credits (${mine.reasons[0]}). Evidence: ledger entry #${mine.seq}.`
  const total = list.reduce((a, x) => a + x.credits, 0)
  return ` 🎓 ${total} Verified Research Credits awarded to ${list.length} researcher${list.length > 1 ? 's' : ''} (ledger #${list[0].seq}–#${list[list.length - 1].seq}).`
}

// Real file: the server builds a PDF stamped with this viewer's copy ID (visible, hidden text and metadata).
function FileBtn({ m, label }) {
  const { toast } = useApp()
  const [busy, setBusy] = useState(false)
  return <div><Btn kind="small" icon={Download} busy={busy} onClick={async () => {
    setBusy(true)
    try { const r = await download(`/milestones/${m.id}/deliverable.pdf`, 'deliverable.pdf'); toast(`Saved ${r.name}: copy ${r.copyId}. The download is logged.`) }
    catch (e) { toast(e.message, true) } finally { setBusy(false) }
  }}>{label}</Btn></div>
}

function PriceBreakdown({ m }) {
  const [q, setQ] = useState(null)
  useEffect(() => { api(`/milestones/${m.id}/quote`).then(setQ).catch(() => setQ(null)) }, [m.id, m.amount])
  if (!q?.paid) return null
  return (
    <details className="card" style={{ background: 'var(--sunk)' }}>
      <summary className="row" style={{ cursor: 'pointer', gap: 6 }}><ReceiptText size={15} /><b>Where {inr(q.amount)} goes</b>
        <span className="small muted">before any money is locked</span></summary>
      <div className="tbl" style={{ marginTop: 8 }}><table><tbody>
        {q.lines.map(l => <tr key={l.label}><td>{l.label}<div className="small muted">{l.explanation}</div></td><td className="num">{inr(l.amount)}</td></tr>)}
        <tr><td><b>Total</b></td><td className="num"><b>{inr(q.amount)}</b></td></tr>
      </tbody></table></div>
      <div className="small muted" style={{ marginTop: 6 }}>Students receive {q.student_share_pct}% of this sprint; the platform never lets that fall below {q.student_minimum_pct}%. {q.note} If the sponsor cancels after work is submitted, {q.kill_fee_pct}% is paid to the team as a kill fee. Silence for {q.acceptance_window_hours} h after submission counts as acceptance.</div>
    </details>
  )
}

function CancelSprint({ m, p, funded, run, busy }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const pct = p.charter?.terms?.kill_fee_pct ?? 50
  if (!open) return <div><Btn kind="small" icon={Ban} onClick={() => setOpen(true)}>Cancel this sprint</Btn></div>
  return (
    <div className="card stack" style={{ borderColor: 'var(--warn)' }}>
      <b>Cancel {m.title}?</b>
      <span className="small muted">{funded
        ? `If the team has already submitted work, ${pct}% of ${inr(m.amount)} is paid to them as a kill fee and the rest comes back to you. With no work yet, you get everything back.`
        : 'No money is involved. The team keeps the rights to anything they submitted.'} You do not receive the work from a cancelled sprint.</span>
      <textarea className="input" aria-label="Reason for cancelling" placeholder="Why are you cancelling? The team sees this. (at least 10 characters)" value={reason} onChange={e => setReason(e.target.value)} />
      <div className="row"><Btn kind="primary" icon={Ban} busy={busy} as="sponsor" disabled={reason.trim().length < 10}
        onClick={() => run(() => api(`/milestones/${m.id}/cancel`, { method: 'POST', body: { reason } }),
          r => r.kill_fee ? `Sprint cancelled. ${inr(r.kill_fee)} kill fee paid to the team, ${inr(r.refunded)} refunded.` : 'Sprint cancelled.' + (r.refunded ? ` ${inr(r.refunded)} refunded.` : ''))}>Confirm cancellation</Btn>
        <Btn kind="small" onClick={() => setOpen(false)}>Keep the sprint</Btn></div>
    </div>
  )
}

function PeerRating({ m, p, me, contribs }) {
  const { tick } = useApp()
  const [run, busy] = useAction()
  const mates = p.team.filter(t => t.kind === 'student' && t.status === 'selected' && t.user_id !== me.id)
  const [shares, setShares] = useState(() => Object.fromEntries(mates.map(t => [t.user_id, Math.floor(100 / Math.max(mates.length, 1))])))
  const [state, setState] = useState(null)
  useEffect(() => { api(`/milestones/${m.id}/peer-ratings`).then(setState).catch(() => {}) }, [m.id, tick])
  if (!mates.length) return null
  const total = Object.values(shares).reduce((a, b) => a + Number(b || 0), 0)
  return (
    <details className="card" style={{ background: 'var(--sunk)' }} open={!state?.submitted && contribs.length > 0}>
      <summary className="row" style={{ cursor: 'pointer', gap: 6 }}><Users size={15} /><b>Rate your teammates' share</b>
        <span className="small muted">{state?.submitted ? 'submitted; you can change it until review' : 'private to the expert lead'}</span></summary>
      <div className="stack" style={{ marginTop: 8 }}>
        <span className="small muted">Split 100 points between your teammates by how much each did this sprint. Only the expert sees averages, never who gave what. It informs, but does not replace, the expert's blind review.</span>
        {mates.map(t => <div key={t.user_id} className="row"><label htmlFor={`pr-${m.id}-${t.user_id}`} style={{ minWidth: 140 }}>{t.name}</label>
          <input id={`pr-${m.id}-${t.user_id}`} className="input" style={{ width: 80 }} type="number" min="0" max="100" value={shares[t.user_id]}
            onChange={e => setShares({ ...shares, [t.user_id]: e.target.value })} /></div>)}
        <div className="row"><Btn kind="small" icon={Check} busy={busy} disabled={Math.abs(total - 100) > 1}
          onClick={() => run(() => api(`/milestones/${m.id}/peer-ratings`, { method: 'POST', body: { shares: Object.fromEntries(Object.entries(shares).map(([k, v]) => [k, Number(v)])) } }), 'Peer rating saved')}>
          Save rating</Btn><span className="small muted">Total {total}</span></div>
      </div>
    </details>
  )
}

function PeerSummary({ m }) {
  const { tick } = useApp()
  const [s, setS] = useState(null)
  useEffect(() => { api(`/milestones/${m.id}/peer-ratings`).then(setS).catch(() => setS(null)) }, [m.id, tick])
  if (!s?.students) return null
  return (
    <div className="stack" style={{ gap: 6, marginTop: 10 }}>
      <b className="small row" style={{ gap: 6 }}><Users size={14} />What teammates report (averages only)</b>
      <div className="tbl"><table><tbody>{s.students.map(x => <tr key={x.user_id}><td>{x.name}</td>
        <td className="num">{x.average_share == null ? 'no ratings' : `${x.average_share}% from ${x.raters}`}</td></tr>)}</tbody></table></div>
      {s.missing.length > 0 && <span className="small muted">Not rated yet by: {s.missing.join(', ')}</span>}
      {s.flags.map(f => <Alert key={f} tone="warn" title="Check before weighting">{f}</Alert>)}
      <span className="small muted">{s.note}</span>
    </div>
  )
}
