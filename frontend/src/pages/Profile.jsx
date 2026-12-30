import React, { useEffect, useRef, useState } from 'react'
import { Upload, FileText, Trash2, Eye, Save, ShieldCheck, Lock, Sparkles, GraduationCap, Briefcase, FolderGit2, Award, Mail, Phone, Link as LinkIcon, Plus } from 'lucide-react'
import { api, parseCoi, coiText } from '../api.js'
import { useApp, Btn, Pill, Avatar, Alert } from '../ui.jsx'

const TYPES = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']

export function openResume(uid, toast) {
  return api(`/users/${uid}/resume`).then(r => {
    const bytes = Uint8Array.from(atob(r.data), c => c.charCodeAt(0))
    const url = URL.createObjectURL(new Blob([bytes], { type: r.type }))
    if (r.type === 'application/pdf') window.open(url, '_blank')
    else { const a = document.createElement('a'); a.href = url; a.download = r.name; a.click() }
  }).catch(e => toast(e.message, true))
}

export function ResumeInsights({ profile, mySkills, onUseSkills, busy }) {
  if (!profile) return null
  const have = new Set((mySkills || []).map(s => s.toLowerCase()))
  const fresh = (profile.skills || []).filter(s => !have.has(s))
  const c = profile.contact || {}
  return (
    <div className="ri">
      <div className="ri-head">
        <div><div className="eyebrow">Read from the resume</div><h2>{profile.name || 'Name not found'}</h2>
          {profile.headline && <div className="muted">{profile.headline}</div>}</div>
        <Pill tone="violet" icon={Sparkles}>{profile.source === 'gemini' ? 'Read by Gemini' : 'Read by built-in parser'}</Pill>
      </div>
      {(c.email || c.phone || c.links?.length) ? (
        <div className="row small muted" style={{ gap: 14 }}>
          {c.email && <span className="row" style={{ gap: 4 }}><Mail size={13} />{c.email}</span>}
          {c.phone && <span className="row" style={{ gap: 4 }}><Phone size={13} />{c.phone}</span>}
          {(c.links || []).map(l => <span key={l} className="row" style={{ gap: 4 }}><LinkIcon size={13} />{l}</span>)}
        </div>) : null}
      {profile.summary && <p style={{ margin: 0 }}>{profile.summary}</p>}
      <div className="ri-sec">
        <span className="eyebrow"><Sparkles size={13} />Skills found ({(profile.skills || []).length})</span>
        <div className="row">{(profile.skills || []).map(s => <Pill key={s} tone={have.has(s) ? 'ok' : 'new'}>{s}</Pill>)}</div>
        {onUseSkills && fresh.length > 0 && <div className="row"><Btn kind="gold" icon={Plus} busy={busy} onClick={onUseSkills}>Add {fresh.length} new skill{fresh.length > 1 ? 's' : ''} to my profile</Btn>
          <span className="small muted">Gold skills are not on your profile yet. The matching agent uses your profile skills.</span></div>}
      </div>
      {profile.experience?.length > 0 && (
        <div className="ri-sec"><span className="eyebrow"><Briefcase size={13} />Previous work</span>
          <div className="tl">{profile.experience.map((e, i) => (
            <div key={i} className="tl-item"><b>{e.role}{e.organisation ? ` · ${e.organisation}` : ''}</b>
              {e.period && <div className="small muted">{e.period}</div>}{e.details && <div className="small">{e.details}</div>}</div>))}</div></div>)}
      {profile.projects?.length > 0 && (
        <div className="ri-sec"><span className="eyebrow"><FolderGit2 size={13} />Projects</span>
          <div className="grid g2" style={{ gap: 8 }}>{profile.projects.map((p, i) => (
            <div key={i} className="card" style={{ padding: 12, background: 'var(--sunk)' }}><b>{p.title}</b>{p.details && <div className="small muted">{p.details}</div>}</div>))}</div></div>)}
      {profile.education?.length > 0 && (
        <div className="ri-sec"><span className="eyebrow"><GraduationCap size={13} />Education</span>
          {profile.education.map((e, i) => <div key={i} className="small">{e}</div>)}</div>)}
      {profile.certifications?.length > 0 && (
        <div className="ri-sec"><span className="eyebrow"><Award size={13} />Certifications and awards</span>
          {profile.certifications.map((e, i) => <div key={i} className="small">{e}</div>)}</div>)}
    </div>
  )
}

