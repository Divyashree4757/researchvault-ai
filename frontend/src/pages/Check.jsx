import React, { useEffect, useState } from 'react'
import { ArrowLeft, FlaskConical, BadgeCheck, Search, Vault, ShieldCheck, ShieldAlert, FileSearch, Upload, Download, CalendarCheck } from 'lucide-react'
import { api, inr } from '../api.js'
import { Btn, Alert, Pill } from '../ui.jsx'

// Public page (no login): anyone checks a trust report, credential or checkpoint they were given,
// and can save today's signed checkpoint so they can catch a rewritten history later.
const KIND = { 'trust-report': 'Trust report', credential: 'Verifiable credential', checkpoint: 'Daily checkpoint', unknown: 'Unknown file' }

export default function Check() {
  const [text, setText] = useState('')
  const [name, setName] = useState('')
  const [res, setRes] = useState(null)
  const [busy, setBusy] = useState(false)
  const [cps, setCps] = useState([])
  const [demo, setDemo] = useState(false)
  useEffect(() => {
    api('/checkpoints').then(setCps).catch(() => {})
    api('/health').then(h => setDemo(!!h.demo_mode)).catch(() => {})
  }, [])
  const check = async (content = text) => {
    setBusy(true); setRes(null)
    try { setRes(await api('/verify-file', { method: 'POST', body: { content } })) }
    catch (e) { setRes({ valid: false, type: 'unknown', reasons: [e.message] }) } finally { setBusy(false) }
  }
  const sample = async kind => {
    setBusy(true); setRes(null)
    try { const s = await api(`/demo/sample-record/${kind}`); setText(s.content); setName(`Sample: ${s.label}`); await check(s.content) }
    catch (e) { setRes({ valid: false, type: 'unknown', reasons: [e.message] }); setBusy(false) }
  }
  const back = () => { if (window.history.length > 1) window.history.back(); else window.location.hash = '#/dashboard' }
  const load = f => { if (!f) return; setName(f.name); f.text().then(t => { setText(t); setRes(null) }) }
  const save = cp => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(cp, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a'); a.href = url; a.download = `researchvault-checkpoint-${cp.day}.json`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  return (
    <div className="auth" style={{ gridTemplateColumns: '1fr' }}>
      <section className="auth-side" style={{ alignItems: 'flex-start' }}>
        <div className="stack" style={{ width: 'min(760px, 100%)', gap: 16 }}>
          <div className="row between" style={{ width: '100%' }}>
            <div className="brand"><span className="brand-mark"><Vault size={17} /></span><div><b>ResearchVault AI</b><small>Check a research record</small></div></div>
            <button type="button" className="btn ghost" onClick={back} aria-label="Go back"><ArrowLeft size={16} />Back</button>
          </div>
          <div className="card stack">
            <h2 style={{ margin: 0 }}><FileSearch size={20} /> Check a record</h2>
            <p className="muted" style={{ margin: 0 }}>Upload a trust report (.json), a verifiable credential (.jwt) or a saved checkpoint (.json). We check its signature and whether the history it describes has changed since.</p>
            <div className="row" style={{ gap: 8 }}>
              <label className="btn file-btn" style={{ cursor: 'pointer' }}><Upload size={15} />Choose file
                <input type="file" accept=".json,.jwt,.txt" className="sr-only" onChange={e => load(e.target.files[0])} /></label>
              {name && <span className="small muted">{name}</span>}
            </div>
            <textarea className="input mono" rows={5} aria-label="Or paste the file's contents" placeholder="…or paste the file's contents here" value={text} onChange={e => { setText(e.target.value); setRes(null) }} style={{ fontSize: 12 }} />
            {demo && <div className="stack" style={{ gap: 6 }}>
              <span className="small muted row" style={{ gap: 6 }}><FlaskConical size={14} />Try a sample (demo): each one fills the box and checks it</span>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <Btn kind="small" busy={busy} onClick={() => sample('report')}>Genuine trust report</Btn>
                <Btn kind="small" busy={busy} onClick={() => sample('credential')}>Genuine credential</Btn>
                <Btn kind="small" busy={busy} onClick={() => sample('checkpoint')}>Today's checkpoint</Btn>
                <Btn kind="small" busy={busy} onClick={() => sample('tampered-report')}>Tampered report</Btn>
                <Btn kind="small" busy={busy} onClick={() => sample('tampered-credential')}>Tampered credential</Btn>
              </div>
            </div>}
            <Btn kind="primary" icon={ShieldCheck} busy={busy} disabled={!text.trim()} onClick={() => check()}>Check</Btn>
            {res && <Alert tone={res.valid ? 'ok' : 'bad'} icon={res.valid ? ShieldCheck : ShieldAlert}
              title={`${KIND[res.type] || 'File'}: ${res.valid ? 'valid' : 'not valid'}`}>
              {(res.reasons || []).map((r, i) => <div key={i}>{r}</div>)}
              {res.details && <div className="small" style={{ marginTop: 4 }}>{res.details.name} · {res.details.role} · {res.details.project}</div>}
            </Alert>}
            <span className="small muted">Prefer not to trust this page? Run <span className="mono">tools/verify_record.py</span> with the public key from <a href="/api/ledger/public-key" target="_blank" rel="noreferrer">/api/ledger/public-key</a>.</span>
          </div>
          <OfferCheck demo={demo} />
          <div className="card stack">
            <h3><CalendarCheck size={16} />Daily signed checkpoints <small>save one today; it will expose any rewrite later</small></h3>
            {cps.length === 0 ? <p className="muted small" style={{ margin: 0 }}>Loading…</p> : cps.slice(0, 7).map(cp => (
              <div key={cp.day} className="row between" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 6 }}>
                <div><b>{cp.day}</b> <Pill>{cp.items.length} ledgers</Pill> <span className="small muted mono">{cp.signature.digest.slice(0, 16)}…</span></div>
                <Btn kind="small" icon={Download} onClick={() => save(cp)}>Save</Btn>
              </div>))}
          </div>
        </div>
      </section>
    </div>
  )
}

