import React, { useState } from 'react'
import { FileSignature, AlertTriangle, Check, LogOut, Zap, TrendingUp } from 'lucide-react'
import { api, inr, isPaid, MODEL_NAME } from '../../api.js'
import { Btn, Pill, useAction, Alert } from '../../ui.jsx'

const LABELS = [['rewards', 'Rewards'], ['institution', 'Institutional credit'], ['schedule', 'Schedule'], ['targets', 'Acceptance targets'],
  ['negative_results', 'Negative results'], ['people', 'People'], ['split', 'Credit and reward split'], ['ip', 'IP and publication'],
  ['authorship', 'Authorship'], ['confidentiality', 'Confidentiality'], ['sensitivity', 'Data sensitivity'], ['ai_policy', 'Permitted AI tools'],
  ['acceptance_window_hours', 'Acceptance window'], ['exit', 'Exit'], ['disputes', 'Disputes and mediation'], ['clawback', 'Clawback'],
  ['commercialisation', 'Future commercialisation']]
const SENS = { public: 'Public', internal: 'Internal', confidential: 'Confidential', restricted: 'Restricted' }

function show(k, v) {
  if (k === 'targets') return v.join(' · ')
  if (k === 'split') return `Platform ${v.platform}% · AI compute reserve ${v.ai_reserve}% · expert ${v.expert}% of the rest · students: ${v.equal}% equal, ${100 - v.equal}% by blind review weight`
  if (k === 'acceptance_window_hours') return `${v} hours, then the sprint is auto-accepted`
  if (k === 'people') return `Roles: ${v.roles}. Eligibility: ${v.eligibility}. Time: ${v.time_commitment}.`
  if (k === 'sensitivity') return SENS[v] || v
  if (k === 'institution' && !v) return null
  return v
}