export default function Profile() {
  const { user, toast, refresh } = useApp()
  const [resume, setResume] = useState(null)
  const [profile, setProfile] = useState(null)
  const [note, setNote] = useState('')
  const [skills, setSkills] = useState(user.skills || [])
  const [form, setForm] = useState({ org: user.org || '', bio: user.bio || '', skills: (user.skills || []).join(', '), coi: coiText(user.coi) })
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const input = useRef(null)
  useEffect(() => { api('/me/resume').then(r => { setResume(r.resume); setProfile(r.profile) }).catch(e => toast(e.message, true)) }, [toast])

  const upload = file => {
    if (!file) return
    if (!TYPES.includes(file.type)) return toast('Upload a PDF, DOC or DOCX file.', true)
    if (file.size > 2 * 1024 * 1024) return toast('The resume must be smaller than 2 MB.', true)
    const reader = new FileReader()
    reader.onload = async () => {
      setBusy(true)
      try {
        const r = await api('/me/resume', { method: 'PUT', body: { name: file.name, type: file.type, data: String(reader.result).split(',')[1] } })
        setResume(r.resume); setProfile(r.profile); setNote(r.profile_note || '')
        toast(r.profile ? `Resume read: ${r.profile.skills.length} skills, ${r.profile.experience?.length || 0} roles and ${r.profile.projects?.length || 0} projects found` : 'Resume uploaded. Its file hash is recorded in the ledger.'); refresh()
      } catch (e) { toast(e.message, true) } finally { setBusy(false) }
    }
    reader.readAsDataURL(file)
  }
  const remove = async () => {
    setBusy(true)
    try { await api('/me/resume', { method: 'DELETE' }); setResume(null); setProfile(null); setNote(''); toast('Resume removed'); refresh() }
    catch (e) { toast(e.message, true) } finally { setBusy(false) }
  }
  const useSkills = async () => {
    setBusy(true)
    try {
      const r = await api('/me/resume/use-skills', { method: 'POST' })
      setSkills(r.skills); setForm(f => ({ ...f, skills: r.skills.join(', ') }))
      toast(`${r.added.length} skills added to your profile`); refresh()
    } catch (e) { toast(e.message, true) } finally { setBusy(false) }
  }
  const save = async e => {
    e.preventDefault(); setBusy(true)
    try {
      await api('/me/profile', { method: 'PUT', body: { org: form.org, bio: form.bio, skills: form.skills.split(',').map(s => s.trim()).filter(Boolean), ...(user.role === 'student' || user.role === 'expert' ? { coi: parseCoi(form.coi) } : {}) } })
      toast('Profile saved'); refresh()
    } catch (err) { toast(err.message, true) } finally { setBusy(false) }
  }

  return (
    <>
      <div className="page-head"><div><div className="eyebrow">Your account</div><h1>Profile and resume</h1></div></div>
      <div className="grid g2">
        <form className="card stack" onSubmit={save}>
          <div className="row"><Avatar name={user.name} role={user.role} />
            <div><b>{user.name}</b><div className="small muted"><span style={{ textTransform: 'capitalize' }}>{user.role}</span> · {user.email}</div></div>
            {user.verified ? <Pill tone="ok" icon={ShieldCheck}>Verified · level {user.verify_level || 1}</Pill> : <Pill tone="warn">Waiting for verification</Pill>}</div>
          <div className="field"><label htmlFor="pf-org">Organisation</label><input id="pf-org" className="input" value={form.org} onChange={e => setForm({ ...form, org: e.target.value })} /></div>
          {user.role !== 'sponsor' && user.role !== 'admin' && (
            <div className="field"><label htmlFor="pf-skills">Skills, comma separated (used by the matching agent)</label>
              <input id="pf-skills" className="input" value={form.skills} onChange={e => setForm({ ...form, skills: e.target.value })} /></div>)}
          {(user.role === 'student' || user.role === 'expert') && (
            <div className="field"><label htmlFor="pf-coi">Declared conflicts of interest, one per line</label>
              <textarea id="pf-coi" className="input" rows={2} placeholder="Company or lab: why" value={form.coi} onChange={e => setForm({ ...form, coi: e.target.value })} />
              <span className="small muted">Matching blocks you from projects posted by these organisations. Every change is recorded in the ledger.</span></div>)}
          <div className="field"><label htmlFor="pf-bio">About you</label><textarea id="pf-bio" className="input" value={form.bio} onChange={e => setForm({ ...form, bio: e.target.value })} /></div>
          <div><Btn kind="primary" icon={Save} busy={busy} type="submit">Save profile</Btn></div>
        </form>
        <div className="card stack">
          <h3><FileText size={16} />Resume <small>PDF, DOC or DOCX · up to 2 MB</small></h3>
          {resume ? (
            <>
              <div className="file"><span className="ico">{resume.type}</span>
                <div style={{ minWidth: 0, flex: 1 }}><b>{resume.name}</b>
                  <div className="small muted">{resume.size_kb < 1 ? 'Under 1 KB' : resume.size_kb + ' KB'} · uploaded {resume.uploaded_at}</div>
                  <div className="mono muted" style={{ fontSize: 11 }}>hash {resume.hash.slice(0, 24)}…</div></div></div>
              <div className="row">
                <Btn icon={Eye} onClick={() => openResume(user.id, toast)}>View</Btn>
                <Btn icon={Upload} busy={busy} onClick={() => input.current.click()}>Replace</Btn>
                <Btn kind="danger" icon={Trash2} busy={busy} onClick={remove}>Remove</Btn>
              </div>
            </>
          ) : (
            <div className={'drop' + (over ? ' over' : '')} role="button" tabIndex={0}
              onClick={() => input.current.click()} onKeyDown={e => e.key === 'Enter' && input.current.click()}
              onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
              onDrop={e => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files[0]) }}>
              <Upload size={22} /><b>Drop your resume here, or click to choose a file</b><span className="small muted">PDF, DOC or DOCX, up to 2 MB</span>
            </div>
          )}
          <input ref={input} type="file" hidden accept=".pdf,.doc,.docx" onChange={e => { upload(e.target.files[0]); e.target.value = '' }} />
          {note && <Alert tone="warn" title="Resume details not available">{note}</Alert>}
          <Alert tone="info" icon={Lock} title="Who can see your resume">
            You and the admin, always. Sponsors and experts only after the Fair Swap reveals names on a project you worked on, so your resume can never bias blind review.
          </Alert>
        </div>
      </div>
      {profile && <div className="card"><ResumeInsights profile={profile} mySkills={skills} onUseSkills={useSkills} busy={busy} /></div>}
    </>
  )
}
