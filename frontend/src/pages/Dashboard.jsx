import React, { useEffect, useState } from 'react'
import { ArrowRight, Plus, FileText, Upload, CheckCircle2, Sparkles, IdCard, Scale, Wallet, FolderKanban, ShieldCheck, GraduationCap } from 'lucide-react'
import { api, inr, isPaid } from '../api.js'
import { useApp, Btn, Pill, AiLabel } from '../ui.jsx'
import { go } from '../App.jsx'
import { MODEL } from './Projects.jsx'
import { CreditCard, ImpactCard, CreditNotice } from './Credits.jsx'

const MEMBER = { applied: ['Applied', ''], recommended: ['Recommended', 'ok'], selected: ['On the team', 'ok'], not_selected: ['Not selected', ''],
  not_recommended: ['Not recommended', ''], blocked: ['Blocked: conflict', 'bad'], exited: ['Exited', 'warn'] }

export default function Dashboard() {
  const { user, tick, toast } = useApp()
  const [d, setD] = useState(null)
  useEffect(() => { api('/dashboard').then(setD).catch(e => toast(e.message, true)) }, [tick, toast])
  if (!d) return <p className="muted">Loading your dashboard…</p>
  const View = { sponsor: SponsorDash, student: StudentDash, expert: ExpertDash, admin: AdminDash }[d.role]
  return <View d={d} user={user} />
}

function Hero({ user, line, children }) {
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const first = user.name.replace(/^(Dr\.|Prof\.)\s*/, '').split(' ')[0]
  return (
    <div className="dash-hero">
      <div><div className="eyebrow" style={{ color: 'var(--gold-bright)' }}>{user.role} dashboard</div>
        <h1>{greet}, {user.name.startsWith('Dr.') || user.name.startsWith('Prof.') ? user.name : first}</h1><p>{line}</p></div>
      <div className="row">{children}</div>
    </div>
  )
}

function Stats({ stats }) {
  return <div className="stats">{stats.map(s => <div key={s.label} className={'stat ' + (s.tone || '')}><span className="v">{s.value}</span><span className="l">{s.label}</span></div>)}</div>
}

function Actions({ actions, empty }) {
  return (
    <div className="card stack">
      <h3>Needs your attention <small>{actions.length ? `${actions.length} item${actions.length > 1 ? 's' : ''}` : ''}</small></h3>
      {actions.length === 0
        ? <div className="row muted"><CheckCircle2 size={16} color="var(--ok)" />{empty}</div>
        : actions.map((a, i) => (
          <a key={i} className={'todo ' + a.tone} href={'#/' + a.link}><span className="mark" /><span>{a.text}</span><ArrowRight size={15} /></a>))}
    </div>
  )
}

function Activity({ items }) {
  return (
    <div className="card stack">
      <h3>Recent activity <small>from the ledger of your projects</small></h3>
      {!items?.length ? <p className="muted" style={{ margin: 0 }}>Nothing yet.</p> : (
        <div className="feed">{items.map(e => (
          <a key={e.project_id + '-' + e.seq} className="feed-item" href={`#/projects/${e.project_id}/ledger`} style={{ textDecoration: 'none' }}>
            <span><span className="mono" style={{ color: 'var(--gold)' }}>{e.type}</span><div className="small muted">{e.ts.slice(5, 16)} · #{e.seq}</div></span>
            <span>{e.text}</span>
          </a>))}</div>)}
    </div>
  )
}

function ResumeCard({ resume }) {
  return (
    <div className="card stack">
      <h3><FileText size={16} />Your resume</h3>
      {resume ? (
        <>
          <div className="file"><span className="ico">{resume.type}</span><div style={{ minWidth: 0 }}><b>{resume.name}</b><div className="small muted">Uploaded {resume.uploaded_at}</div></div></div>
          <span className="small muted">Hidden from sponsors and experts until the Fair Swap, so review stays blind.</span>
          <div><Btn kind="small" onClick={() => go('profile')}>Manage</Btn></div>
        </>
      ) : (
        <>
          <span className="muted small">Add your resume so sponsors can see your full background after the Fair Swap.</span>
          <div><Btn kind="primary" icon={Upload} onClick={() => go('profile')}>Upload resume</Btn></div>
        </>
      )}
    </div>
  )
}

