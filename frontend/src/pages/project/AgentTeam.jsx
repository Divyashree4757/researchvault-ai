import React, { useEffect, useMemo, useState } from 'react'
import { BookOpen, Wrench, ClipboardCheck, ArrowDown, Check, X, ShieldCheck, Lock, UserCheck, Link2, Plus, Bot } from 'lucide-react'
import { api } from '../../api.js'
import { useApp, Btn, Pill, useAction, Alert, Locked } from '../../ui.jsx'

const ICON = { researcher: BookOpen, builder: Wrench, reviewer: ClipboardCheck }
const STATUS = { pending: ['Needs human decision', 'warn'], approved: ['Approved', 'ok'], rejected: ['Rejected', 'bad'], discarded: ['Discarded', ''] }
export const rv = id => 'RV-' + String(id).padStart(3, '0')

// Focus area B: three project-scoped agents cooperate, but only through outputs a human approved.
export default function AgentTeam({ p, me }) {
  const { tick, toast } = useApp()
  const [run, busy] = useAction()
  const [d, setD] = useState(null)
  const [sel, setSel] = useState(null)
  const [req, setReq] = useState('Plan experiments that meet the sprint targets on a low-cost phone.')
  const [mid, setMid] = useState('')
  useEffect(() => {
    if (me.can_private) api(`/projects/${p.id}/agents`).then(r => { setD(r); setSel(s => s ?? r.chains[0]?.researcher.id ?? null) }).catch(e => toast(e.message, true))
  }, [p.id, me.can_private, tick, toast])
  const chain = useMemo(() => d?.chains.find(c => c.researcher.id === sel) || d?.chains[0], [d, sel])
  if (!me.can_private) return <Locked title="AI team is private">The selected team, sponsor and admin can see agent activity.</Locked>
  if (!d) return <p className="muted">Loading agents…</p>
  const builder = chain?.builders[chain.builders.length - 1]?.builder
  const reviewer = chain?.builders[chain.builders.length - 1]?.reviewers.slice(-1)[0]
  const go = (body, ok) => run(() => api(`/projects/${p.id}/agents/run`, { method: 'POST', body }), ok, r => body.role === 'researcher' && setSel(r.id))
  const decide = (a, decision) => run(() => api(`/agents/${a.id}/decide`, { method: 'POST', body: { decision } }),
    decision === 'approve' ? `${a.label} output approved and recorded` : `${a.label} output rejected; nothing passed on`)

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="card stack">
        <div className="row between">
          <div><h3 style={{ margin: 0 }}><Bot size={16} />AI research team <small>project {rv(p.id)} · three agents, one human gate between each</small></h3>
            <span className="small muted">Model in use: {d.policy.in_use}. {d.policy.label}.</span></div>
        </div>
        <div className="row" style={{ gap: 6 }}>{d.limits.map(l => <Pill key={l} icon={Lock}>{l}</Pill>)}</div>
      </div>

      <div className="grid g-agents">
        <div className="card stack">
          <h3>Pipeline {d.chains.length > 1 && <select className="input" style={{ width: 'auto', marginLeft: 'auto' }} aria-label="Choose a pipeline" value={chain?.researcher.id || ''} onChange={e => setSel(Number(e.target.value))}>
            {d.chains.map(c => <option key={c.researcher.id} value={c.researcher.id}>A-{c.researcher.id} · {c.researcher.created_at.slice(11, 16)}</option>)}</select>}</h3>
          {!chain && <Alert tone="info" title="No pipeline yet">Start with the Researcher agent. Its output must be approved by a human before the Builder may use it.</Alert>}
          <Stage role="researcher" a={chain?.researcher} me={me} d={d} busy={busy} onDecide={decide} p={p} run={run} />
          <Edge on={chain?.researcher?.status === 'approved'} label="only the approved research is handed on" />
          <Stage role="builder" a={builder} me={me} d={d} busy={busy} onDecide={decide} p={p} run={run}
            start={chain?.researcher?.status === 'approved' && !builder && d.can_run &&
              <Btn kind="primary" icon={Wrench} busy={busy} onClick={() => go({ role: 'builder', parent_id: chain.researcher.id }, 'Builder agent received the approved research')}>Hand approved research to the Builder</Btn>} />
          <Edge on={builder?.status === 'approved'} label="only the approved build plan is handed on" />
          <Stage role="reviewer" a={reviewer} me={me} d={d} busy={busy} onDecide={decide} p={p} run={run}
            start={builder?.status === 'approved' && (!reviewer || reviewer.status !== 'pending') && d.can_run &&
              <div className="row">
                <select className="input" style={{ width: 'auto' }} aria-label="Sprint to review" value={mid} onChange={e => setMid(e.target.value)}>
                  <option value="">Latest sprint with results</option>
                  {d.milestones.filter(m => m.status !== 'planned').map(m => <option key={m.id} value={m.id}>{m.title}</option>)}</select>
                <Btn kind="primary" icon={ClipboardCheck} busy={busy} onClick={() => go({ role: 'reviewer', parent_id: builder.id, milestone_id: mid ? Number(mid) : null }, 'Reviewer agent checked the sprint against the charter')}>Hand approved build to the Reviewer</Btn>
              </div>} />
          <Edge on={reviewer?.status === 'approved'} label="human decision recorded" />
          <div className={'stage final' + (reviewer?.decision_seq ? ' done' : '')}>
            <span className="si"><Link2 size={18} /></span>
            <div><b>Ledger</b><div className="small muted">{reviewer?.decision_seq ? `Expert decision recorded as entry #${reviewer.decision_seq}. The sponsor still decides acceptance and payment.` : 'Every run and every human decision is a signed ledger entry.'}</div></div>
          </div>
        </div>

        <div className="card stack">
          <h3><BookOpen size={16} />Start a new pipeline</h3>
          {d.can_run ? <>
            <div className="field"><label htmlFor="ag-req">Ask the Researcher agent</label>
              <textarea id="ag-req" className="input" value={req} onChange={e => setReq(e.target.value)} /></div>
            <Btn kind="primary" icon={BookOpen} busy={busy} disabled={!req.trim()} onClick={() => go({ role: 'researcher', request: req }, 'Researcher agent proposed a plan. Approve it before anything is passed on.')}>Run Researcher agent</Btn>
            <span className="small muted">The request is treated as data. Hidden instructions are blocked and logged.</span>
          </> : <span className="small muted">Team members who accepted the charter run agents. You can see every action and decision.</span>}
          <div className="eyebrow" style={{ marginTop: 8 }}>Who decides</div>
          <div className="small">Researcher and Builder outputs: their human owner. Reviewer recommendation: the project's expert. Payment: only the sponsor, at the Fair Swap.</div>
        </div>
      </div>

      <div className="card stack">
        <h3><UserCheck size={16} />Agent activity <small>every agent action, its human owner and the ledger entry</small></h3>
        <div className="tbl"><table>
          <thead><tr><th>Agent</th><th>Action</th><th>Project</th><th>Human owner</th><th>Status</th><th>Time</th><th>Ledger</th></tr></thead>
          <tbody>{d.activity.map(a => {
            const [label, tone] = STATUS[a.status] || [a.status, '']
            return (
              <tr key={a.id}>
                <td><b>{a.label}</b><div className="small muted">A-{a.id}{a.parent_id ? ` · from A-${a.parent_id}` : ''}</div></td>
                <td className="small">{summary(a)}</td>
                <td className="mono small">{rv(p.id)}</td>
                <td>{a.owner}{a.decided_by && <div className="small muted">decided by {a.decided_by}</div>}</td>
                <td><Pill tone={tone} icon={a.status === 'approved' ? Check : a.status === 'rejected' ? X : undefined}>{label}</Pill></td>
                <td className="small mono">{a.created_at.slice(5, 16)}</td>
                <td className="row" style={{ gap: 4 }}>{a.ledger_seq ? <a className="seq-chip" href={`#/projects/${p.id}/ledger`}>#{a.ledger_seq}</a> : '–'}
                  {a.decision_seq && <a className="seq-chip" href={`#/projects/${p.id}/ledger`}>#{a.decision_seq}</a>}</td>
              </tr>)
          })}</tbody></table></div>
      </div>
    </div>
  )
}

function summary(a) {
  const o = a.output
  if (a.hidden) return 'Content released at the Fair Swap'
  if (!o) return a.request || '–'
  if (a.role === 'researcher') return 'Proposed research plan: ' + (o.recommendation || '').slice(0, 90)
  if (a.role === 'builder') return 'Proposed build: ' + (o.approach || '').slice(0, 90)
  if (a.role === 'reviewer') return `Recommends ${(o.recommendation || '').toUpperCase()}: ${o.reason || ''}`.slice(0, 110)
  if (a.role === 'scope') return `Proposed ${(o.milestones || []).length} sprints`
  return (a.request || '').slice(0, 90)
}

function Edge({ on, label }) {
  return <div className={'aedge' + (on ? ' on' : '')}><ArrowDown size={16} /><span className="small">{label}</span></div>
}

function Stage({ role, a, me, d, busy, onDecide, start, p, run }) {
  const Icon = ICON[role]
  const meta = d.roles[role]
  const [label, tone] = a ? STATUS[a.status] || [a.status, ''] : ['Not run yet', '']
  const mayDecide = a && a.status === 'pending' && (role === 'reviewer' ? d.is_expert : a.owner_id === me.id)
  const [pct, setPct] = useState(60)
  return (
    <div className={'stage ' + (a?.status || 'empty')}>
      <span className="si"><Icon size={18} /></span>
      <div style={{ minWidth: 0, flex: 1 }} className="stack">
        <div className="row between"><div><b>{meta.label.toUpperCase()}</b><div className="small muted">{meta.purpose}</div></div>
          <Pill tone={tone}>{label}</Pill></div>
        {a && <div className="small muted">Owner: {a.owner} · A-{a.id}{a.parent_id ? ` · built on approved A-${a.parent_id}` : ''} · source: {a.source}
          {a.ledger_seq && <> · <a className="seq-chip" href={`#/projects/${p.id}/ledger`}>#{a.ledger_seq}</a></>}</div>}
        {a && !a.hidden && a.output && <Output role={role} o={a.output} />}
        {a?.hidden && <span className="small muted">Content hidden from the sponsor until the Fair Swap.</span>}
        {a?.output?.injection_blocked && <Pill tone="bad" icon={ShieldCheck}>Hidden instruction blocked: “{a.output.injection_blocked}”</Pill>}
        {mayDecide && <div className="row">
          <Btn kind="gold" icon={Check} busy={busy} onClick={() => onDecide(a, 'approve')}>{role === 'reviewer' ? 'Accept recommendation as advice' : 'Approve and share with the next agent'}</Btn>
          <Btn icon={X} busy={busy} onClick={() => onDecide(a, 'reject')}>Reject</Btn></div>}
        {a && a.status === 'pending' && !mayDecide && <span className="small muted">Waiting for {role === 'reviewer' ? "the project's expert" : a.owner} to decide.</span>}
        {a && a.status === 'approved' && role !== 'reviewer' && a.owner_id === me.id && !a.contribution_id && (
          <div className="row"><label className="small muted" htmlFor={'pct-' + a.id}>Your share</label>
            <input id={'pct-' + a.id} type="range" min="0" max="100" step="5" value={pct} onChange={e => setPct(Number(e.target.value))} />
            <span className="small">Human {pct}% · AI {100 - pct}%</span>
            <Btn kind="small" icon={Plus} busy={busy} onClick={() => run(() => api(`/agents/${a.id}/to-contribution`, { method: 'POST', body: { human_pct: pct } }), r => r.flagged ? 'Added, but flagged for similarity review' : 'Added to your contributions with its AI share disclosed')}>Add to my contributions</Btn></div>)}
        {a?.contribution_id && <Pill tone="ok">Recorded as contribution #{a.contribution_id}</Pill>}
        {start}
      </div>
    </div>
  )
}

function Output({ role, o }) {
  if (role === 'researcher') return (
    <div className="aout"><b>{o.recommendation}</b>
      {o.questions?.length > 0 && <div><span className="eyebrow">Questions</span><ul>{o.questions.map(q => <li key={q}>{q}</li>)}</ul></div>}
      {o.experiments?.length > 0 && <div><span className="eyebrow">Experiments</span><ul>{o.experiments.map(q => <li key={q}>{q}</li>)}</ul></div>}
      {o.evidence?.length > 0 && <div><span className="eyebrow">Evidence</span><ul>{o.evidence.map(q => <li key={q}>{q}</li>)}</ul></div>}
    </div>)
  if (role === 'builder') return (
    <div className="aout"><b>{o.approach}</b>
      {o.tasks?.length > 0 && <div><span className="eyebrow">Tasks</span><ol>{o.tasks.map(q => <li key={q}>{q}</li>)}</ol></div>}
      {o.config && <div className="mono small">{Object.entries(o.config).map(([k, v]) => <div key={k}>{k}: {v}</div>)}</div>}
    </div>)
  return (
    <div className="aout">
      <div className="row"><b>Recommends {o.recommendation?.toUpperCase()}</b><span className="small muted">{o.reason}</span></div>
      <div className="tbl"><table><tbody>{(o.checks || []).map(c => (
        <tr key={c.target}><td className="small">{c.target}</td><td className="small">{c.submitted || '–'}</td>
          <td><Pill tone={c.result === 'pass' ? 'ok' : c.result === 'fail' ? 'bad' : 'warn'}>{c.result === 'pass' ? 'Passed' : c.result === 'fail' ? 'Failed' : c.result === 'missing' ? 'No evidence' : 'Check by hand'}</Pill></td></tr>))}</tbody></table></div>
      {o.missing_evidence?.length > 0 && <div className="small"><span className="eyebrow">Missing evidence</span> {o.missing_evidence.join('; ')}</div>}
      {o.integrity?.length > 0 && <div className="small"><span className="eyebrow">Integrity</span> {o.integrity.join('; ')}</div>}
      <span className="small muted">Checks are computed from the charter targets and submitted results. The agent cannot approve or pay.</span>
    </div>)
}
