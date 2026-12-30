import React, { useEffect, useState } from 'react'
import { Sparkles, Users, Check, Bot, FileText, UserCheck, X, HelpCircle, ShieldCheck, ShieldAlert, Send } from 'lucide-react'
import { api, inr, isPaid } from '../../api.js'
import { useApp, Btn, Pill, useAction, Alert, Why } from '../../ui.jsx'
import { openResume, ResumeInsights } from '../Profile.jsx'
import { LinkBox } from '../Access.jsx'

const ST = { recommended: ['Recommended', 'ok'], not_recommended: ['Not recommended', ''], blocked: ['Blocked: conflict', 'bad'],
  selected: ['Selected', 'navy'], not_selected: ['Not selected', ''], applied: ['Applied', ''], exited: ['Exited', 'warn'], proposed: ['Awaiting expert review', 'warn'] }

export default function Team({ p, me }) {
  const { toast } = useApp()
  const [run, busy] = useAction()
  const [pick, setPick] = useState([])
  const [cv, setCv] = useState(null)
  const sponsor = me.is_sponsor
  const scope = p.scope
  const matched = p.team.some(t => t.match_score != null)
  const confirmed = p.team.some(t => t.status === 'selected' || t.status === 'proposed')
  useEffect(() => {
    setPick(p.team.filter(t => t.status === 'recommended' || t.status === 'selected').map(t => t.user_id))
  }, [p])
  const toggle = id => setPick(x => x.includes(id) ? x.filter(y => y !== id) : [...x, id])
  const started = p.milestones.some(m => m.status !== 'planned')

  return (
    <div className="stack" style={{ gap: 16 }}>
      {sponsor && <InviteToProject p={p} />}
      <div className="card stack">
        <h3><Bot size={16} />1. Scoping agent <small>owner: sponsor · proposes, never decides</small></h3>
        {sponsor && !started && <div className="row">
          <Btn kind="primary" icon={Sparkles} busy={busy} onClick={() => run(() => api(`/projects/${p.id}/scope`, { method: 'POST' }), 'Scoping agent proposal ready for your approval')}>
            {scope ? 'Run scoping agent again' : 'Run scoping agent'}</Btn>
          {scope && <Pill tone="violet">Source: {scope.source === 'gemini' ? 'Gemini' : 'built-in model'}</Pill>}
        </div>}
        {scope?.status === 'pending' && (
          <>
            <div className="row">{(scope.output.skills || []).map(s => <Pill key={s} tone="violet">{s}</Pill>)}</div>
            <div className="tbl"><table><thead><tr><th>Proposed sprint</th><th>Deliverable</th><th>Measurable targets</th><th className="num">Share</th></tr></thead>
              <tbody>{scope.output.milestones.map(m => <tr key={m.title}><td><b>{m.title}</b></td><td>{m.deliverable}</td><td>{(m.targets || []).join(' · ')}</td><td className="num">{m.share}%</td></tr>)}</tbody></table></div>
            {sponsor ? <div className="row"><Btn kind="gold" icon={Check} busy={busy} as="sponsor"
              onClick={() => run(() => api(`/projects/${p.id}/scope/${scope.id}/approve`, { method: 'POST' }), 'Scope approved; sprints created')}>Approve scope</Btn>
              <span className="small muted">Nothing changes until a human approves.</span></div>
              : <Alert tone="warn" title="Waiting for the sponsor to approve this proposal." />}
          </>
        )}
        {p.milestones.length > 0 && (
          <div className="tbl"><table><thead><tr><th>Approved sprint</th><th>Targets</th><th>Skills</th><th className="num">Escrow amount</th></tr></thead>
            <tbody>{p.milestones.map(m => <tr key={m.id}><td><b>{m.title}</b><div className="small muted">{m.deliverable}</div></td>
              <td>{m.targets.join(' · ')}</td><td>{m.skills.join(', ')}</td><td className="num">{isPaid(p.model) ? inr(m.amount) : '₹0'}</td></tr>)}</tbody></table></div>
        )}
        {!scope && !p.milestones.length && !sponsor && <p className="muted" style={{ margin: 0 }}>The sponsor has not scoped this project yet.</p>}
      </div>

      <div className="card stack">
        <h3><Users size={16} />2. Matching agent <small>ranks by skill with a reason · sees aliases, never names</small></h3>
        {(sponsor || me.role === 'admin') && !confirmed && (
          <div className="row"><Btn kind="primary" icon={Sparkles} busy={busy} disabled={!p.milestones.length}
            onClick={() => run(() => api(`/projects/${p.id}/match`, { method: 'POST' }), 'Matching done. Conflicts of interest are blocked.')}>Run matching agent</Btn>
            {!p.milestones.length && <span className="small muted">Approve a scope first.</span>}</div>
        )}
        {p.team.length > 0 ? (
          <div className="tbl"><table>
            <thead><tr>{sponsor && !confirmed && matched && <th />}<th>Candidate</th><th>Role</th><th>Skills</th><th className="num">Match</th><th>Reason</th><th>Status</th><th>Resume</th></tr></thead>
            <tbody>{p.team.slice().sort((a, b) => (b.match_score || 0) - (a.match_score || 0)).map(t => (
              <tr key={t.user_id} className={t.status === 'blocked' ? 'blocked' : ''}>
                {sponsor && !confirmed && matched && <td><input type="checkbox" aria-label={'Select ' + t.name} disabled={t.status === 'blocked'} checked={pick.includes(t.user_id)} onChange={() => toggle(t.user_id)} /></td>}
                <td><b>{t.name}</b></td><td style={{ textTransform: 'capitalize' }}>{t.kind}</td>
                <td className="small">{t.skills.join(', ')}</td>
                <td className="num">{t.match_score != null ? t.match_score + '%' : '–'}
                  {t.why && <Why title={`Why ${t.match_score}%`} lines={[
                    ...t.why.hits.map(h => ['ok', `Has ${h}`]),
                    ...t.why.missing.slice(0, 3).map(h => ['bad', `Missing ${h}`]),
                    ['', `Skill coverage: ${t.why.coverage_points} of 70 points (${Math.min(t.why.hits.length, 3)} of 3 needed skills)`],
                    ['', `Experience level ${t.why.level}/10: ${t.why.experience_points} points`],
                    t.why.conflict ? ['bad', `Conflict of interest: ${t.why.conflict}`] : ['ok', 'No conflict of interest declared'],
                    ['', 'Name, college and photo were not used']]} />}</td>
                <td className="small">{t.reason || '–'}</td>
                <td><Pill tone={ST[t.status]?.[1]}>{ST[t.status]?.[0] || t.status}</Pill></td>
                <td>{t.has_resume ? <div className="row" style={{ gap: 4 }}><Btn kind="small" icon={FileText} onClick={() => openResume(t.user_id, toast)}>File</Btn>
                  <Btn kind="small" onClick={() => api(`/users/${t.user_id}/resume-profile`).then(r => setCv({ name: t.name, profile: r.profile })).catch(e => toast(e.message, true))}>Details</Btn></div>
                  : <span className="small muted">{p.revealed ? '–' : 'Hidden until Fair Swap'}</span>}</td>
              </tr>))}</tbody></table></div>
        ) : <p className="muted" style={{ margin: 0 }}>No applicants yet.</p>}
        {cv && (
          <div className="card" style={{ background: 'var(--sunk)' }}>
            <div className="row between" style={{ marginBottom: 8 }}><b>Resume details: {cv.name}</b><Btn kind="small" onClick={() => setCv(null)}>Close</Btn></div>
            {cv.profile ? <ResumeInsights profile={cv.profile} /> : <span className="muted">No details could be read from this resume.</span>}
          </div>)}
        {sponsor && !confirmed && matched && (
          <div className="row"><Btn kind="gold" icon={Check} busy={busy} as="sponsor" disabled={!pick.length}
            onClick={() => run(() => api(`/projects/${p.id}/team`, { method: 'POST', body: { user_ids: pick } }), r => r.awaiting_expert ? `Team proposed. The expert lead now reviews ${r.awaiting_expert} student(s).` : 'Team confirmed.')}>
            Propose team ({pick.length})</Btn><span className="small muted">The expert lead then approves each student, blind. Names and colleges stay hidden until the Fair Swap.</span></div>
        )}
      </div>
      {p.team.some(t => t.expert_review) && <ExpertReview p={p} me={me} run={run} busy={busy} />}
    </div>
  )
}

