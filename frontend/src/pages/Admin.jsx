import React, { useEffect, useState } from 'react'
import { ShieldCheck, Scale, Fingerprint, RotateCcw, UserCheck, GraduationCap, Ban, BadgeCheck, Radar, ChevronDown, ChevronUp, Send, KeyRound, BarChart3 } from 'lucide-react'
import { api, inr } from '../api.js'
import { LinkBox } from './Access.jsx'
import { useApp, Btn, Pill, useAction, Alert, Avatar } from '../ui.jsx'
import { go } from '../App.jsx'

export default function Admin() {
  const { user, users, tick, loadUsers, toast } = useApp()
  const [run, busy] = useAction()
  const [disputes, setDisputes] = useState([])
  const [projects, setProjects] = useState([])
  const [leak, setLeak] = useState({ pid: 1, text: '', result: null })
  useEffect(() => {
    api('/admin/disputes').then(setDisputes).catch(() => {})
    api('/projects').then(setProjects).catch(e => toast(e.message, true))
    loadUsers()
  }, [tick, loadUsers, toast])
  if (user.role !== 'admin') return <Alert tone="warn" title="Admins only." />
  const pending = users.filter(u => u.role !== 'admin' && (!u.verified || (u.verify_level || 0) < 2 || (u.is_minor && !u.guardian_consent)))
  return (
    <>
      <div className="page-head"><div><div className="eyebrow">Governance</div><h1>Admin</h1>
        <p className="sub" style={{ margin: '4px 0 0' }}>Admins verify identities, decide disputes from evidence and audit the ledger. They cannot edit ledger entries or payments: every decision is a new entry.</p></div>
        <Btn icon={RotateCcw} busy={busy} onClick={() => run(() => api('/demo/reset', { method: 'POST' }), 'Demo data reset to the starting point', () => go('projects'))}>Reset demo data</Btn></div>
      <PilotTools projects={projects} users={users} />
      <ReviewChecks />
      <div className="grid g2">
        <div className="card stack">
          <h3><UserCheck size={16} />Identity verification <small>level 1: ID · level 2: institution · expert leads need level 2</small></h3>
          {pending.length === 0 ? <p className="muted" style={{ margin: 0 }}>Nobody is waiting.</p> : pending.map(u => (
            <div key={u.id} className="row between" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 8 }}>
              <div className="row"><Avatar name={u.name} role={u.role} /><div><b>{u.name}</b><div className="small muted">{u.role} · {u.email}{u.is_minor ? ' · under 18' : ''}</div>
                <div className="row" style={{ gap: 4, marginTop: 3 }}><Pill tone={(u.verify_level || 0) >= 2 ? 'ok' : (u.verify_level || 0) === 1 ? 'warn' : 'bad'}>Level {u.verify_level || 0}: {u.verify_label || 'Not verified'}</Pill>
                  {(u.coi || []).length > 0 && <Pill tone="warn">{u.coi.length} conflict{u.coi.length > 1 ? 's' : ''} declared</Pill>}</div></div></div>
              <div className="row">
                {!u.verified && <Btn kind="primary" icon={ShieldCheck} busy={busy} onClick={() => run(() => api(`/admin/users/${u.id}/verify`, { method: 'POST' }), `${u.name}: level 1, ID verified`, loadUsers)}>Verify ID (level 1)</Btn>}
                {!!u.verified && (u.verify_level || 0) < 2 && <Btn icon={ShieldCheck} busy={busy} onClick={() => run(() => api(`/admin/users/${u.id}/institution`, { method: 'POST' }), `${u.name}: level 2, institution verified`, loadUsers)}>Verify institution (level 2)</Btn>}
                {u.is_minor && !u.guardian_consent ? <Btn busy={busy} onClick={() => run(() => api(`/admin/users/${u.id}/guardian`, { method: 'POST' }), 'Guardian consent recorded')}>Record guardian consent</Btn> : null}
              </div>
            </div>))}
        </div>
        <div className="card stack">
          <h3><Fingerprint size={16} />Leak tracing <small>trap records in each member's copy</small></h3>
          <select className="input" aria-label="Project" value={leak.pid} onChange={e => setLeak({ ...leak, pid: Number(e.target.value), result: null })}>
            {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          <textarea className="input" aria-label="Leaked file text" placeholder="Paste the text of a file found online" value={leak.text} onChange={e => setLeak({ ...leak, text: e.target.value, result: null })} />
          <div className="row">
            <Btn kind="small" busy={busy} onClick={() => api(`/demo/leaked-file/${leak.pid}`).then(r => setLeak({ ...leak, text: r.text, result: null })).catch(e => run(() => Promise.reject(e)))}>Demo: load a leaked file</Btn>
            <label className="btn small file-btn" style={{ cursor: 'pointer' }}>Attach leaked file (PDF, CSV, TXT)
              <input type="file" accept=".pdf,.csv,.txt" className="sr-only" onChange={e => { const fl = e.target.files[0]; if (!fl) return
                const rd = new FileReader(); rd.onload = () => setLeak({ ...leak, file: { name: fl.name, b64: rd.result }, result: null }); rd.readAsDataURL(fl) }} /></label>
            <Btn kind="primary" busy={busy} disabled={!leak.text.trim() && !leak.file} onClick={() => run(() => api(`/projects/${leak.pid}/leak-check`, { method: 'POST', body: { text: leak.text, file_b64: leak.file?.b64 || '', file_name: leak.file?.name || '' } }),
              r => r.found ? `Likely source: ${r.name} (${r.alias})` : 'No fingerprint found', r => setLeak({ ...leak, result: r }))}>Trace leak</Btn>
          </div>
          {leak.file && <span className="small muted">Attached: {leak.file.name}</span>}
          {leak.result && (leak.result.found
            ? <Alert tone="bad" icon={Fingerprint} title={`Likely source: ${leak.result.name} (${leak.result.alias})`}>
                {leak.result.copy_id && <div>Copy ID <span className="mono">{leak.result.copy_id}</span> · issued {leak.result.issued} · last downloaded {leak.result.downloaded} ({leak.result.downloads} download{leak.result.downloads === 1 ? '' : 's'})</div>}
                <div>Found: {leak.result.methods.join('; ')}.</div>
                <div className="small" style={{ marginTop: 4 }}>{leak.result.note} Logged in the ledger.</div></Alert>
            : <Alert tone="ok" title="No copy ID, invisible fingerprint or trap rows found." />)}
        </div>
      </div>
      <CollusionMonitor />
      <div className="card stack">
        <h3><Scale size={16} />Disputes <small>decide from charter targets, results and ledger evidence</small></h3>
        {disputes.length === 0 ? <p className="muted" style={{ margin: 0 }}>No disputes.</p> : disputes.map(d => d.kind === 'credit' ? <CreditChallenge key={d.id} d={d} run={run} busy={busy} /> : (
          <div key={d.id} className="stack" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 12 }}>
            <div className="row between"><b>{d.project_title} · {d.milestone.title}</b><Pill tone={d.status === 'open' ? 'warn' : 'ok'}>{d.status === 'open' ? 'Open' : `Decided: ${d.pct ? d.pct + '% released' : 'revise'}`}</Pill></div>
            <div className="grid g3" style={{ gap: 10 }}>
              <div><div className="eyebrow">Failed target (sponsor)</div>{d.milestone.decision?.criterion || '–'}<div className="small muted">{d.milestone.decision?.reason}</div></div>
              <div><div className="eyebrow">Submitted results</div>{Object.entries(d.milestone.metrics || {}).map(([k, v]) => <div key={k} className="small">{k}: <b style={{ display: 'inline' }}>{v}</b></div>)}</div>
              <div><div className="eyebrow">Team's argument ({d.raised_by_name})</div><span className="small">{d.reason}</span></div>
            </div>
            {d.status === 'open' && (
              <div className="row">
                <Btn busy={busy} onClick={() => run(() => api(`/disputes/${d.id}/decide`, { method: 'POST', body: { pct: 100, note: 'Targets met as written.' } }), 'Decision recorded: 100% released')}>Release 100%</Btn>
                <Btn kind="gold" busy={busy} onClick={() => run(() => api(`/disputes/${d.id}/decide`, { method: 'POST', body: { pct: 70, note: 'Server target met; on-device target partly met.' } }), 'Decision recorded: 70% released, 30% refunded')}>Release 70%</Btn>
                <Btn busy={busy} onClick={() => run(() => api(`/disputes/${d.id}/decide`, { method: 'POST', body: { pct: 0, note: 'Target not met; revise within 7 days.' } }), 'Decision recorded: revise')}>Ask for revision</Btn>
                <Btn kind="small" onClick={() => go(`projects/${d.project_id}/ledger`)}>Open ledger evidence</Btn>
              </div>)}
          </div>))}
      </div>
    </>
  )
}