export default function Charter({ p, me }) {
  const [run, busy] = useAction()
  const [ack, setAck] = useState(false)
  const c = p.charter
  const t = c.terms
  const team = p.team.filter(x => x.status === 'selected')
  const changes = p.charter_versions.length > 1 ? p.charter_versions : []
  const lastChange = changes.length ? changes[changes.length - 1] : null
  const prev = changes.length ? changes[changes.length - 2] : null
  const stale = me.member_status === 'selected' && !me.accepted_current && team.find(x => x.user_id === me.id)?.accepted_version
  const funded = isPaid(t.engagement)

  return (
    <div className="stack" style={{ gap: 16 }}>
      {lastChange && prev && !p.all_accepted && (
        <Alert tone="bad" icon={AlertTriangle} title={`Charter changed: v${prev.version} → v${lastChange.version}`}>
          {prev.terms.engagement !== lastChange.terms.engagement && <div>Engagement: {prev.terms.engagement} → <b style={{ display: 'inline' }}>{lastChange.terms.engagement}</b></div>}
          {prev.terms.budget !== lastChange.terms.budget && <div>Payment: <s>{inr(prev.terms.budget)}</s> → <b style={{ display: 'inline' }}>{inr(lastChange.terms.budget)}</b></div>}
          <div className="small">Nothing changes silently. Every member must re-accept v{lastChange.version}, or exit with full credit for accepted work. Work and escrow stay locked until then.</div>
        </Alert>
      )}
      <div className="grid g2">
        <div className="card stack">
          <h3><FileSignature size={16} />Project charter v{c.version} <small>published before applications</small></h3>
          <div className="row">
            <Pill tone={funded ? 'gold' : 'violet'}>{MODEL_NAME[t.engagement]}{funded ? '' : ' · unpaid'}</Pill>
            <b className="serif" style={{ fontSize: 22 }}>{funded ? inr(t.budget) : '₹0'}</b>
          </div>
          <dl className="stack" style={{ margin: 0, gap: 8 }}>
            {LABELS.map(([k, label]) => t[k] != null && show(k, t[k]) != null && (
              <div key={k}><dt className="eyebrow" style={{ fontSize: 10.5 }}>{label}</dt><dd style={{ margin: 0 }}>{show(k, t[k])}</dd></div>
            ))}
          </dl>
        </div>
        <div className="stack" style={{ gap: 16 }}>
          <div className="card stack">
            <h3>Acceptance <small>recorded per member, per version, in the ledger</small></h3>
            {team.length ? (
              <div className="tbl"><table><tbody>{team.map(x => (
                <tr key={x.user_id}><td><b>{x.name}</b><div className="small muted" style={{ textTransform: 'capitalize' }}>{x.kind}</div></td>
                  <td>{x.accepted_version === c.version ? <Pill tone="ok" icon={Check}>Accepted v{c.version}</Pill>
                    : x.accepted_version ? <Pill tone="warn">Accepted v{x.accepted_version} only</Pill> : <Pill>Not yet</Pill>}</td></tr>))}</tbody></table></div>
            ) : <p className="muted" style={{ margin: 0 }}>The team is chosen on the Scope and team tab.</p>}
            {me.member_status === 'selected' && !me.accepted_current && (
              <div className="stack" style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
                <label className="check"><input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} />
                  <span>I accept charter v{c.version} and understand the engagement model: <b>{funded ? `${MODEL_NAME[t.engagement]}, ${inr(t.budget)}` : `no payment (${MODEL_NAME[t.engagement].toLowerCase()})`}</b>.</span></label>
                <div className="row">
                  <Btn kind="primary" icon={Check} busy={busy} disabled={!ack} onClick={() => run(() => api(`/projects/${p.id}/charter/accept`, { method: 'POST', body: { engagement_ack: ack } }), `You accepted charter v${c.version}`)}>Accept v{c.version}</Btn>
                  {stale && <Btn kind="danger" icon={LogOut} busy={busy} onClick={() => run(() => api(`/projects/${p.id}/charter/exit`, { method: 'POST' }), 'You left the project. Credit for accepted work is kept.')}>Decline and exit with credit</Btn>}
                </div>
              </div>
            )}
            {p.demo_mode && (me.is_sponsor || me.role === 'admin') && team.length > 0 && !p.all_accepted && (
              <div className="row" style={{ borderTop: '1px dashed var(--line)', paddingTop: 10 }}>
                <Btn kind="small" icon={Zap} busy={busy} onClick={() => run(() => api(`/demo/accept-all/${p.id}`, { method: 'POST' }), r => `${r.accepted} members accepted (each recorded as that member)`)}>Demo: accept as every remaining member</Btn>
              </div>
            )}
          </div>
          {me.is_sponsor && team.length > 0 && p.status !== 'completed' && (
            <div className="card stack">
              <h3>Change terms <small>creates a new version; everyone must re-accept</small></h3>
              <div className="row">
                {funded
                  ? <Btn kind="danger" busy={busy} as="sponsor" onClick={() => run(() => api(`/projects/${p.id}/charter`, { method: 'POST', body: { engagement: 'knowledge' } }), r => 'Charter changed. Members must re-accept.' + (r.escrow?.length ? ' ' + r.escrow.join('; ') + '.' : ''))}>Try: cut payment to ₹0</Btn>
                  : <Btn kind="gold" busy={busy} as="sponsor" onClick={() => run(() => api(`/projects/${p.id}/charter`, { method: 'POST', body: { engagement: 'funded', budget: p.charter_versions.find(v => v.terms.budget)?.terms.budget || 100000 } }), 'Funded terms restored as a new version')}>Restore funded terms</Btn>}
              </div>
              <TermsEditor p={p} t={t} funded={funded} run={run} busy={busy} />
            </div>
          )}
          {(me.is_sponsor || me.role === 'admin') && !funded && p.milestones.some(m => m.status === 'accepted') && <Commercialise p={p} />}
          {changes.length > 0 && (
            <div className="card stack"><h3>Version history</h3>
              {p.charter_versions.slice().reverse().map(v => (
                <div key={v.version} className="row between small"><span><b>v{v.version}</b> · {isPaid(v.terms.engagement) ? `${MODEL_NAME[v.terms.engagement]}, ${inr(v.terms.budget)}` : `₹0 ${MODEL_NAME[v.terms.engagement]?.toLowerCase()}`}</span><span className="muted">{v.created_at}</span></div>
              ))}</div>
          )}
        </div>
      </div>
    </div>
  )
}