// "Is this offer real?" Anyone can check a project number or invite link before joining or sharing documents.
export function OfferCheck({ projectId, compact = false, demo = false }) {
  const [q, setQ] = useState(projectId ? String(projectId) : '')
  const [o, setO] = useState(null)
  const [busy, setBusy] = useState(false)
  async function look(value) {
    const v = String(value || '').trim()
    if (!v) return
    setBusy(true); setO(null)
    try {
      let pid = v.match(/^\d+$/) ? v : null
      const inviteToken = (v.match(/join\/([^/?#\s]+)/) || [])[1]
      const projectLink = (v.match(/projects\/(\d+)/) || [])[1]
      if (projectLink) pid = projectLink
      if (inviteToken) {
        const inv = await api(`/invites/${inviteToken}`)
        if (!inv.valid) { setO({ exists: false, warnings: [inv.reason], rules: [] }); return }
        if (!inv.project_id) { setO({ exists: true, platform_invite: true, role: inv.role, invited_by: inv.invited_by, warnings: [], rules: [] }); return }
        pid = inv.project_id
      }
      if (!pid) { setO({ exists: false, warnings: ['Enter a project number, a project link or an invite link.'], rules: [] }); return }
      setO(await api(`/public/offers/${pid}`))
    } catch (e) { setO({ exists: false, warnings: [e.message], rules: [] }) } finally { setBusy(false) }
  }
  useEffect(() => { if (projectId) look(projectId) }, [projectId])
  const result = o && (o.platform_invite
    ? <Alert tone="ok" icon={BadgeCheck} title="Real ResearchVault invite">{o.invited_by} invited you to join as {o.role}.</Alert>
    : !o.exists ? <Alert tone="bad" icon={ShieldAlert} title="Not a real ResearchVault offer">{o.warnings.map(w => <div key={w}>{w}</div>)}</Alert>
    : <div className="stack" style={{ gap: 8 }}>
        <Alert tone={o.warnings.length ? 'warn' : 'ok'} icon={o.warnings.length ? ShieldAlert : BadgeCheck}
          title={`${o.title} · ${o.sponsor_org || o.sponsor}`}>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
            <Pill tone={o.sponsor_verified ? 'ok' : 'warn'}>{o.sponsor_verified ? 'Sponsor verified' : 'Sponsor not verified'}</Pill>
            <Pill>{o.engagement}</Pill>
            {o.budget > 0 && <Pill>{inr(o.budget)} budget</Pill>}
            <Pill tone={o.escrow_locked || o.paid_to_team ? 'ok' : ''}>{inr(o.escrow_locked)} in escrow now{o.paid_to_team ? ` · ${inr(o.paid_to_team)} paid to teams so far` : ''}</Pill>
            <Pill tone={o.ledger_ok ? 'ok' : 'bad'}>{o.ledger_ok ? 'Record intact' : 'Record broken'}</Pill>
            {o.kill_fee_pct > 0 && <Pill>{o.kill_fee_pct}% kill fee if cancelled</Pill>}
          </div>
          {o.warnings.map(w => <div key={w} style={{ marginTop: 6 }}>{w}</div>)}
        </Alert>
      </div>)
  return (
    <div className={compact ? 'stack' : 'card stack'} style={{ gap: 10 }}>
      {!compact && <><h3><BadgeCheck size={16} />Is this offer real? <small>check before you join or send documents</small></h3>
        <div className="row" style={{ gap: 8 }}>
          <input className="input" style={{ flex: 1 }} aria-label="Project number or invite link" placeholder="Project number, project link or invite link" value={q}
            onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') look(q) }} />
          <Btn icon={Search} busy={busy} disabled={!q.trim()} onClick={() => look(q)}>Check offer</Btn>
        </div>
        {demo && <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <span className="small muted">Try (demo):</span>
          {[['1', 'Funded project 1'], ['3', 'Project 3 (paid out)'], ['4242', 'A fake project number']].map(([v, l]) =>
            <Btn key={v} kind="small" busy={busy} onClick={() => { setQ(v); look(v) }}>{l}</Btn>)}
        </div>}</>}
      {result}
      <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
        {(o?.rules?.length ? o.rules : ['ResearchVault never asks students or experts to pay a fee, deposit or \'training charge\' to join.',
          'Payment comes only from escrow locked by the sponsor before a sprint starts.']).map(r => <li key={r}>{r}</li>)}
      </ul>
    </div>
  )
}
