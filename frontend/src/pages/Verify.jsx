import React, { useEffect, useState } from 'react'
import { ShieldCheck, ShieldAlert, Vault, GraduationCap, FileText, Scale, BadgeCheck, KeyRound } from 'lucide-react'
import { api, MODEL_NAME } from '../api.js'
import { AiLabel } from '../ui.jsx'

// Public, no login. Shows only what is already meant to be public.
function Profile({ p }) {
  return (
    <div className="stack" style={{ gap: 12 }}>
      <span className="eyebrow row" style={{ gap: 6 }}><GraduationCap size={14} />Verified research profile</span>
      <div><h2 className="serif" style={{ fontSize: 24 }}>{p.name}</h2><div className="muted small" style={{ textTransform: 'capitalize' }}>{p.role} · {p.org}</div></div>
      <div className="impact" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
        <div><span className="v">{p.credit}</span><span className="l">Research credit</span></div>
        <div><span className="v">{p.projects}</span><span className="l">Verified projects</span></div>
        <div><span className="v">{p.contributions}</span><span className="l">Verified contributions</span></div>
        <div><span className="v">{p.reputation ?? 'New'}</span><span className="l">Reputation /100</span></div>
      </div>
      <div className="small muted">Level: <b>{p.level.name}</b> · {p.credentials} credential{p.credentials === 1 ? '' : 's'}</div>
      <div className={'alert ' + (p.ledger_ok ? 'ok' : 'bad')}>{p.ledger_ok ? <ShieldCheck size={18} /> : <ShieldAlert size={18} />}
        <div><b>{p.ledger_ok ? 'Credit status: ledger verified' : 'Credit verification paused'}</b>{p.ledger_message}</div></div>
    </div>
  )
}

const ST = { verified: ['Verified', 'ok'], paused: ['Verification paused', 'bad'], under_review: ['Under review', 'warn'], revoked: ['Revoked', ''] }

// Every accepted contribution, grouped by project. Titles, shares and ledger numbers only.
function Work({ work, name, current }) {
  if (!work?.length) return <p className="muted small" style={{ margin: 0 }}>No accepted contributions yet.</p>
  return (
    <div className="stack" style={{ gap: 12 }}>
      <span className="eyebrow row" style={{ gap: 6 }}><FileText size={14} />{name}'s contributions by project</span>
      {work.map(w => (
        <div key={w.project_id} className={'pub-proj' + (current === w.project_id ? ' here' : '')}>
          <div className="row between" style={{ alignItems: 'flex-start' }}>
            <div style={{ minWidth: 0 }}><b>{w.title}</b>
              <div className="small muted">{w.role} · {w.sponsor_org} · {MODEL_NAME[w.model] || w.model}{w.status === 'completed' ? ' · completed' : ''}</div></div>
            <span className={'pill ' + (w.ledger_ok ? 'ok' : 'bad')}>{w.ledger_ok ? <ShieldCheck size={12} /> : <ShieldAlert size={12} />}{w.ledger_ok ? 'Ledger intact' : 'Ledger broken'}</span>
          </div>
          {w.items.map((it, i) => (
            <div key={i} className="pub-item">
              <span className="pub-ic">{it.kind === 'review' ? <Scale size={14} /> : <FileText size={14} />}</span>
              <div style={{ minWidth: 0 }}>
                <div className="small"><b>{it.title}</b></div>
                <div className="small muted">{it.sprint}{it.kind === 'contribution' ? ` · Human ${it.human}% · AI ${it.ai}%` : ''} · ledger #{it.ledger_seq}{it.file_hash ? ` · hash ${it.file_hash}…` : ''}</div>
              </div>
              <div className="stack" style={{ alignItems: 'flex-end', gap: 3 }}>
                <span className={'pill ' + ST[it.status][1]}>{ST[it.status][0]}</span>
                {it.credit > 0 && <span className="small" style={{ color: 'var(--gold)', fontWeight: 600, textDecoration: it.status === 'revoked' ? 'line-through' : 'none' }}>+{it.credit} credit</span>}
              </div>
            </div>))}
          <div className="row between small" style={{ flexWrap: 'wrap', gap: 6 }}>
            <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{w.credentials.map(c => (
              <a key={c.cred_hash} className={'pill ' + (c.verified ? 'ok' : 'bad')} href={'#/verify/' + c.cred_hash}><BadgeCheck size={12} />Credential {c.cred_hash.slice(0, 8)}</a>))}</span>
            <b>{w.credit} verified credit{w.credit === 1 ? '' : 's'}</b>
          </div>
        </div>))}
    </div>
  )
}

export default function Verify({ hash, profile }) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    const path = profile ? `/public/profile/${profile}` : `/verify/${hash}`
    api(path).then(setD).catch(e => setErr(e.message))
  }, [hash, profile])
  return (
    <div style={{ minHeight: '100%', display: 'grid', placeItems: 'center', padding: '24px 12px' }}>
      <div className="card stack" style={{ maxWidth: 600, width: '100%', gap: 14 }}>
        <div className="row"><span className="brand-mark" style={{ background: 'var(--navy)' }}><Vault size={17} /></span><b className="serif" style={{ fontSize: 18 }}>ResearchVault {profile ? 'research profile' : 'credential check'}</b></div>
        {err && <div className="alert bad"><ShieldAlert size={18} /><div><b>Not found</b>{err}</div></div>}
        {d && profile && <><Profile p={d} /><div style={{ borderTop: '1px solid var(--line)', paddingTop: 14 }}><Work work={d.work} name={d.name} /></div></>}
        {d && !profile && (
          <>
            <div className={'alert ' + (d.verified ? 'ok' : 'bad')}>{d.verified ? <ShieldCheck size={18} /> : <ShieldAlert size={18} />}
              <div><b>{d.verified ? 'Verified' : 'Not verified'}</b>{d.message}</div></div>
            <h1 className="serif" style={{ fontSize: 26 }}>{d.name}</h1>
            <div className="muted">{d.org}</div>
            <dl className="stack" style={{ margin: 0, gap: 6 }}>
              <div><span className="muted">Project: </span>{d.title}</div>
              <div><span className="muted">Role: </span>{d.role}</div>
              <div><span className="muted">Contribution: </span>{d.contribution}</div>
              <div><span className="muted">Reviewed by: </span>{d.reviewer}</div>
              <div><span className="muted">Issued: </span>{d.issued_at}</div>
            </dl>
            <AiLabel human={100 - (d.ai_share || 0)} ai={d.ai_share || 0} />
            <div className="mono muted" style={{ wordBreak: 'break-all' }}>{d.cred_hash}</div>
            {d.algorithm && <div className="row small" style={{ alignItems: 'flex-start' }}><KeyRound size={14} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>Digital signature: <b>{d.algorithm}</b>, {d.signature_valid ? 'valid' : 'NOT valid'} · issuer public key <span className="mono">{d.fingerprint}</span>.
                <span className="muted"> The signature can be checked with the public key alone, even without this server.</span></span></div>}
            {d.profile && <div style={{ borderTop: '1px solid var(--line)', paddingTop: 14 }}><Profile p={d.profile} /></div>}
            {d.work?.length > 0 && <div style={{ borderTop: '1px solid var(--line)', paddingTop: 14 }}><Work work={d.work} name={d.name} current={d.project_id} /></div>}
          </>
        )}
      </div>
    </div>
  )
}
