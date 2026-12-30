import React, { useState } from 'react'
import { ShieldCheck, Repeat, Link2, Vault, Eye, EyeOff, AlertCircle, RotateCcw, LogIn, UserPlus, ChevronDown } from 'lucide-react'
import { api, setToken, parseCoi } from '../api.js'
import { useApp, Avatar, Btn, Pill } from '../ui.jsx'

const DEMO_PASSWORD = 'demo1234'
const FEATURED = [['sponsor', 'Priya Nair'], ['expert', 'Dr. Meera Rao'], ['student', 'Ananya'], ['admin', 'Platform Admin']]

export default function Login() {
  const { users, toast, loadUsers } = useApp()
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [all, setAll] = useState(false)
  const [f, setF] = useState({ name: '', email: '', password: '', role: 'student', org: '', skills: '', is_minor: false, coi: '' })

  const finish = r => { setToken(r.token); window.location.hash = '#/dashboard'; window.location.reload() }
  const login = async (e, em = email, pw = password) => {
    e?.preventDefault(); setErr(''); setBusy(true)
    try { finish(await api('/login/password', { method: 'POST', body: { email: em, password: pw } })) }
    catch (x) { setErr(x.message); setBusy(false) }
  }
  const demo = u => { setEmail(u.email); setPassword(DEMO_PASSWORD); login(null, u.email, DEMO_PASSWORD) }
  const signup = async e => {
    e.preventDefault(); setErr(''); setBusy(true)
    try {
      const r = await api('/signup', { method: 'POST', body: { ...f, skills: f.skills.split(',').map(s => s.trim()).filter(Boolean), coi: parseCoi(f.coi) } })
      toast('Account created. An admin must verify you before you can apply or post.')
      finish(r)
    } catch (x) { setErr(x.message); setBusy(false) }
  }
  const reset = async () => {
    setBusy(true)
    try {
      // Reset needs an admin; on the demo login page we sign in as the demo admin just for this call.
      const admin = users.find(u => u.role === 'admin')
      const r = await api('/login/password', { method: 'POST', body: { email: admin?.email || '', password: DEMO_PASSWORD } })
      setToken(r.token); await api('/demo/reset', { method: 'POST' }); setToken('')
      await loadUsers(); toast('Demo data reset to the starting point')
    }
    catch (x) { toast(x.message, true) } finally { setBusy(false) }
  }
  const featured = FEATURED.map(([role, name]) => users.find(u => u.name === name) || users.find(u => u.role === role)).filter(Boolean)

  return (
    <div className="auth">
      <section className="auth-art">
        <div className="brand"><span className="brand-mark"><Vault size={17} /></span><div><b>ResearchVault AI</b><small>Gardenia 2K26 · Collaborative Research Ecosystem</small></div></div>
        <div className="stack" style={{ gap: 14, position: 'relative', zIndex: 1 }}>
          <h1>Research that rewards the people who <em>actually</em> do it.</h1>
          <p>Sponsors, experts and students work in verified teams. AI helps, but every AI action has a human owner. Work, payment and credit are released together.</p>
        </div>
        <div className="chain-art" aria-hidden="true">
          <div className="chain-card"><span className="t">#21 CONTRIBUTION</span><span className="x">Student B · model training · Human 70% · AI 30%</span><span className="h">prev 7a91c0… → hash b382f4…</span></div>
          <div className="chain-link" />
          <div className="chain-card"><span className="t">#22 BLIND REVIEW</span><span className="x">Expert scored Submission #27 · weight 30%</span><span className="h">prev b382f4… → hash f921aa…</span></div>
          <div className="chain-link" />
          <div className="chain-card gold"><span className="t">#23 FAIR SWAP</span><span className="x">Work, ₹1,00,000, names and certificates released together</span><span className="h">prev f921aa… → hash 3c07de…</span></div>
        </div>
        <div className="auth-trust">
          <div><b><ShieldCheck size={15} color="#E3A53B" />Blind review</b>Skills and work are judged before names.</div>
          <div><b><Repeat size={15} color="#E3A53B" />Fair Swap</b>Nobody takes without giving.</div>
          <div><b><Link2 size={15} color="#E3A53B" />Hash-chained ledger</b>Every edit to history is caught.</div>
        </div>
      </section>

      <section className="auth-side">
        <div className="auth-card">
          <div className="seg" role="group" aria-label="Log in or create an account">
            <button aria-pressed={mode === 'login'} onClick={() => { setMode('login'); setErr('') }}>Log in</button>
            <button aria-pressed={mode === 'signup'} onClick={() => { setMode('signup'); setErr('') }}>Create account</button>
          </div>

          {mode === 'login' ? (
            <>
              <div><h2>Welcome back</h2><p className="muted" style={{ margin: '4px 0 0' }}>Log in to your projects, dashboard and Research Passport.</p></div>
              <form className="stack" onSubmit={login}>
                <div className="field"><label htmlFor="li-email">Email</label>
                  <input id="li-email" className="input" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@college.edu" required /></div>
                <div className="field"><label htmlFor="li-pw">Password</label>
                  <div className="pw"><input id="li-pw" className="input" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
                    <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></div>
                {err && <div className="err" role="alert"><AlertCircle size={15} />{err}</div>}
                <Btn kind="primary block" icon={LogIn} busy={busy} type="submit">Log in</Btn>
              </form>
              <div className="or">or try a demo account</div>
              <div className="demo-grid">
                {featured.map(u => (
                  <button key={u.id} className="demo" onClick={() => demo(u)} disabled={busy}>
                    <Avatar name={u.name} role={u.role} /><span style={{ minWidth: 0 }}><span className="r">{u.role}</span><b>{u.name}</b></span>
                  </button>))}
              </div>
              <button className="btn ghost small" style={{ alignSelf: 'flex-start' }} onClick={() => setAll(!all)}><ChevronDown size={14} />{all ? 'Hide' : 'Show'} all {users.length} demo users</button>
              {all && (
                <div className="stack" style={{ gap: 6 }}>
                  {users.map(u => (
                    <button key={u.id} className="demo" onClick={() => demo(u)} disabled={busy}>
                      <Avatar name={u.name} role={u.role} /><span style={{ flex: 1, minWidth: 0 }}><b>{u.name}</b><span className="small muted">{u.role} · {u.email}</span></span>
                      {!u.verified && <Pill tone="warn">Unverified</Pill>}
                    </button>))}
                </div>
              )}
              <div className="row between small muted">
                <span>All demo accounts use the password <span className="mono">{DEMO_PASSWORD}</span></span>
                <button className="btn ghost small" onClick={reset} disabled={busy}><RotateCcw size={13} />Reset demo data</button>
              </div>
            </>
          ) : (
            <>
              <div><h2>Create your account</h2><p className="muted" style={{ margin: '4px 0 0' }}>An admin verifies one identity per person before you can apply or post.</p></div>
              <form className="stack" onSubmit={signup}>
                <div className="field"><label>I am joining as</label>
                  <div className="seg">{[['student', 'Student'], ['expert', 'Expert'], ['sponsor', 'Sponsor']].map(([k, l]) =>
                    <button type="button" key={k} aria-pressed={f.role === k} onClick={() => setF({ ...f, role: k })}>{l}</button>)}</div></div>
                <div className="field"><label htmlFor="su-name">Full name</label><input id="su-name" className="input" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} required /></div>
                <div className="field"><label htmlFor="su-email">Institute or work email</label><input id="su-email" type="email" className="input" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} required /></div>
                <div className="field"><label htmlFor="su-pw">Password (at least 8 characters)</label><input id="su-pw" type="password" autoComplete="new-password" className="input" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} required minLength={8} /></div>
                <div className="field"><label htmlFor="su-org">{f.role === 'sponsor' ? 'Company or lab' : 'College or organisation'}</label><input id="su-org" className="input" value={f.org} onChange={e => setF({ ...f, org: e.target.value })} /></div>
                {f.role !== 'sponsor' && <div className="field"><label htmlFor="su-skills">Skills, comma separated</label><input id="su-skills" className="input" placeholder="python, computer vision" value={f.skills} onChange={e => setF({ ...f, skills: e.target.value })} />
                  <span className="small muted">You can also upload a resume later and add its skills automatically.</span></div>}
                {f.role !== 'sponsor' && <div className="field"><label htmlFor="su-coi">Conflicts of interest (optional), one per line</label>
                  <textarea id="su-coi" className="input" rows={2} placeholder="Company or lab: why (for example, advisor to a competitor)" value={f.coi} onChange={e => setF({ ...f, coi: e.target.value })} />
                  <span className="small muted">You will be blocked from projects posted by these organisations, so review stays fair.</span></div>}
                {f.role === 'student' && <label className="check"><input type="checkbox" checked={f.is_minor} onChange={e => setF({ ...f, is_minor: e.target.checked })} />I am under 18 (guardian consent is needed for paid projects)</label>}
                {err && <div className="err" role="alert"><AlertCircle size={15} />{err}</div>}
                <Btn kind="primary block" icon={UserPlus} busy={busy} type="submit">Create account</Btn>
              </form>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
