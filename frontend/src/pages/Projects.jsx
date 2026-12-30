import React, { useEffect, useState } from 'react'
import { Plus, Lock, Users, Clock } from 'lucide-react'
import { api, inr, isPaid } from '../api.js'
import { useApp, Pill, Btn, useAction, Alert } from '../ui.jsx'
import { go } from '../App.jsx'

export const MODEL = { funded: ['Funded', 'gold'], stipend: ['Stipend · fixed amount', 'gold'], knowledge: ['Knowledge-sharing · unpaid', 'violet'], institutional: ['Institutional credit · unpaid', 'violet'] }
const STATUS = { open: ['Open for applications', ''], team: ['Team forming', 'warn'], active: ['In progress', 'ok'], completed: ['Completed', 'navy'] }
const MY = { sponsor: ['Your project', 'gold'], applied: ['Applied', ''], recommended: ['Recommended', 'ok'], selected: ['On the team', 'ok'],
  not_selected: ['Not selected', ''], not_recommended: ['Not recommended', ''], blocked: ['Blocked: conflict', 'bad'], exited: ['Exited', ''] }

export default function Projects() {
  const { user, tick, toast } = useApp()
  const [list, setList] = useState(null)
  useEffect(() => { api('/projects').then(setList).catch(e => toast(e.message, true)) }, [tick, toast])
  return (
    <>
      <div className="page-head">
        <div><div className="eyebrow">Research problems</div><h1>Projects</h1>
          <p className="sub" style={{ margin: '4px 0 0' }}>Everyone sees the public summary and the charter. The confidential brief opens only for selected members who accept the charter.</p></div>
        {user.role === 'sponsor' && <Btn kind="primary" icon={Plus} onClick={() => go('new')} disabled={!user.verified}>Post a problem</Btn>}
      </div>
      <div className="grid g2">
        {(list || []).map(p => (
          <div key={p.id} className="card pcard" role="link" tabIndex={0}
            onClick={() => go(`projects/${p.id}/overview`)} onKeyDown={e => e.key === 'Enter' && go(`projects/${p.id}/overview`)}>
            <div className="row">
              <Pill tone={MODEL[p.model][1]}>{MODEL[p.model][0]}</Pill>
              <Pill tone={STATUS[p.status]?.[1]}>{STATUS[p.status]?.[0] || p.status}</Pill>
              {p.my_status && MY[p.my_status] && <Pill tone={MY[p.my_status][1]}>{MY[p.my_status][0]}</Pill>}
            </div>
            <h2>{p.title}</h2>
            <p className="muted" style={{ margin: 0 }}>{p.summary}</p>
            <div className="row small muted" style={{ gap: 16 }}>
              <span>{p.sponsor} · {p.sponsor_org}</span>
              <span className="row" style={{ gap: 4 }}><Users size={13} />{p.team_size || 'No'} team members</span>
              {p.duration && <span className="row" style={{ gap: 4 }}><Clock size={13} />{p.duration}</span>}
            </div>
            <div className="row between">
              <b className="serif" style={{ fontSize: 20 }}>{isPaid(p.model) ? inr(p.budget) : '₹0 · credit only'}</b>
              <span className="row small muted" style={{ gap: 4 }}><Lock size={13} />Brief sealed · charter v{p.charter_version}</span>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

export function NewProject() {
  const { user } = useApp()
  const [run, busy] = useAction()
  const [f, setF] = useState({
    title: '', summary: '', brief: '', model: 'funded', budget: 150000, duration: '6 weeks', sensitivity: 'confidential',
    institution: '', time_commitment: 'About 8–10 hours a week',
    targets: 'Accuracy ≥ 85%\nInference ≤ 2 s\nDevice cost ≤ ₹5,000\nReport included', skills: 'computer vision, deep learning, edge ai',
  })
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const submit = e => {
    e.preventDefault()
    run(() => api('/projects', { method: 'POST', body: {
      ...f, budget: Number(f.budget) || 0, targets: f.targets.split('\n').map(s => s.trim()).filter(Boolean),
      skills: f.skills.split(',').map(s => s.trim()).filter(Boolean) } }),
    'Project posted. Charter v1 is public; the brief is sealed.', r => go(`projects/${r.id}/overview`))
  }
  if (user.role !== 'sponsor') return <Alert tone="warn" title="Only sponsors can post problems." />
  return (
    <form className="stack" onSubmit={submit} style={{ gap: 18 }}>
      <div className="page-head"><div><div className="eyebrow">New project</div><h1>Post a research problem</h1></div></div>
      <div className="grid g2">
        <div className="card stack">
          <h3>Public <small>everyone can see this</small></h3>
          <div className="field"><label htmlFor="np-title">Title</label><input id="np-title" className="input" value={f.title} onChange={set('title')} required /></div>
          <div className="field"><label htmlFor="np-sum">Public summary</label><textarea id="np-sum" className="input" value={f.summary} onChange={set('summary')} required /></div>
          <div className="grid g2" style={{ gap: 10 }}>
            <div className="field"><label htmlFor="np-model">Engagement model</label>
              <select id="np-model" className="input" value={f.model} onChange={set('model')}>
                <option value="funded">Funded (milestone payments, escrow)</option>
                <option value="stipend">Stipend / honorarium (fixed amount)</option>
                <option value="knowledge">Knowledge-sharing (unpaid)</option>
                <option value="institutional">Institutional credit (unpaid)</option></select></div>
            <div className="field"><label htmlFor="np-budget">{f.model === 'stipend' ? 'Fixed stipend (₹), shared equally' : 'Budget (₹)'}</label>
              <input id="np-budget" className="input" type="number" min="0" value={isPaid(f.model) ? f.budget : 0} disabled={!isPaid(f.model)} onChange={set('budget')} /></div>
          </div>
          {f.model === 'institutional' && <div className="field"><label htmlFor="np-inst">Institution and credit granted</label>
            <input id="np-inst" className="input" placeholder="Example Institute of Technology: 4 course credits" value={f.institution} onChange={set('institution')} required /></div>}
          {!isPaid(f.model) && <Alert tone="warn" title="Unpaid project">The project card and charter will say ₹0 plainly. Members acknowledge it separately when they join.</Alert>}
          <div className="grid g2" style={{ gap: 10 }}>
            <div className="field"><label htmlFor="np-sens">Data sensitivity</label>
              <select id="np-sens" className="input" value={f.sensitivity} onChange={set('sensitivity')}>
                <option value="public">Public: any approved AI model</option>
                <option value="internal">Internal: approved hosted models (Gemini)</option>
                <option value="confidential">Confidential: self-hosted model only</option>
                <option value="restricted">Restricted: self-hosted, no files to the agent</option></select></div>
            <div className="field"><label htmlFor="np-time">Time commitment</label><input id="np-time" className="input" value={f.time_commitment} onChange={set('time_commitment')} /></div>
          </div>
          <div className="field"><label htmlFor="np-skills">Skills needed, comma separated</label><input id="np-skills" className="input" value={f.skills} onChange={set('skills')} /></div>
          <div className="field"><label htmlFor="np-dur">Duration</label><input id="np-dur" className="input" value={f.duration} onChange={set('duration')} /></div>
        </div>
        <div className="card stack">
          <h3><Lock size={15} />Confidential brief <small>sealed; only its hash is public</small></h3>
          <div className="field"><label htmlFor="np-brief">Brief</label><textarea id="np-brief" className="input" style={{ minHeight: 140 }} value={f.brief} onChange={set('brief')} required /></div>
          <div className="field"><label htmlFor="np-targets">Acceptance targets, one per line</label><textarea id="np-targets" className="input" value={f.targets} onChange={set('targets')} /></div>
          <p className="small muted" style={{ margin: 0 }}>Targets go into the charter. A sprint can only be rejected by naming the target it failed.</p>
        </div>
      </div>
      <div className="row"><Btn kind="primary" busy={busy} type="submit">Publish project and charter v1</Btn><Btn type="button" onClick={() => go('projects')}>Cancel</Btn></div>
    </form>
  )
}
