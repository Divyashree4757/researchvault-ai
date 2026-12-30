import React, { useEffect, useState } from 'react'
import { Vault, AlertCircle, UserPlus, KeyRound, CheckCircle2, Copy, Link2 } from 'lucide-react'
import { api, setToken, parseCoi } from '../api.js'
import { Btn, Pill, Alert } from '../ui.jsx'
import { OfferCheck } from './Check.jsx'

// Public pages opened from links people receive: an invite (#/join/<token>) and a password link (#/reset/<token>).
function Shell({ children }) {
  return (
    <div className="auth" style={{ gridTemplateColumns: '1fr' }}>
      <section className="auth-side">
        <div className="auth-card">
          <div className="brand"><span className="brand-mark"><Vault size={17} /></span><div><b>ResearchVault AI</b><small>Collaborative Research Ecosystem</small></div></div>
          {children}
        </div>
      </section>
    </div>
  )
}

export function Join({ token }) {
  const [inv, setInv] = useState(null)
  const [f, setF] = useState({ name: '', email: '', password: '', org: '', skills: '', is_minor: false, coi: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    api(`/invites/${token}`).then(r => { setInv(r); if (r.email) setF(x => ({ ...x, email: r.email })) })
      .catch(e => setInv({ valid: false, reason: e.message }))
  }, [token])
  const submit = async e => {
    e.preventDefault(); setErr(''); setBusy(true)
    try {
      const r = await api('/signup', { method: 'POST', body: { ...f, role: inv.role, invite: token,
        skills: f.skills.split(',').map(s => s.trim()).filter(Boolean), coi: parseCoi(f.coi) } })
      setToken(r.token); window.location.hash = '#/dashboard'; window.location.reload()
    } catch (x) { setErr(x.message); setBusy(false) }
  }
  if (!inv) return <Shell><p className="muted">Checking your invite…</p></Shell>
  if (!inv.valid) return <Shell><Alert tone="bad" icon={AlertCircle} title="This invite can't be used">{inv.reason}</Alert>
    <a className="btn" href="#/login">Go to log in</a></Shell>
  return (
    <Shell>
      <div><h2>You're invited</h2>
        <p className="muted" style={{ margin: '4px 0 0' }}>{inv.invited_by} invited you to join as <b>{inv.role}</b>{inv.project ? <> on <b>{inv.project}</b></> : null}. Your inviter vouches for you, so you can start without waiting for verification.</p>
        <div className="row" style={{ gap: 6, marginTop: 8 }}><Pill tone="ok">Real invite</Pill><Pill>Expires {inv.expires_at}</Pill></div>
        {inv.project_id && <div style={{ marginTop: 10 }}><OfferCheck projectId={inv.project_id} compact /></div>}</div>
      <form className="stack" onSubmit={submit}>
        <div className="field"><label htmlFor="jn-name">Full name</label><input id="jn-name" className="input" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} required /></div>
        <div className="field"><label htmlFor="jn-email">Email</label><input id="jn-email" type="email" className="input" value={f.email} readOnly={!!inv.email} onChange={e => setF({ ...f, email: e.target.value })} required />
          {inv.email && <span className="small muted">This invite is for this email only.</span>}</div>
        <div className="field"><label htmlFor="jn-pw">Password (at least 8 characters)</label><input id="jn-pw" type="password" autoComplete="new-password" className="input" minLength={8} value={f.password} onChange={e => setF({ ...f, password: e.target.value })} required /></div>
        <div className="field"><label htmlFor="jn-org">{inv.role === 'sponsor' ? 'Company or lab' : 'College or organisation'}</label><input id="jn-org" className="input" value={f.org} onChange={e => setF({ ...f, org: e.target.value })} /></div>
        {inv.role !== 'sponsor' && <div className="field"><label htmlFor="jn-skills">Skills, comma separated</label><input id="jn-skills" className="input" value={f.skills} onChange={e => setF({ ...f, skills: e.target.value })} /></div>}
        {inv.role !== 'sponsor' && <div className="field"><label htmlFor="jn-coi">Conflicts of interest (optional), one per line</label><textarea id="jn-coi" className="input" rows={2} value={f.coi} onChange={e => setF({ ...f, coi: e.target.value })} /></div>}
        {inv.role === 'student' && <label className="check"><input type="checkbox" checked={f.is_minor} onChange={e => setF({ ...f, is_minor: e.target.checked })} />I am under 18 (guardian consent is needed for paid projects)</label>}
        {err && <div className="err" role="alert"><AlertCircle size={15} />{err}</div>}
        <Btn kind="primary block" icon={UserPlus} busy={busy} type="submit">Create my account</Btn>
      </form>
    </Shell>
  )
}

export function ResetPassword({ token }) {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [err, setErr] = useState('')
  const [done, setDone] = useState(null)
  const [busy, setBusy] = useState(false)
  const submit = async e => {
    e.preventDefault(); setErr('')
    if (pw !== pw2) return setErr('The two passwords are different.')
    setBusy(true)
    try { setDone(await api('/password-reset', { method: 'POST', body: { token, password: pw } })) }
    catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  if (done) return <Shell><Alert tone="ok" icon={CheckCircle2} title="Password set">You can now log in as {done.email}. Any older logins were signed out.</Alert>
    <a className="btn primary" href="#/login">Log in</a></Shell>
  return (
    <Shell>
      <div><h2>Set a new password</h2><p className="muted" style={{ margin: '4px 0 0' }}>This link works once. Setting a password signs out every older login on this account.</p></div>
      <form className="stack" onSubmit={submit}>
        <div className="field"><label htmlFor="rs-pw">New password (at least 8 characters)</label><input id="rs-pw" type="password" autoComplete="new-password" className="input" minLength={8} value={pw} onChange={e => setPw(e.target.value)} required /></div>
        <div className="field"><label htmlFor="rs-pw2">Type it again</label><input id="rs-pw2" type="password" autoComplete="new-password" className="input" minLength={8} value={pw2} onChange={e => setPw2(e.target.value)} required /></div>
        {err && <div className="err" role="alert"><AlertCircle size={15} />{err}</div>}
        <Btn kind="primary block" icon={KeyRound} busy={busy} type="submit">Set password</Btn>
      </form>
    </Shell>
  )
}

// A link box with a copy button, used for invite and password links.
export function LinkBox({ link, note }) {
  const [copied, setCopied] = useState(false)
  const full = window.location.origin + window.location.pathname.replace(/index\.html$/, '') + link.replace(/^\//, '')
  const copy = () => navigator.clipboard?.writeText(full).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800) })
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row" style={{ gap: 6 }}>
        <Link2 size={14} /><input className="input mono" aria-label="Link to send" readOnly value={full} onFocus={e => e.target.select()} style={{ flex: 1, fontSize: 12 }} />
        <Btn kind="small" icon={Copy} onClick={copy}>{copied ? 'Copied' : 'Copy'}</Btn>
      </div>
      {note && <span className="small muted">{note}</span>}
    </div>
  )
}
