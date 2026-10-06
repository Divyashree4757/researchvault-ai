import React, { useEffect, useState } from 'react'
import { Sparkles, Users, Check, Bot, FileText } from 'lucide-react'
import { api, inr, isPaid } from '../../api.js'
import { useApp, Btn, Pill, useAction, Alert, Why } from '../../ui.jsx'
import { openResume, ResumeInsights } from '../Profile.jsx'

const ST = { recommended: ['Recommended', 'ok'], not_recommended: ['Not recommended', ''], blocked: ['Blocked: conflict', 'bad'],
  selected: ['Selected', 'navy'], not_selected: ['Not selected', ''], applied: ['Applied', ''], exited: ['Exited', 'warn'] }

export default function Team({ p, me }) {
  const { toast } = useApp()
  const [run, busy] = useAction()
  const [pick, setPick] = useState([])
  const [cv, setCv] = useState(null)
  const sponsor = me.is_sponsor
  const scope = p.scope
  const matched = p.team.some(t => t.match_score != null)
  const confirmed = p.team.some(t => t.status === 'selected')
  useEffect(() => {
    setPick(p.team.filter(t => t.status === 'recommended' || t.status === 'selected').map(t => t.user_id))
  }, [p])
  const toggle = id => setPick(x => x.includes(id) ? x.filter(y => y !== id) : [...x, id])
  const started = p.milestones.some(m => m.status !== 'planned')

  return (
    <div className="stack" style={{ gap: 16 }}>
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
            onClick={() => run(() => api(`/projects/${p.id}/team`, { method: 'POST', body: { user_ids: pick } }), 'Team confirmed. Others were told they were not selected.')}>
            Confirm team ({pick.length})</Btn><span className="small muted">Names and colleges stay hidden until the Fair Swap.</span></div>
        )}
      </div>
    </div>
  )
}
