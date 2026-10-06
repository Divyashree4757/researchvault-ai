import React, { useEffect, useState } from 'react'
import { ShieldCheck, Scale, Fingerprint, RotateCcw, UserCheck, GraduationCap, Ban, BadgeCheck } from 'lucide-react'
import { api } from '../api.js'
import { useApp, Btn, Pill, useAction, Alert, Avatar } from '../ui.jsx'
import { go } from '../App.jsx'

export default function Admin() {
  const { user, users, tick, loadUsers } = useApp()
  const [run, busy] = useAction()
  const [disputes, setDisputes] = useState([])
  const [projects, setProjects] = useState([])
  const [leak, setLeak] = useState({ pid: 1, text: '', result: null })
  useEffect(() => {
    api('/admin/disputes').then(setDisputes).catch(() => {})
    api('/projects').then(setProjects)
    loadUsers()
  }, [tick, loadUsers])
  if (user.role !== 'admin') return <Alert tone="warn" title="Admins only." />
  const pending = users.filter(u => u.role !== 'admin' && (!u.verified || (u.verify_level || 0) < 2 || (u.is_minor && !u.guardian_consent)))
  return (
    <>
      <div className="page-head"><div><div className="eyebrow">Governance</div><h1>Admin</h1>
        <p className="sub" style={{ margin: '4px 0 0' }}>Admins verify identities, decide disputes from evidence and audit the ledger. They cannot edit ledger entries or payments: every decision is a new entry.</p></div>
        <Btn icon={RotateCcw} busy={busy} onClick={() => run(() => api('/demo/reset', { method: 'POST' }), 'Demo data reset to the starting point', () => go('projects'))}>Reset demo data</Btn></div>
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
            <Btn kind="primary" busy={busy} disabled={!leak.text.trim()} onClick={() => run(() => api(`/projects/${leak.pid}/leak-check`, { method: 'POST', body: { text: leak.text } }),
              r => r.found ? `Traced to ${r.name} (${r.alias})` : 'No trap records found', r => setLeak({ ...leak, result: r }))}>Trace leak</Btn>
          </div>
          {leak.result && (leak.result.found
            ? <Alert tone="bad" icon={Fingerprint} title={`Matches the copy issued to ${leak.result.name} (${leak.result.alias})`}>Trap records found: <span className="mono">{leak.result.records.join(', ')}</span>. Logged in the ledger and opened for review.</Alert>
            : <Alert tone="ok" title="No trap records found in this text." />)}
        </div>
      </div>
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
