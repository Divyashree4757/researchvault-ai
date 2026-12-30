import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { FolderKanban, Link2, IdCard, ShieldCheck, LogOut, Vault, Users, Bot, LayoutDashboard, UserCircle, GraduationCap, FlaskConical , FileSearch } from 'lucide-react'
import { api, setToken } from './api.js'
import { Ctx, useToasts, Avatar, Pill } from './ui.jsx'
import Login from './pages/Login.jsx'
import Projects, { NewProject } from './pages/Projects.jsx'
import Project from './pages/Project.jsx'
import LedgerPage from './pages/LedgerPage.jsx'
import Passport from './pages/Passport.jsx'
import Verify from './pages/Verify.jsx'
import { Join, ResetPassword } from './pages/Access.jsx'
import Check from './pages/Check.jsx'
import Admin from './pages/Admin.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Profile from './pages/Profile.jsx'
import LoggedOut from './pages/LoggedOut.jsx'
import Credits from './pages/Credits.jsx'
import Stress from './pages/Stress.jsx'

function useHash() {
  const [hash, setHash] = useState(window.location.hash || '#/dashboard')
  useEffect(() => {
    const on = () => { setHash(window.location.hash || '#/dashboard'); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return hash.replace(/^#\/?/, '').split('/')
}

export const go = path => { window.location.hash = '#/' + path }

export default function App() {
  const parts = useHash()
  const [user, setUser] = useState(null)
  const [users, setUsers] = useState([])
  const [checked, setChecked] = useState(false)
  const [tick, setTick] = useState(0)
  const [health, setHealth] = useState(null)
  const [toast, toastView] = useToasts()
  const refresh = useCallback(() => setTick(t => t + 1), [])

  const loadUsers = useCallback(() => api('/users').then(setUsers).catch(() => {}), [])
  useEffect(() => {
    api('/health').then(setHealth).catch(() => setHealth(null))
    loadUsers()
    // Only a rejected token logs the user out; a network hiccup or server error keeps them signed in.
    api('/me').then(setUser).catch(e => { if (e.status === 401 || e.status === 403) setToken('') }).finally(() => setChecked(true))
  }, [loadUsers])

  const login = useCallback(async id => {
    const r = await api('/login', { method: 'POST', body: { user_id: Number(id) } })
    setToken(r.token); setUser(r.user); refresh()
    const here = (window.location.hash || '').replace(/^#\/?/, '').split('/')[0]
    if (!here || here === 'login' || here === 'logged-out') go('dashboard')
    return r.user
  }, [refresh])
  const logout = () => { setToken(''); setUser(null); go('logged-out') }

  const ctx = useMemo(() => ({ user, users, toast, refresh, tick, login, loadUsers, health }),
    [user, users, toast, refresh, tick, login, loadUsers, health])

  const [section, a, b] = parts
  if (section === 'check') return <Ctx.Provider value={ctx}><Check />{toastView}</Ctx.Provider>
  if (section === 'join') return <Ctx.Provider value={ctx}><Join token={a} />{toastView}</Ctx.Provider>
  if (section === 'reset') return <Ctx.Provider value={ctx}><ResetPassword token={a} />{toastView}</Ctx.Provider>
  if (section === 'verify') return <Ctx.Provider value={ctx}><Verify hash={a} profile={a === 'profile' ? Number(b) : null} />{toastView}</Ctx.Provider>
  if (!checked) return null
  if (!user) return <Ctx.Provider value={ctx}>{section === 'logged-out' ? <LoggedOut /> : <Login />}{toastView}</Ctx.Provider>

  let page
  if (section === 'new') page = <NewProject />
  else if (section === 'projects' && a) page = <Project id={Number(a)} tab={b || 'overview'} />
  else if (section === 'ledger') page = <LedgerPage />
  else if (section === 'passport') page = <Passport uid={Number(a) || user.id} />
  else if (section === 'admin') page = <Admin />
  else if (section === 'profile') page = <Profile />
  else if (section === 'credits') page = <Credits openId={Number(a) || null} />
  else if (section === 'stress') page = <Stress />
  else if (section === 'projects') page = <Projects />
  else page = <Dashboard />

  const nav = [
    ['dashboard', 'Dashboard', LayoutDashboard],
    ['projects', 'Projects', FolderKanban],
    ['ledger', 'Ledger audit', Link2],
    ['check', 'Check a record', FileSearch],
    ...(user.role === 'student' || user.role === 'expert' ? [['credits', 'Research credit', GraduationCap], ['passport', 'Research Passport', IdCard]] : []),
    ['profile', user.role === 'student' || user.role === 'expert' ? 'Profile and resume' : 'Profile', UserCircle],
    ...(user.role === 'admin' ? [['admin', 'Admin', ShieldCheck], ['stress', 'Trust & AI stress test', FlaskConical]] : []),
  ]
  const active = section === 'new' ? 'projects' : ['projects', 'ledger', 'passport', 'admin', 'profile', 'credits', 'stress'].includes(section) ? section : 'dashboard'

  return (
    <Ctx.Provider value={ctx}>
      <div className="shell">
        <aside className="side">
          <div className="brand"><span className="brand-mark"><Vault size={17} /></span><div><b>ResearchVault</b><small>AI research collaboration</small></div></div>
          <nav className="nav">
            {nav.map(([k, label, Icon]) => (
              <a key={k} href={'#/' + k} className={active === k ? 'on' : ''}><Icon size={17} />{label}</a>
            ))}
          </nav>
          <div className="side-foot">
            <span><Bot size={12} /> AI: {health ? (health.ai === 'gemini' ? 'Gemini connected' : 'built-in answers') : 'offline'}</span>
            <span>All people, money and data are synthetic.</span>
          </div>
        </aside>
        <div className="main">
          <header className="topbar">
            <Avatar name={user.name} role={user.role} />
            <div><b>{user.name}</b><div className="small muted" style={{ textTransform: 'capitalize' }}>{user.role}{user.org ? ' · ' + user.org : ''}</div></div>
            {!user.verified && <Pill tone="warn">Not verified yet</Pill>}
            <span className="grow" />
            <label className="row small muted" htmlFor="switch"><Users size={14} />Viewing as</label>
            <select id="switch" className="input" style={{ width: 'auto' }} value={user.id}
              onChange={e => login(e.target.value).then(u => toast(`Now viewing as ${u.name}`)).catch(err => toast(err.message, true))}>
              {users.map(u => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
            </select>
            <button className="btn" onClick={logout}><LogOut size={15} />Log out</button>
          </header>
          <main className="page" key={user.id}>{page}</main>
        </div>
      </div>
      {toastView}
    </Ctx.Provider>
  )
}