// A challenge to accepted work: its research credit is frozen until the admin restores or revokes it.
// Pilot tools: invite people by link, issue password links, and watch the numbers a pilot is judged on.
function PilotTools({ projects, users }) {
  const [run, busy] = useAction()
  const [inv, setInv] = useState({ role: 'student', email: '', project_id: '', days: 7 })
  const [link, setLink] = useState(null)
  const [who, setWho] = useState('')
  const [reset, setReset] = useState(null)
  const [stats, setStats] = useState(null)
  useEffect(() => { api('/admin/analytics').then(setStats).catch(() => {}) }, [link, reset])
  const people = users.filter(u => u.role !== 'admin')
  return (
    <div className="grid g2">
      <div className="card stack">
        <h3><Send size={16} />Invite people <small>one-time link, sent by you</small></h3>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <select className="input" aria-label="Role" value={inv.role} onChange={e => setInv({ ...inv, role: e.target.value })} style={{ width: 'auto' }}>
            <option value="student">Student</option><option value="expert">Expert</option><option value="sponsor">Sponsor</option></select>
          <input className="input" aria-label="Email (optional)" placeholder="Email (optional: locks the invite to it)" value={inv.email} onChange={e => setInv({ ...inv, email: e.target.value })} style={{ flex: 1, minWidth: 180 }} />
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <select className="input" aria-label="Project (optional)" value={inv.project_id} disabled={inv.role === 'sponsor'} onChange={e => setInv({ ...inv, project_id: e.target.value })} style={{ flex: 1 }}>
            <option value="">No project (platform invite)</option>{projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
          <select className="input" aria-label="Valid for" value={inv.days} onChange={e => setInv({ ...inv, days: Number(e.target.value) })} style={{ width: 'auto' }}>
            {[1, 3, 7, 14, 30].map(d => <option key={d} value={d}>{d} day{d > 1 ? 's' : ''}</option>)}</select>
          <Btn kind="primary" icon={Send} busy={busy} onClick={() => run(() => api('/invites', { method: 'POST', body: { ...inv, project_id: inv.role !== 'sponsor' && inv.project_id ? Number(inv.project_id) : null } }), 'Invite link ready: copy it and send it', setLink)}>Create invite link</Btn>
        </div>
        {link && <LinkBox link={link.link} note={`For a ${link.role}. Works once, until ${link.expires_at}. Only a fingerprint of the link is stored.`} />}
        <h3 style={{ marginTop: 8 }}><KeyRound size={16} />Password link</h3>
        <div className="row" style={{ gap: 8 }}>
          <select className="input" aria-label="Person" value={who} onChange={e => setWho(e.target.value)} style={{ flex: 1 }}>
            <option value="">Choose a person</option>{people.map(u => <option key={u.id} value={u.id}>{u.name} · {u.email}</option>)}</select>
          <Btn busy={busy} disabled={!who} onClick={() => run(() => api(`/admin/users/${who}/reset-link`, { method: 'POST' }), 'Password link ready', setReset)}>Create link</Btn>
        </div>
        {reset && <LinkBox link={reset.link} note={`Works once, for 24 hours. Setting a password signs out the person's older logins.`} />}
      </div>
      <div className="card stack">
        <h3><BarChart3 size={16} />Pilot numbers <small>counted from the ledger</small></h3>
        {!stats ? <p className="muted">Loading…</p> : <>
          <div className="impact" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
            <div><span className="v">{stats.projects_started}/{stats.projects}</span><span className="l">Projects started</span></div>
            <div><span className="v">{stats.milestones_accepted}</span><span className="l">Milestones accepted</span></div>
            <div><span className="v">{inr(stats.money_released)}</span><span className="l">Paid to people</span></div>
            <div><span className="v">{stats.open_disputes}</span><span className="l">Open disputes</span></div>
          </div>
          <div className="small muted">People: {Object.entries(stats.users).map(([r, n]) => `${n} ${r}${n === 1 ? '' : 's'}`).join(' · ')}</div>
          <div className="tbl"><table>
            <thead><tr><th>Week of</th><th className="num">Active people</th><th className="num">Contributions</th><th className="num">Milestones accepted</th></tr></thead>
            <tbody>{stats.weeks.map(w => <tr key={w.week}><td>{w.week}</td><td className="num">{w.active_users}</td><td className="num">{w.contributions}</td><td className="num">{w.milestones_accepted}</td></tr>)}</tbody>
          </table></div>
        </>}
      </div>
    </div>
  )
}

function CreditChallenge({ d, run, busy }) {
  const pts = (d.credits || []).reduce((a, c) => a + (c?.points || 0), 0)
  return (
    <div className="stack" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 12 }}>
      <div className="row between"><b className="row" style={{ gap: 6 }}><GraduationCap size={15} color="var(--gold)" />Credit challenge · {d.project_title}</b>
        <Pill tone={d.status === 'open' ? 'warn' : 'ok'}>{d.status === 'open' ? `Open: ${pts} credits frozen` : `Decided: ${d.pct ? 'credit restored' : 'credit revoked'}`}</Pill></div>
      <div className="grid g3" style={{ gap: 10 }}>
        <div><div className="eyebrow">Accepted contribution</div>{d.contribution?.title}<div className="small muted">by {d.contribution?.owner} · {Math.round((d.contribution?.similarity || 0) * 100)}% similar · ledger #{d.contribution?.ledger_seq}</div></div>
        <div><div className="eyebrow">Credit affected</div>{(d.credits || []).map(c => c && <div key={c.id} className="small">+{c.points} · {c.reason} <span className="muted">({c.status.replace('_', ' ')})</span></div>)}</div>
        <div><div className="eyebrow">Challenge ({d.raised_by_name})</div><span className="small">{d.reason}</span>{d.note && <div className="small muted">Decision: {d.note}</div>}</div>
      </div>
      {d.status === 'open' && (
        <div className="row">
          <Btn icon={BadgeCheck} busy={busy} onClick={() => run(() => api(`/disputes/${d.id}/credit-decision`, { method: 'POST', body: { outcome: 'restore', note: 'Work checked; challenge not upheld.' } }), r => `Credit restored: ${r.restored} credits verified again (ledger #${r.seq})`)}>Restore credit</Btn>
          <Btn kind="danger" icon={Ban} busy={busy} onClick={() => run(() => api(`/disputes/${d.id}/credit-decision`, { method: 'POST', body: { outcome: 'revoke', note: 'Challenge upheld after checking the evidence.' } }), r => `Correction entry #${r.seq}: ${r.revoked} credits revoked${r.clawback ? `, ₹${r.clawback.toLocaleString('en-IN')} clawed back` : ''}. History kept.`)}>Revoke credit</Btn>
          <Btn kind="small" onClick={() => go(`projects/${d.project_id}/ledger`)}>Open ledger evidence</Btn>
        </div>)}
    </div>
  )
}