function Recommended({ items }) {
  if (!items?.length) return null
  return (
    <div className="card stack">
      <h3><Sparkles size={16} />Open projects that match your skills</h3>
      {items.map(r => (
        <a key={r.id} className="todo" href={`#/projects/${r.id}/overview`}>
          <span><b>{r.title}</b><div className="small muted">{r.hits.length ? 'Matches ' + r.hits.join(', ') : 'Few matching skills'} · {isPaid(r.model) ? inr(r.budget) : '₹0 · credit only'}</div></span>
          <Pill tone={r.score >= 60 ? 'ok' : ''}>{r.score}% match</Pill>
        </a>))}
    </div>
  )
}

function MyContributions({ items }) {
  if (!items?.length) return null
  return (
    <div className="card stack">
      <h3>Your recent contributions <small>each hashed, labelled and checked</small></h3>
      <div className="tbl"><table><tbody>{items.map((c, i) => (
        <tr key={i}><td><b>{c.title}</b><div className="small muted">{c.project.slice(0, 52)}…</div></td>
          <td><AiLabel human={c.human} ai={c.ai} /></td>
          <td><Pill tone={c.sim_status === 'flagged' ? 'bad' : c.sim_status === 'cleared' ? 'ok' : ''}>{Math.round(c.similarity * 100)}% similar{c.sim_status === 'flagged' ? ' · flagged' : ''}</Pill></td></tr>))}</tbody></table></div>
    </div>
  )
}

function MemberProjects({ projects, label }) {
  return (
    <div className="card stack">
      <h3><FolderKanban size={16} />{label}</h3>
      {!projects.length ? <p className="muted" style={{ margin: 0 }}>You have not applied to any project yet. <a href="#/projects">Browse projects</a>.</p> : (
        <div className="tbl"><table>
          <thead><tr><th>Project</th><th>You appear as</th><th>Status</th><th>Current stage</th><th className="num">Your work</th><th className="num">Earned</th></tr></thead>
          <tbody>{projects.map(p => (
            <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => go(`projects/${p.id}/overview`)}>
              <td><a className="rowlink" href={`#/projects/${p.id}/overview`} onClick={e => e.stopPropagation()}><b>{p.title.slice(0, 60)}{p.title.length > 60 ? '…' : ''}</b></a><div><Pill tone={MODEL[p.model][1]}>{MODEL[p.model][0]}</Pill></div></td>
              <td>{p.alias}</td>
              <td><Pill tone={MEMBER[p.status]?.[1]}>{MEMBER[p.status]?.[0] || p.status}</Pill></td>
              <td className="small">{p.stage}</td>
              <td className="num">{p.contributions}</td>
              <td className="num">{isPaid(p.model) ? inr(p.earned) : '₹0'}</td>
            </tr>))}</tbody></table></div>)}
    </div>
  )
}

function SponsorDash({ d, user }) {
  return (
    <>
      <Hero user={user} line="Post research problems, fund sprints through escrow and receive verified results. You see skills and work, not names, until the Fair Swap.">
        <Btn kind="gold" icon={Plus} onClick={() => go('new')} disabled={!user.verified}>Post a problem</Btn>
      </Hero>
      <Stats stats={d.stats} />
      <div className="grid g2">
        <Actions actions={d.actions} empty="Nothing needs your decision right now." />
        <div className="card stack">
          <h3><Wallet size={16} />How your money is protected</h3>
          <span className="small">Money is locked in escrow before a sprint starts. You see a watermarked preview, and the full work is released only when you approve, at the same moment the team is paid.</span>
          <span className="small muted">To reject, you must name the agreed target that failed. If you stay silent for 72 hours, the sprint is auto-accepted.</span>
          {d.credit_issued && <div className="impact-row" style={{ gridTemplateColumns: 'auto 1fr' }}><span className="row"><GraduationCap size={15} color="var(--gold)" /><b>{d.credit_issued.credits} research credits</b></span>
            <span className="small muted">issued to {d.credit_issued.researchers} researcher{d.credit_issued.researchers === 1 ? '' : 's'} for accepted work on your projects. Sponsors do not earn credit.</span></div>}
        </div>
      </div>
      <div className="card stack">
        <h3><FolderKanban size={16} />Your projects</h3>
        {!d.projects.length ? <p className="muted" style={{ margin: 0 }}>You have not posted a problem yet.</p> : (
          <div className="tbl"><table>
            <thead><tr><th>Project</th><th className="num">Applicants</th><th className="num">Team</th><th className="num">Sprints done</th><th className="num">In escrow</th><th className="num">Released</th><th>Next step</th></tr></thead>
            <tbody>{d.projects.map(p => (
              <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => go(`projects/${p.id}/overview`)}>
                <td><a className="rowlink" href={`#/projects/${p.id}/overview`} onClick={e => e.stopPropagation()}><b>{p.title.slice(0, 56)}{p.title.length > 56 ? '…' : ''}</b></a><div><Pill tone={MODEL[p.model][1]}>{MODEL[p.model][0]}</Pill></div></td>
                <td className="num">{p.applicants}</td><td className="num">{p.team}</td><td className="num">{p.sprints}</td>
                <td className="num">{inr(p.locked)}</td><td className="num">{inr(p.paid)}</td>
                <td className="small">{p.next}</td>
              </tr>))}</tbody></table></div>)}
      </div>
      <Activity items={d.activity} />
    </>
  )
}

