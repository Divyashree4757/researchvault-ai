import React from 'react'
import { Lock, Unlock, Send, Check } from 'lucide-react'
import { api } from '../../api.js'
import { useApp, Btn, Locked, Pill, useAction, Alert } from '../../ui.jsx'

export default function Overview({ p, me }) {
  const { user } = useApp()
  const [run, busy] = useAction()
  const sel = p.team.filter(t => t.status === 'selected')
  const steps = [
    ['Posted', true],
    ['Scoped by AI', p.milestones.length > 0],
    ['Team matched', sel.length > 0],
    ['Charter accepted', p.all_accepted],
    ['Escrow locked', p.milestones.some(m => m.escrow !== 'none' || m.status !== 'planned')],
    ['Work submitted', p.milestones.some(m => ['submitted', 'accepted', 'rejected', 'disputed'].includes(m.status))],
    ['Fair Swap', p.milestones.some(m => m.status === 'accepted')],
  ]
  const canApply = ['student', 'expert'].includes(user.role) && !me.member_status && p.status === 'open'
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="card">
        <div className="row" style={{ gap: 0, justifyContent: 'space-between' }}>
          {steps.map(([label, done], i) => (
            <div key={label} className="row" style={{ gap: 6, flex: 1, minWidth: 110 }}>
              <span style={{ width: 22, height: 22, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 11, fontFamily: 'var(--mono)',
                background: done ? 'var(--ok)' : 'var(--sunk)', color: done ? '#fff' : 'var(--muted)', border: '1px solid ' + (done ? 'var(--ok)' : 'var(--line)') }}>
                {done ? <Check size={13} /> : i + 1}</span>
              <span className="small" style={{ fontWeight: done ? 600 : 400, color: done ? 'var(--ink)' : 'var(--muted)' }}>{label}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="grid g2">
        <div className="card stack">
          <h3>Public summary <small>visible to everyone</small></h3>
          <p style={{ margin: 0, fontSize: 15 }}>{p.summary}</p>
          <div className="row">{p.skills.map(s => <Pill key={s}>{s}</Pill>)}</div>
          <dl className="stack small" style={{ margin: 0, gap: 4 }}>
            <div><span className="muted">Rewards: </span>{p.charter.terms.rewards}</div>
            <div><span className="muted">Duration: </span>{p.duration || 'Not stated'}</div>
            <div><span className="muted">Team: </span>{sel.length ? sel.map(t => t.name).join(', ') : 'Not chosen yet'}</div>
          </dl>
          {canApply && <div><Btn kind="primary" icon={Send} busy={busy} disabled={!user.verified}
            onClick={() => run(() => api(`/projects/${p.id}/apply`, { method: 'POST' }), r => `Applied. You appear to the sponsor as ${r.alias}.`)}>Apply to this project</Btn>
            {!user.verified && <p className="small muted">Your identity must be verified by an admin first.</p>}</div>}
          {me.member_status && !me.is_sponsor && <Alert tone="info" title={`You applied as ${me.alias}.`}>The sponsor and expert see your alias and skills, not your name or college, until the Fair Swap.</Alert>}
        </div>
        <div className="card stack">
          <h3>{p.brief ? <Unlock size={15} /> : <Lock size={15} />}Confidential brief <small>{p.brief ? 'unlocked for you' : 'sealed'}</small></h3>
          {p.brief
            ? <p style={{ margin: 0 }}>{p.brief}</p>
            : <Locked title="Brief sealed">{p.brief_lock_reason}</Locked>}
          <div className="small muted">Sealed hash (public): <span className="mono">{p.brief_hash.slice(0, 32)}…</span></div>
        </div>
      </div>
    </div>
  )
}