const REASONS = [['skill_mismatch', 'Skill mismatch'], ['conflict', 'Conflict of interest'], ['capacity', 'Capacity issue'], ['eligibility', 'Eligibility issue'], ['other', 'Other']]
const REVIEW = { pending: ['Waiting for the expert', 'warn'], approved: ['Approved by expert', 'ok'], rejected: ['Rejected by expert', 'bad'], needs_review: ['Sent back to sponsor', 'warn'] }

// Second approval layer: the expert lead reviews each proposed student blind (alias, skills, match, reason, conflict check).
function ExpertReview({ p, me, run, busy }) {
  const isExpert = me.kind === 'expert' && me.member_status === 'selected'
  const [form, setForm] = useState({})
  const rows = p.team.filter(t => t.kind === 'student' && t.expert_review)
  const set = (id, v) => setForm({ ...form, [id]: { ...(form[id] || {}), ...v } })
  return (
    <div className="card stack">
      <h3><UserCheck size={16} />3. Expert review of the proposed team <small>AI ranks · sponsor proposes · expert approves · ledger records</small></h3>
      {isExpert && rows.some(t => t.expert_review === 'pending') && <Alert tone="info" title="You see aliases, skills and match only">Names, colleges and resumes stay hidden so your decision is about fit, not identity.</Alert>}
      {rows.map(t => {
        const f = form[t.user_id] || {}
        const [label, tone] = REVIEW[t.expert_review] || [t.expert_review, '']
        return (
          <div key={t.user_id} className="xr">
            <div className="row between">
              <div><b>{t.name}</b> <span className="small muted">· {t.match_score}% match</span></div>
              <Pill tone={tone}>{label}</Pill>
            </div>
            <div className="grid g3" style={{ gap: 10 }}>
              <div><div className="eyebrow">Skills</div><span className="small">{t.skills.join(', ') || '–'}</span></div>
              <div><div className="eyebrow">AI reason</div><span className="small">{t.reason || '–'}</span></div>
              <div><div className="eyebrow">Conflict of interest</div>{t.why?.conflict ? <Pill tone="bad" icon={ShieldAlert}>{t.why.conflict}</Pill> : <Pill tone="ok" icon={ShieldCheck}>Clear</Pill>}</div>
            </div>
            {t.expert_reason && <div className="small"><span className="muted">Expert's reason: </span>{t.expert_reason}{t.expert_note ? ` · ${t.expert_note}` : ''}</div>}
            {isExpert && t.expert_review === 'pending' && (
              <div className="stack" style={{ gap: 8 }}>
                <div className="row">
                  <Btn kind="gold" icon={Check} busy={busy} as="expert" onClick={() => run(() => api(`/projects/${p.id}/members/${t.user_id}/expert-review`, { method: 'POST', body: { decision: 'approve', note: f.note || '' } }),
                    r => `${t.name} approved${r.team_final ? '. The team is final; members can accept the charter.' : ''}`)}>Approve</Btn>
                  <Btn icon={HelpCircle} busy={busy} onClick={() => set(t.user_id, { mode: f.mode === 'query' ? '' : 'query' })}>Request review</Btn>
                  <Btn kind="danger" icon={X} busy={busy} onClick={() => set(t.user_id, { mode: f.mode === 'reject' ? '' : 'reject' })}>Reject</Btn>
                </div>
                {f.mode === 'reject' && (
                  <div className="row" style={{ alignItems: 'flex-end' }}>
                    <div className="field" style={{ width: 210 }}><label htmlFor={'rr-' + t.user_id}>Reason</label>
                      <select id={'rr-' + t.user_id} className="input" value={f.reason || ''} onChange={e => set(t.user_id, { reason: e.target.value })}>
                        <option value="">Choose…</option>{REASONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
                    <div className="field" style={{ flex: 1, minWidth: 200 }}><label htmlFor={'rn-' + t.user_id}>Note{f.reason === 'other' ? ' (required)' : ''}</label>
                      <input id={'rn-' + t.user_id} className="input" value={f.note || ''} onChange={e => set(t.user_id, { note: e.target.value })} /></div>
                    <Btn kind="primary" busy={busy} disabled={!f.reason || (f.reason === 'other' && !(f.note || '').trim())}
                      onClick={() => run(() => api(`/projects/${p.id}/members/${t.user_id}/expert-review`, { method: 'POST', body: { decision: 'reject', reason: f.reason, note: f.note || '' } }), `${t.name} rejected with a reason; recorded in the ledger`)}>Confirm rejection</Btn>
                  </div>)}
                {f.mode === 'query' && (
                  <div className="row" style={{ alignItems: 'flex-end' }}>
                    <div className="field" style={{ flex: 1 }}><label htmlFor={'rq-' + t.user_id}>What should the sponsor look at again?</label>
                      <input id={'rq-' + t.user_id} className="input" value={f.note || ''} onChange={e => set(t.user_id, { note: e.target.value })} /></div>
                    <Btn kind="primary" busy={busy} disabled={!(f.note || '').trim()} onClick={() => run(() => api(`/projects/${p.id}/members/${t.user_id}/expert-review`, { method: 'POST', body: { decision: 'request_review', note: f.note } }), 'Sent back to the sponsor')}>Send to sponsor</Btn>
                  </div>)}
              </div>)}
            {me.is_sponsor && t.expert_review === 'needs_review' && t.status === 'proposed' && (
              <div className="row">
                <Btn busy={busy} as="sponsor" onClick={() => run(() => api(`/projects/${p.id}/members/${t.user_id}/sponsor-recheck`, { method: 'POST', body: { keep: true } }), 'Asked the expert to review again')}>Keep proposing: ask the expert again</Btn>
                <Btn kind="danger" busy={busy} onClick={() => run(() => api(`/projects/${p.id}/members/${t.user_id}/sponsor-recheck`, { method: 'POST', body: { keep: false } }), 'Candidate dropped')}>Drop candidate</Btn>
              </div>)}
          </div>)
      })}
    </div>
  )
}

// Sponsor invites a student or expert straight to this project; they arrive as applicants.
function InviteToProject({ p }) {
  const [run, busy] = useAction()
  const [f, setF] = useState({ role: 'student', email: '' })
  const [link, setLink] = useState(null)
  return (
    <div className="card stack">
      <h3><Send size={16} />Invite someone to this project <small>they join as an applicant; the expert still approves</small></h3>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <select className="input" aria-label="Role" value={f.role} onChange={e => setF({ ...f, role: e.target.value })} style={{ width: 'auto' }}>
          <option value="student">Student</option><option value="expert">Expert</option></select>
        <input className="input" aria-label="Email (optional)" placeholder="Email (optional)" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} style={{ flex: 1, minWidth: 180 }} />
        <Btn kind="primary" icon={Send} busy={busy} onClick={() => run(() => api('/invites', { method: 'POST', body: { ...f, project_id: p.id } }), 'Invite link ready: copy it and send it', setLink)}>Create invite link</Btn>
      </div>
      {link && <LinkBox link={link.link} note={`Works once, until ${link.expires_at}.`} />}
    </div>
  )
}
