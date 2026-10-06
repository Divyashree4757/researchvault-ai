import React, { useEffect, useState } from 'react'
import { ArrowLeft, Check, X, CircleDashed } from 'lucide-react'
import { api, inr, isPaid } from '../api.js'
import { useApp, Pill } from '../ui.jsx'
import { go } from '../App.jsx'
import { MODEL } from './Projects.jsx'
import Overview from './project/Overview.jsx'
import Team from './project/Team.jsx'
import Charter from './project/Charter.jsx'
import Sprints from './project/Sprints.jsx'
import Workspace from './project/Workspace.jsx'
import LedgerView from './project/LedgerView.jsx'
import Proof from './project/Proof.jsx'
import AgentTeam from './project/AgentTeam.jsx'

const TABS = [['overview', 'Overview'], ['team', 'Scope and team'], ['charter', 'Charter'], ['sprints', 'Sprints and escrow'], ['workspace', 'Workspace'], ['agents', 'AI team'], ['ledger', 'Ledger'], ['proof', 'Proof ✦']]

function seeChips(p) {
  const me = p.me
  const role = me.is_sponsor ? 'Sponsor' : me.role === 'admin' ? 'Admin' : me.member_status === 'selected' ? (me.alias || 'Member') : 'Outsider'
  const yes = v => v === true, part = v => typeof v === 'string'
  const items = [
    ['Public summary and charter', true],
    ['Confidential brief', p.brief ? true : me.role === 'admin' ? 'hash only' : false],
    ['Team real names', p.revealed || me.role === 'admin' ? true : me.member_status === 'selected' ? 'own only' : false],
    ['Workspace and ledger detail', me.can_private ? true : 'public entries'],
    ['Full deliverable', me.is_sponsor ? (p.milestones.some(m => m.status === 'accepted') ? 'accepted sprints' : 'watermarked preview') : me.can_act ? true : false],
  ]
  return (
    <div className="see">
      <span className="eyebrow" style={{ marginRight: 4 }}>{role} can see</span>
      {items.map(([t, v]) => (
        <Pill key={t} tone={yes(v) ? 'ok' : part(v) ? 'warn' : 'bad'} icon={yes(v) ? Check : part(v) ? CircleDashed : X}>
          {t}{part(v) ? ` (${v})` : ''}
        </Pill>
      ))}
    </div>
  )
}

export default function Project({ id, tab }) {
  const { tick, toast } = useApp()
  const [p, setP] = useState(null)
  useEffect(() => { api(`/projects/${id}`).then(setP).catch(e => toast(e.message, true)) }, [id, tick, toast])
  if (!p) return <p className="muted">Loading…</p>
  const me = p.me
  const todo = {
    team: me.is_sponsor && (!p.milestones.length || !p.team.some(t => t.status === 'selected')),
    charter: me.member_status === 'selected' && !me.accepted_current,
    sprints: (me.is_sponsor && p.milestones.some(m => m.status === 'submitted' || (m.status === 'planned' && p.all_accepted))) ||
      (me.kind === 'expert' && p.milestones.some(m => m.status === 'submitted' && !Object.keys(m.weights || {}).length)),
  }
  const props = { p, me }
  return (
    <>
      <div className="stack" style={{ gap: 8 }}>
        <a href="#/projects" className="row small muted" style={{ textDecoration: 'none', gap: 4 }}><ArrowLeft size={14} />All projects</a>
        <div className="page-head">
          <div style={{ minWidth: 0 }}>
            <div className="row" style={{ marginBottom: 6 }}>
              <Pill tone={MODEL[p.model][1]}>{MODEL[p.model][0]}</Pill>
              <Pill>{isPaid(p.model) ? inr(p.budget) : '₹0 · ' + (p.model === 'institutional' ? 'institutional credit' : 'certificates and co-authorship')}</Pill>
              <Pill>Charter v{p.charter.version}</Pill>
              {p.charter.terms.sensitivity && <Pill tone={['confidential', 'restricted'].includes(p.charter.terms.sensitivity) ? 'warn' : ''}>Data: {p.charter.terms.sensitivity}</Pill>}
              <Pill tone={p.ledger_ok ? 'ok' : 'bad'}>{p.ledger_ok ? 'Ledger intact' : 'Ledger broken: payouts frozen'}</Pill>
            </div>
            <h1 style={{ maxWidth: '30ch' }}>{p.title}</h1>
            <div className="small muted" style={{ marginTop: 4 }}>{p.sponsor} · {p.sponsor_org}</div>
          </div>
        </div>
        {seeChips(p)}
      </div>
      <div className="tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={'tab' + (tab === k ? ' on' : '')} onClick={() => go(`projects/${id}/${k}`)}>
            {label}{todo[k] && <span className="dot" title="Needs your action" />}
          </button>
        ))}
      </div>
      {tab === 'overview' && <Overview {...props} />}
      {tab === 'team' && <Team {...props} />}
      {tab === 'charter' && <Charter {...props} />}
      {tab === 'sprints' && <Sprints {...props} />}
      {tab === 'workspace' && <Workspace {...props} />}
      {tab === 'proof' && <Proof {...props} />}
      {tab === 'agents' && <AgentTeam {...props} />}
      {tab === 'ledger' && <LedgerView projectId={p.id} canTamper={me.role === 'admin'} canAccess={me.role === 'admin' || me.is_sponsor} />}
    </>
  )
}
