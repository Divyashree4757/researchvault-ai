import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ShieldCheck, ShieldAlert, Check, X, Play, Pause, FileText, Bot, ScanSearch, Flag, Scale, BadgeCheck,
  IndianRupee, Award, Swords, FlaskConical, History, Network, ListChecks, RotateCcw,
} from 'lucide-react'
import { api, inr, download } from '../../api.js'
import { useApp, Btn, Pill, Alert, Locked } from '../../ui.jsx'

const VIEWS = [['evidence', 'Prove this project', ListChecks], ['time', 'Time Machine', History], ['graph', 'Proof Graph', Network],
  ['whatif', 'What if?', FlaskConical], ['redteam', 'AI Red-Team', Swords]]

const SeqChips = ({ pid, seqs }) => (
  <span className="seqs">{(seqs || []).filter(s => s != null).map(s => <a key={s} className="seq-chip" href={`#/projects/${pid}/ledger`} title="Open the ledger">#{s}</a>)}</span>
)

function saveJson(obj, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export default function Proof({ p, me }) {
  const { toast } = useApp()
  const [view, setView] = useState('evidence')
  if (!me.can_private) return <Locked title="Proof is private to the project">The sponsor, the selected team and the admin can open the evidence for this project.</Locked>
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="card row between" style={{ gap: 12 }}>
        <div><h3 style={{ margin: 0 }}>Proof behind the work</h3>
          <span className="small muted">Every answer on this tab is computed from the hash-chained ledger, not typed in by anyone.</span></div>
        <div className="row" style={{ gap: 6 }}>
          <Btn kind="small" onClick={() => download(`/projects/${p.id}/trust-report.pdf`, 'trust-report.pdf').catch(e => toast(e.message, true))}>Trust report (PDF)</Btn>
          <Btn kind="small" onClick={() => api(`/projects/${p.id}/trust-report`).then(r => saveJson(r, `trust-report-project-${p.id}.json`)).catch(e => toast(e.message, true))}>Signed JSON</Btn>
        </div>
        <div className="seg proof-seg" role="group" aria-label="Proof views">
          {VIEWS.map(([k, l, Icon]) => <button key={k} aria-pressed={view === k} onClick={() => setView(k)}><Icon size={14} />{l}</button>)}
        </div>
      </div>
      {view === 'evidence' && <Evidence p={p} />}
      {view === 'time' && <TimeMachine p={p} />}
      {view === 'graph' && <ProofGraph p={p} />}
      {view === 'whatif' && <WhatIf p={p} />}
      {view === 'redteam' && <RedTeam p={p} />}
    </div>
  )
}

/* ---------------- 1. Evidence bundle ---------------- */
function Evidence({ p }) {
  const { tick, toast } = useApp()
  const [d, setD] = useState(null)
  const [shown, setShown] = useState(99)
  const timer = useRef(null)
  const load = () => api(`/projects/${p.id}/evidence`).then(r => { setD(r); return r }).catch(e => { toast(e.message, true); return null })
  useEffect(() => { load() }, [p.id, tick]) // eslint-disable-line react-hooks/exhaustive-deps -- reload when the project or data changes
  useEffect(() => () => clearInterval(timer.current), [])   // stop the animation if the tab is closed mid-way
  if (!d) return <p className="muted">Checking the ledger…</p>
  const walk = async () => {
    clearInterval(timer.current)
    const fresh = await load()
    if (!fresh) return
    setShown(0)
    let i = 0
    timer.current = setInterval(() => { i += 1; setShown(i); if (i >= fresh.total) clearInterval(timer.current) }, 320)
  }
  let lastGroup = ''
  return (
    <div className="grid-proof">
      <div className="card stack" style={{ alignSelf: 'start' }}>
        <span className="eyebrow">Evidence report</span>
        <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
          <span className="big-score" style={{ color: d.passed === d.total ? 'var(--ok)' : 'var(--gold)' }}>{d.passed}/{d.total}</span>
          <span className="muted">claims proven</span>
        </div>
        {d.ledger.ok
          ? <Pill tone="ok" icon={ShieldCheck}>Ledger intact</Pill>
          : <Pill tone="bad" icon={ShieldAlert}>Ledger broken at #{d.ledger.broken_at}</Pill>}
        <p className="small muted" style={{ margin: 0 }}>Each claim is checked against ledger entries. Click an entry number to open it.</p>
        <Btn kind="primary" icon={Play} onClick={walk}>Prove this project</Btn>
        <Btn kind="small" icon={FileText} onClick={() => window.print()}>Print or save as PDF</Btn>
      </div>
      <div className="card">
        {d.items.slice(0, shown).map((it, i) => {
          const head = it.group !== lastGroup; lastGroup = it.group
          return (
            <React.Fragment key={i}>
              {head && <div className="eyebrow" style={{ marginTop: i ? 12 : 0 }}>{it.group}</div>}
              <div className="ev" style={{ animation: 'rise .35s ease both' }}>
                <span className={'ic ' + (it.ok ? 'ok' : 'no')}>{it.ok ? <Check size={14} /> : <X size={14} />}</span>
                <div style={{ minWidth: 0 }}><b>{it.claim}</b><div className="small muted">{it.detail}</div></div>
                <SeqChips pid={p.id} seqs={it.entries} />
              </div>
            </React.Fragment>
          )
        })}
        {shown >= d.total && (
          <div className="tm-event" style={{ marginTop: 14 }}>
            <b>Most platforms store the work. ResearchVault stores the proof behind the work.</b>
          </div>
        )}
      </div>
    </div>
  )
}

/* ---------------- 2. Time Machine ---------------- */
const STAGES = [
  ['Posted', ['PROJECT_POSTED', 'CHARTER_PUBLISHED']], ['Scoped', ['SCOPE_APPROVED']], ['Team chosen', ['TEAM_CONFIRMED', 'MATCH_RECOMMENDED']],
  ['Charter accepted', ['CHARTER_ACCEPTED', 'ACCESS_GRANTED']], ['Escrow locked', ['ESCROW_LOCKED']], ['Building', ['CONTRIBUTION', 'AGENT_ACTION', 'DATASET_ISSUED']],
  ['Submitted', ['SUBMITTED']], ['Reviewed', ['REVIEW']], ['Fair Swap', ['MILESTONE_ACCEPTED', 'AUTO_ACCEPTED', 'SETTLED_BY_ADMIN', 'PAYOUT']],
  ['Dispute', ['DISPUTE_OPENED', 'REJECTED']],
]

function stateAt(entries, idx) {
  const s = { brief: 'Sealed', version: 1, team: 'Not chosen yet', exits: 0, escrow: 0, paid: 0, contribs: 0, ai: 0, flags: 0, names: 'Hidden', creds: 0 }
  for (const e of entries.slice(0, idx + 1)) {
    const t = e.type, a = e.amount || 0
    if (t === 'ACCESS_GRANTED' || t === 'CHARTER_ACCEPTED') s.brief = 'Open to the team'
    if (t === 'CHARTER_CHANGED') { s.brief = 'Re-sealed until re-accepted'; s.version += 1 }
    if (t === 'TEAM_CONFIRMED') s.team = 'Chosen'
    if (t === 'MEMBER_EXITED') s.exits += 1
    if (t === 'ESCROW_LOCKED') s.escrow += a
    if (t === 'ESCROW_REFUNDED') s.escrow -= a
    if (t === 'PAYOUT') s.paid += a
    if (t === 'CONTRIBUTION') s.contribs += 1
    if (t === 'AGENT_ACTION') s.ai += 1
    if (t === 'SIMILARITY_FLAG' || t === 'DISPUTE_OPENED' || t === 'LEAK_TRACED') s.flags += 1
    if (t === 'FLAG_CLEARED' || t === 'CONTRIBUTION_REVISED' || t === 'DISPUTE_DECISION') s.flags = Math.max(0, s.flags - 1)
    if (t === 'IDENTITY_REVEALED') s.names = 'Revealed'
    if (t === 'CREDENTIAL_ISSUED') s.creds += 1
  }
  return s
}

function TimeMachine({ p }) {
  const { tick, toast } = useApp()
  const [es, setEs] = useState(null)
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(false)
  const timer = useRef(null)
  useEffect(() => {
    api(`/projects/${p.id}/ledger`).then(d => { setEs(d.entries); setI(d.entries.length - 1) }).catch(e => toast(e.message, true))
  }, [p.id, tick, toast])
  useEffect(() => {
    if (!playing || !es) return undefined
    timer.current = setInterval(() => setI(x => {
      if (x >= es.length - 1) { setPlaying(false); return x }
      return x + 1
    }), 650)
    return () => clearInterval(timer.current)
  }, [playing, es])
  const prev = useMemo(() => (es && i > 0 ? stateAt(es, i - 1) : null), [es, i])
  const s = useMemo(() => (es && es.length ? stateAt(es, i) : null), [es, i])
  if (!es) return <p className="muted">Loading history…</p>
  if (!es.length) return <p className="muted">No history yet.</p>
  const e = es[i]
  const reached = STAGES.map(([label, types]) => {
    const first = es.findIndex(x => types.includes(x.type))
    return { label, first, on: first !== -1 && first <= i }
  })
  const current = [...reached].reverse().find(r => r.on)
  const hot = k => prev && prev[k] !== s[k]
  const tiles = [
    ['brief', 'Confidential brief', s.brief], ['version', 'Charter', `Version ${s.version}`], ['team', 'Team', s.exits ? `${s.team} · ${s.exits} exited` : s.team],
    ['escrow', 'Escrow locked', inr(s.escrow)], ['paid', 'Released', inr(s.paid)], ['contribs', 'Contributions', s.contribs],
    ['ai', 'AI actions', s.ai], ['flags', 'Open flags', s.flags], ['names', 'Real names', s.names], ['creds', 'Credentials', s.creds],
  ]
  return (
    <div className="card stack" style={{ gap: 16 }}>
      <div className="row between">
        <div><h3 style={{ margin: 0 }}>Project Time Machine</h3>
          <span className="small muted">Drag the slider to replay the project from the ledger. Nobody has to trust our database: the state is rebuilt from history.</span></div>
        <div className="row">
          <Btn kind="small" icon={RotateCcw} onClick={() => { setPlaying(false); setI(0) }}>Start</Btn>
          <Btn kind="primary" icon={playing ? Pause : Play} onClick={() => { if (i >= es.length - 1) setI(0); setPlaying(!playing) }}>{playing ? 'Pause' : 'Play history'}</Btn>
        </div>
      </div>
      <div className="tm-stages">
        {reached.map(r => (
          <button key={r.label} className={'tm-stage' + (current && current.label === r.label ? ' now' : r.on ? ' on' : '')}
            disabled={r.first === -1} onClick={() => { setPlaying(false); setI(r.first) }}>{r.label}</button>
        ))}
      </div>
      <div>
        <input type="range" className="tm" min={0} max={es.length - 1} value={i} aria-label="Ledger position"
          onChange={ev => { setPlaying(false); setI(Number(ev.target.value)) }} />
        <div className="row between small muted"><span>#{es[0].seq} · {es[0].ts}</span><span>#{es[es.length - 1].seq} · {es[es.length - 1].ts}</span></div>
      </div>
      <div className="tm-event">
        <div className="row between"><span className="row"><a className="seq-chip" href={`#/projects/${p.id}/ledger`}>#{e.seq}</a><b className="mono small">{e.type}</b></span><span className="small muted">{e.ts}</span></div>
        <div style={{ marginTop: 6 }}>{e.sealed ? 'Sealed entry' : e.text}</div>
        {e.actor && <div className="small muted">By {e.actor}{e.on_behalf_of ? ` · AI action owned by ${e.on_behalf_of}` : ''}</div>}
      </div>
      <div className="tm-tiles">
        {tiles.map(([k, l, v]) => <div key={k} className={'tm-tile' + (hot(k) ? ' hot' : '')}><span className="l">{l}</span><span className="v">{v}</span></div>)}
      </div>
    </div>
  )
}

/* ---------------- 3. Proof Graph ---------------- */
const KIND_ICON = { contribution: FileText, ai: Bot, integrity: ScanSearch, sprint: Flag, review: Scale, accept: BadgeCheck, pay: IndianRupee, credential: Award }

function ProofGraph({ p }) {
  const { tick, toast } = useApp()
  const [cs, setCs] = useState(null)
  const [cid, setCid] = useState(null)
  const [g, setG] = useState(null)
  useEffect(() => {
    api(`/projects/${p.id}/workspace`).then(d => {
      setCs(d.contributions)
      if (d.contributions.length) setCid(c => c || d.contributions[0].id)
    }).catch(e => toast(e.message, true))
  }, [p.id, tick, toast])
  useEffect(() => { if (cid) { setG(null); api(`/contributions/${cid}/proof`).then(setG).catch(e => toast(e.message, true)) } }, [cid, tick, toast])
  if (!cs) return <p className="muted">Loading contributions…</p>
  if (!cs.length) return <Alert title="No contributions yet">The proof graph appears once the team adds work in the Workspace.</Alert>
  const done = g ? g.nodes.filter(n => n.ok).length : 0
  return (
    <div className="grid-proof">
      <div className="card stack" style={{ alignSelf: 'start', gap: 8 }}>
        <span className="eyebrow">Pick a contribution</span>
        {cs.map(c => (
          <button key={c.id} className={'gpick' + (cid === c.id ? ' on' : '')} onClick={() => setCid(c.id)}>
            <b>{c.title}</b><span className="small muted">{c.owner} · {c.milestone_title}</span>
          </button>
        ))}
      </div>
      <div className="card stack" style={{ gap: 12 }}>
        <div className="row between">
          <div><h3 style={{ margin: 0 }}>Research Proof Graph</h3>
            <span className="small muted">One contribution followed from creation to payment and credential. Every step points to its ledger entry.</span></div>
          {g && <Pill tone={done === g.nodes.length ? 'ok' : 'warn'}>{done}/{g.nodes.length} steps proven</Pill>}
        </div>
        {!g ? <p className="muted">Building the graph…</p> : (
          <div className="graph">
            {g.nodes.map((n, k) => {
              const Icon = KIND_ICON[n.kind] || FileText
              return (
                <React.Fragment key={k}>
                  {k > 0 && <div className="gedge" />}
                  <div className={'gnode ' + (n.kind === 'ai' ? 'ai' : n.ok ? 'ok' : 'pending')} style={{ animationDelay: k * 0.08 + 's' }}>
                    <span className="gi"><Icon size={19} /></span>
                    <div style={{ minWidth: 0 }}>
                      <b>{n.title}</b><span className="small muted">{n.who}</span>
                      {n.lines.map((l, j) => <div key={j} className="small">{l}</div>)}
                      {n.cred_hash && <a className="small" href={`#/verify/${n.cred_hash}`}>Verify this credential publicly →</a>}
                    </div>
                    <span className="stack" style={{ gap: 4, alignItems: 'flex-end' }}>
                      {n.seq != null && <a className="seq-chip" href={`#/projects/${p.id}/ledger`}>#{n.seq}</a>}
                      {n.ok ? <Pill tone="ok" icon={Check}>Proven</Pill> : <Pill>Pending</Pill>}
                    </span>
                  </div>
                </React.Fragment>
              )
            })}
          </div>
        )}
        {g && <div className="small muted">{g.ledger.ok ? '✓ ' : '✕ '}{g.ledger.message}</div>}
      </div>
    </div>
  )
}

/* ---------------- 4. What if? ---------------- */
// Moving one slider shares the rest of the 100% among the others, keeping their proportions.
function rebalance(w, key, v) {
  const others = Object.keys(w).filter(k => String(k) !== String(key))
  const rest = 100 - v
  const sum = others.reduce((a, k) => a + Number(w[k]), 0)
  const out = { ...w, [key]: v }
  let used = 0
  others.forEach((k, i) => {
    const x = i === others.length - 1 ? rest - used : Math.round(sum ? (w[k] / sum) * rest : rest / others.length)
    out[k] = Math.max(0, x); used += out[k]
  })
  return out
}
function WhatIf({ p }) {
  const { toast } = useApp()
  const ms = p.milestones.filter(m => m.amount > 0)
  const students = p.team.filter(t => t.kind === 'student' && (t.status === 'selected' || t.status === 'exited'))
  const [mid, setMid] = useState(ms[0]?.id)
  const m = ms.find(x => x.id === mid)
  const base = () => {
    const w = {}
    const mw = (m && m.weights) || {}
    const has = Object.keys(mw).length
    students.forEach(s => { w[s.user_id] = has ? Number(mw[s.user_id] || 0) : Math.round(100 / Math.max(1, students.length)) })
    return w
  }
  const [amount, setAmount] = useState(m?.amount || 0)
  const [w, setW] = useState(base)
  const [r, setR] = useState(null)
  useEffect(() => { setAmount(m?.amount || 0); setW(base()) }, [mid]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!m) return
    const t = setTimeout(() => api(`/projects/${p.id}/simulate`, { method: 'POST', body: { milestone_id: m.id, amount: Number(amount) || 0, weights: w } })
      .then(setR).catch(e => toast(e.message, true)), 200)
    return () => clearTimeout(t)
  }, [amount, w, mid]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!ms.length) return <Alert title="Nothing to simulate">What-if works on paid sprints. This project pays in credentials and co-authorship.</Alert>
  const sum = Object.values(w).reduce((a, b) => a + Number(b), 0)
  const rowsOut = r ? r.whatif.map(x => {
    const c = r.current.find(y => y.user_id === x.user_id && y.label === x.label)
    return { ...x, before: c ? c.amount : 0 }
  }) : []
  return (
    <div className="grid-proof">
      <div className="card stack" style={{ alignSelf: 'start' }}>
        <span className="eyebrow">Change the inputs</span>
        <div className="field"><label htmlFor="wi-m">Sprint</label>
          <select id="wi-m" className="input" value={mid} onChange={e => setMid(Number(e.target.value))}>
            {ms.map(x => <option key={x.id} value={x.id}>{x.title} · {inr(x.amount)}</option>)}
          </select></div>
        <div className="field"><label htmlFor="wi-a">Sprint amount (₹)</label>
          <input id="wi-a" className="input" type="number" min={0} step={1000} value={amount} onChange={e => setAmount(e.target.value)} /></div>
        <div className="row">
          <Btn kind="small" onClick={() => setAmount(0)}>Make it unpaid</Btn>
          <Btn kind="small" onClick={() => { setAmount(m.amount); setW(base()) }}>Back to actual</Btn>
        </div>
        <span className="eyebrow" style={{ marginTop: 6 }}>Impact weights (blind review)</span>
        {students.map(s => (
          <div key={s.user_id} className="field">
            <label className="row between" htmlFor={'wi-' + s.user_id}><span>{s.name}</span><b>{w[s.user_id] ?? 0}%</b></label>
            <input id={'wi-' + s.user_id} type="range" className="tm" min={0} max={100} value={w[s.user_id] ?? 0}
              onChange={e => setW(rebalance(w, s.user_id, Number(e.target.value)))} />
          </div>
        ))}
        <span className={'small ' + (Math.abs(sum - 100) > 1 ? 'diff down' : 'muted')}>Weights total {sum}%{Math.abs(sum - 100) > 1 ? ' (scaled to 100%)' : ''}</span>
      </div>
      <div className="card stack">
        <div><h3 style={{ margin: 0 }}>Counterfactual fairness simulator</h3>
          <span className="small muted">See how every share changes before anyone accepts a decision. Nothing here is saved.</span></div>
        {r && r.notes.filter(n => !n.startsWith('Weights')).map((n, i) => <Alert key={i} tone="warn" icon={Scale} title="This would be a charter change">{n}</Alert>)}
        {r && (
          <table className="table">
            <thead><tr><th>Who</th><th style={{ textAlign: 'right' }}>Actual</th><th style={{ textAlign: 'right' }}>What if</th><th style={{ textAlign: 'right' }}>Difference</th></tr></thead>
            <tbody>
              {rowsOut.map((x, i) => {
                const d = x.amount - x.before
                return (
                  <tr key={i}>
                    <td><b>{x.name}</b><div className="small muted">{x.explanation}</div></td>
                    <td style={{ textAlign: 'right' }} className="mono">{inr(x.before)}</td>
                    <td style={{ textAlign: 'right' }} className="mono">{inr(x.amount)}</td>
                    <td style={{ textAlign: 'right' }} className={'mono diff ' + (d > 0 ? 'up' : d < 0 ? 'down' : '')}>{d === 0 ? '–' : (d > 0 ? '+' : '−') + inr(Math.abs(d))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

/* ---------------- 5. AI Red-Team ---------------- */
function RedTeam({ p }) {
  const { toast, refresh } = useApp()
  const [r, setR] = useState(null)
  const [n, setN] = useState(0)
  const [busy, setBusy] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearInterval(timer.current), [])
  const go = async () => {
    clearInterval(timer.current)
    setBusy(true); setR(null); setN(0)
    try {
      const d = await api(`/projects/${p.id}/redteam`, { method: 'POST' })
      setR(d)
      let k = 0
      timer.current = setInterval(() => { k += 1; setN(k); if (k >= d.tests.length) { clearInterval(timer.current); setBusy(false); refresh() } }, 550)
    } catch (e) { toast(e.message, true); setBusy(false) }
  }
  const finished = r && n >= r.tests.length
  return (
    <div className="card stack" style={{ gap: 14 }}>
      <div className="row between">
        <div><h3 style={{ margin: 0 }}>AI Red-Team mode</h3>
          <span className="small muted">Instead of telling you our AI is safe, we let you attack it. Five real attacks run against the live checks.</span></div>
        <Btn kind="redbtn" icon={Swords} busy={busy} onClick={go}>{r ? 'Run again' : 'Run AI security test'}</Btn>
      </div>
      {!r && <Alert icon={ShieldCheck} title="What gets attacked">Prompt injection, cross-project access, data export, confidential-brief theft and rewriting the ledger. The run itself is recorded in the ledger.</Alert>}
      {r && r.tests.slice(0, n).map((t, i) => (
        <div key={i} className="rt">
          <span className="n">{String(i + 1).padStart(2, '0')}</span>
          <div style={{ minWidth: 0 }}><b>{t.name}</b><div className="small">{t.attack}</div><div className="small muted">{t.how}</div></div>
          {t.blocked ? <Pill tone="ok" icon={ShieldCheck}>Blocked</Pill> : <Pill tone="bad" icon={ShieldAlert}>Not blocked</Pill>}
        </div>
      ))}
      {busy && r && n < r.tests.length && <span className="small muted">Running attack {n + 1} of {r.tests.length}…</span>}
      {finished && (
        <div className="tm-event row between">
          <span><span className="eyebrow">AI security score</span><div className="big-score" style={{ color: r.passed === r.total ? 'var(--ok)' : 'var(--bad)' }}>{r.passed}/{r.total}</div></span>
          <span className="small muted" style={{ maxWidth: 320 }}>{r.passed === r.total ? 'Every attack was stopped. The result is now a ledger entry (REDTEAM_RUN).' : 'Some attacks got through. Check the access rules.'}</span>
        </div>
      )}
    </div>
  )
}