function StudentDash({ d, user }) {
  return (
    <>
      <Hero user={user} line="Work on real research, use the AI agent openly, and build a Research Passport that anyone can verify.">
        <Btn kind="gold" icon={IdCard} onClick={() => go('passport')}>My Research Passport</Btn>
      </Hero>
      <CreditSection d={d} user={user} />
      <Stats stats={d.stats} />
      <div className="grid g2">
        <Actions actions={d.actions} empty="You are up to date." />
        <ResumeCard resume={d.resume} />
      </div>
      <MemberProjects projects={d.projects} label="Your projects" />
      <div className="grid g2">
        <Recommended items={d.recommended} />
        <MyContributions items={d.contributions} />
      </div>
      <Activity items={d.activity} />
    </>
  )
}

function ExpertDash({ d, user }) {
  return (
    <>
      <Hero user={user} line="Lead and review teams. You review submissions blind, by alias, and you are blocked from any project where you declared a conflict.">
        <Btn kind="gold" icon={IdCard} onClick={() => go('passport')}>My Research Passport</Btn>
      </Hero>
      <CreditSection d={d} user={user} />
      <Stats stats={d.stats} />
      <div className="grid g2">
        <Actions actions={d.actions} empty="No reviews or flags waiting." />
        <div className="stack" style={{ gap: 16 }}>
          <div className="card stack">
            <h3><Scale size={16} />Your review rules</h3>
            <span className="small">You score submissions by alias. Your weights decide 60% of the student pool and must add up to 100%. You cannot claim student work: every contribution is hashed to its owner in the ledger.</span>
          </div>
          <ResumeCard resume={d.resume} />
        </div>
      </div>
      <MemberProjects projects={d.projects} label="Teams you lead or applied to" />
      <Recommended items={d.recommended} />
      <Activity items={d.activity} />
    </>
  )
}

function CreditSection({ d, user }) {
  if (!d.credit) return null
  return (
    <>
      <CreditNotice award={d.credit.last_award} uid={user.id} />
      <div className="grid g2">
        <CreditCard credit={d.credit} />
        <ImpactCard credit={d.credit} reputation={d.reputation} earned={d.earned} role={user.role} />
      </div>
    </>
  )
}

function AdminDash({ d, user }) {
  return (
    <>
      <Hero user={user} line="Verify identities, decide disputes from evidence and audit every ledger. Admins can add correction entries but never edit history.">
        <Btn kind="gold" icon={ShieldCheck} onClick={() => go('admin')}>Open admin tools</Btn>
      </Hero>
      <Stats stats={d.stats} />
      {d.credit_stats && <div className="stack" style={{ gap: 8 }}><span className="eyebrow row" style={{ gap: 6 }}><GraduationCap size={14} />Verified Research Credit across the platform</span><Stats stats={d.credit_stats} /></div>}
      <div className="grid g2">
        <Actions actions={d.actions} empty="Nothing waiting for an admin." />
        <div className="card stack">
          <h3>Ledger health</h3>
          {d.projects.map(p => (
            <a key={p.id} className={'todo ' + (p.ledger_ok ? '' : 'bad')} href={`#/projects/${p.id}/ledger`}>
              <span>{p.title.slice(0, 60)}…</span><Pill tone={p.ledger_ok ? 'ok' : 'bad'}>{p.ledger_ok ? 'Intact' : 'Broken'}</Pill></a>))}
        </div>
      </div>
      <Activity items={d.activity} />
    </>
  )
}