// Anti-collusion: finds SUSPICIOUS PATTERNS and asks a human to look. It never declares anyone guilty
// and never changes credit or payment by itself.
function CollusionMonitor() {
  const { tick } = useApp()
  const [run, busy] = useAction()
  const [flags, setFlags] = useState([])
  const [open, setOpen] = useState(null)
  const [note, setNote] = useState({})
  useEffect(() => { api('/admin/collusion').then(setFlags).catch(() => {}) }, [tick])
  const decide = (f, decision) => run(() => api(`/admin/collusion/${f.id}/decide`, { method: 'POST', body: { decision, note: note[f.id] || '' } }),
    r => `${decision === 'clear' ? 'Flag cleared' : 'Escalated'} and recorded as ledger entry #${r.seq}`)
  return (
    <div className="card stack">
      <div className="row between">
        <h3 style={{ margin: 0 }}><Radar size={16} />Anti-collusion monitor <small>patterns for human review, never an automatic verdict</small></h3>
        <Btn kind="primary" icon={Radar} busy={busy} onClick={() => run(() => api('/admin/collusion/scan', { method: 'POST' }),
          r => `Checked ${r.pairs_checked} pairs; ${r.new_flags} new pattern${r.new_flags === 1 ? '' : 's'} for review`, r => setFlags(r.flags))}>Scan now</Btn>
      </div>
      <span className="small muted">Signals: repeated maximum scores or outsized weights from the same reviewer, repeated team approvals, submissions within two minutes of each other, near-identical or highly similar work, both members always on maximum scores.</span>
      {!flags.length ? <p className="muted small" style={{ margin: 0 }}>No suspicious patterns. Run a scan, or use the stress test to add a synthetic one.</p> : flags.map(f => (
        <div key={f.id} className={'collusion ' + f.status}>
          <div className="row between" style={{ alignItems: 'flex-start' }}>
            <div style={{ minWidth: 0 }}>
              <div className="row" style={{ gap: 6 }}><AlertTriangleIcon /><b>{f.status === 'open' ? 'SUSPICIOUS PATTERN DETECTED' : f.status === 'escalated' ? 'ESCALATED FOR INVESTIGATION' : 'CLEARED'}</b></div>
              <div>{f.a.name} ↔ {f.b.name} <span className="small muted">· {f.projects.join(' · ')}</span></div>
            </div>
            <div className="stack" style={{ alignItems: 'flex-end', gap: 4 }}>
              <span className="risk"><b>{f.risk}</b>/100 risk</span>
              <Pill tone={f.status === 'open' ? 'warn' : f.status === 'escalated' ? 'bad' : 'ok'}>{f.status === 'open' ? 'Human review required' : f.status}</Pill>
            </div>
          </div>
          <div className="meter"><i style={{ width: f.risk + '%', background: f.risk >= 70 ? 'var(--bad)' : 'var(--gold-bright)' }} /></div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <Btn kind="small" onClick={() => setOpen(open === f.id ? null : f.id)}>{open === f.id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}Review evidence</Btn>
            {f.ledger_seq && <span className="seq-chip">Platform ledger #{f.ledger_seq}</span>}
          </div>
          {open === f.id && (
            <div className="stack" style={{ gap: 8 }}>
              <ul className="stress-ev">{f.evidence.map((e, i) => <li key={i}>{e}</li>)}</ul>
              {f.note && <div className="small muted">Decision note: {f.note}</div>}
              {f.status !== 'cleared' && (
                <>
                  <input className="input" aria-label="What you checked" placeholder="What you checked and why (required, recorded in the ledger)" value={note[f.id] || ''} onChange={e => setNote({ ...note, [f.id]: e.target.value })} />
                  <div className="row">
                    <Btn icon={BadgeCheck} busy={busy} disabled={!(note[f.id] || '').trim()} onClick={() => decide(f, 'clear')}>Clear flag</Btn>
                    {f.status !== 'escalated' && <Btn kind="danger" icon={Ban} busy={busy} disabled={!(note[f.id] || '').trim()} onClick={() => decide(f, 'escalate')}>Escalate</Btn>}
                  </div>
                </>)}
            </div>)}
        </div>))}
    </div>
  )
}

function AlertTriangleIcon() { return <Fingerprint size={15} color="var(--gold)" /> }

// Reviews that experts recorded even though the review checks raised warnings (from REVIEW_CHECKS_CONFIRMED entries).
function ReviewChecks() {
  const { tick } = useApp()
  const [list, setList] = useState(null)
  useEffect(() => { api('/admin/review-checks').then(setList).catch(() => setList([])) }, [tick])
  return (
    <section className="card stack">
      <h3>Reviews recorded despite checks <small>{list ? list.length : '…'} · each one is a signed ledger entry</small></h3>
      {!list ? <p className="muted small" style={{ margin: 0 }}>Loading…</p>
        : !list.length ? <p className="muted small" style={{ margin: 0 }}>None yet. Every expert review so far passed the checks.</p>
        : <div className="tbl"><table><thead><tr><th>When</th><th>Project · sprint</th><th>Expert</th><th>Checks the expert confirmed</th></tr></thead><tbody>
          {list.map(x => <tr key={x.ledger_seq + '-' + x.project_id}>
            <td className="small">{x.at}<div className="muted">ledger #{x.ledger_seq}</div></td>
            <td><a href={`#/projects/${x.project_id}/ledger`}>{x.project}</a><div className="small muted">{x.sprint}</div></td>
            <td>{x.expert}</td>
            <td><ul className="small" style={{ margin: 0, paddingLeft: 16 }}>{x.warnings.map(w => <li key={w}>{w}</li>)}</ul></td>
          </tr>)}</tbody></table></div>}
    </section>
  )
}