// Unpaid work later commercialised: the charter clause pays contributors, split by verified research credit.
function Commercialise({ p }) {
  const [run, busy] = useAction()
  const [rev, setRev] = useState(400000)
  const [r, setR] = useState(null)
  return (
    <div className="card stack">
      <h3><TrendingUp size={16} />Commercialisation clause <small>for unpaid work used commercially later</small></h3>
      <span className="small">{p.charter.terms.commercialisation}</span>
      <div className="row">
        <div className="field" style={{ maxWidth: 200 }}><label htmlFor="rev">First-year revenue (₹)</label>
          <input id="rev" className="input" type="number" min="1" value={rev} onChange={e => setRev(e.target.value)} /></div>
        <Btn kind="gold" busy={busy} style={{ alignSelf: 'flex-end' }} onClick={() => run(() => api(`/projects/${p.id}/commercialise`, { method: 'POST', body: { revenue: Number(rev) } }),
          d => `${inr(d.pool)} shared with ${d.shares.length} contributors and recorded in the ledger`, setR)}>Declare commercial use</Btn>
      </div>
      {r && r.shares.map(x => <div key={x.user_id} className="row between small"><span><b>{x.name}</b> · {x.explanation}</span><b>{inr(x.amount)}</b></div>)}
    </div>
  )
}

// Limits that protect students: embargo at most 12 months; students always get at least half of each sprint.
function TermsEditor({ p, t, funded, run, busy }) {
  const sp = t.split || {}
  const [emb, setEmb] = useState(t.embargo_months ?? 3)
  const [ex, setEx] = useState(sp.expert ?? 30)
  const [eq, setEq] = useState(sp.equal ?? 40)
  const pool = Math.round((100 - (sp.platform ?? 10) - (sp.ai_reserve ?? 5)) * (100 - Number(ex || 0))) / 100
  const canSplit = funded && t.engagement !== 'stipend'
  const body = {}
  if (Number(emb) !== (t.embargo_months ?? 3)) body.embargo_months = Number(emb)
  if (canSplit && Number(ex) !== sp.expert) body.expert_share = Number(ex)
  if (canSplit && Number(eq) !== sp.equal) body.equal_share = Number(eq)
  return (
    <div className="stack" style={{ gap: 8, borderTop: '1px solid var(--line)', paddingTop: 10 }}>
      <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
        <div className="field"><label htmlFor="tm-emb">Publication embargo (months, max 12)</label>
          <input id="tm-emb" className="input" type="number" min="0" max="12" style={{ width: 110 }} value={emb} onChange={e => setEmb(e.target.value)} /></div>
        {canSplit && <div className="field"><label htmlFor="tm-ex">Expert share (%)</label>
          <input id="tm-ex" className="input" type="number" min="0" max="60" style={{ width: 110 }} value={ex} onChange={e => setEx(e.target.value)} /></div>}
        {canSplit && <div className="field"><label htmlFor="tm-eq">Students' equal part (%, min 20)</label>
          <input id="tm-eq" className="input" type="number" min="20" max="100" style={{ width: 110 }} value={eq} onChange={e => setEq(e.target.value)} /></div>}
      </div>
      {canSplit && <span className="small" style={{ color: pool < 50 ? 'var(--bad)' : 'var(--muted)' }}>
        Students would receive {pool}% of each sprint (minimum 50%).</span>}
      <div><Btn kind="small" busy={busy} as="sponsor" disabled={!Object.keys(body).length || Number(emb) > 12 || Number(emb) < 0 || (canSplit && (pool < 50 || Number(eq) < 20))}
        onClick={() => run(() => api(`/projects/${p.id}/charter`, { method: 'POST', body }), r => `Charter v${r.version}: ${r.changes.join('; ')}. Members must re-accept.`)}>
        Propose these terms</Btn></div>
    </div>
  )
}
