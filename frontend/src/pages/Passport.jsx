import React, { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { ShieldCheck, ShieldAlert, ExternalLink, GraduationCap, ArrowRight, Ban, Wifi, QrCode } from 'lucide-react'
import { api, inr, publicBase, isPaid, MODEL_NAME, download } from '../api.js'
import { useApp, Pill, AiLabel, Locked, Btn } from '../ui.jsx'
import { go } from '../App.jsx'
import { LevelBar, StatusPill, WhatIsCredit } from './Credits.jsx'

// Where a scanned QR code should go: an address the phone can actually reach.
function useBase() {
  const [b, setB] = useState(null)
  useEffect(() => { publicBase().then(setB) }, [])
  return b
}

function ScanNote({ base }) {
  if (!base) return null
  if (base.how === 'local') return <span className="small" style={{ color: 'var(--bad)', maxWidth: 220, textAlign: 'center' }}>Could not find this computer's Wi-Fi address. Open the app with its network address or set PUBLIC_URL.</span>
  if (base.how === 'wifi') return <span className="small muted row" style={{ gap: 4, maxWidth: 220, textAlign: 'center' }}><Wifi size={12} />Phone must be on the same Wi-Fi</span>
  return null
}

export default function Passport({ uid }) {
  const { tick, toast } = useApp()
  const base = useBase()
  const [d, setD] = useState(null)
  useEffect(() => { api(`/passport/${uid}`).then(setD).catch(e => toast(e.message, true)) }, [uid, tick, toast])
  if (!d) return <p className="muted">Loading…</p>
  const rep = d.reputation
  const cr = d.credit
  return (
    <>
      <div className="page-head">
        <div><div className="eyebrow">Research Passport</div><h1>{d.user.name}</h1>
          <p className="sub" style={{ margin: '4px 0 0' }}>{d.user.org} · {d.user.skills.join(', ')}</p></div>
      </div>
      <div className="grid g2">
        <div className="card stack">
          <h3>Research reputation <small>built only from ledger-backed, accepted work</small></h3>
          {rep ? (
            <>
              <div className="row" style={{ alignItems: 'flex-end', gap: 14 }}><span className="score">{rep.total}</span><span className="muted">/ 100</span></div>
              {rep.parts.map(x => (
                <div key={x.label} className="stack" style={{ gap: 4 }}>
                  <div className="row between small"><span>{x.label}</span><span className="mono">{x.points} / {x.max}</span></div>
                  <div className="meter"><i style={{ width: (100 * x.points / x.max) + '%' }} /></div>
                </div>))}
              <span className="small muted">Reviewers never see this score, so it cannot bias blind review. Matching uses it only to break ties.</span>
            </>
          ) : <div className="stack"><Pill tone="ok">New</Pill><span className="muted">No accepted work yet. New members are matched on skills alone, never shown as zero.</span></div>}
        </div>
        <div className="card stack">
          <h3>How verification works</h3>
          <span>Each credential is issued at a Fair Swap and points to a ledger entry. Its QR code opens a public page that re-checks the ledger, so a recruiter or college can verify it without an account.</span>
          <span className="small muted">If the ledger is tampered with, every credential from that project shows as not verified until it is restored.</span>
        </div>
      </div>
      {cr && <PassportCredit cr={cr} uid={d.user.id} name={d.user.name} base={base} />}
      {d.credentials.length === 0 ? <Locked title="No credentials yet">Credentials are issued when a sprint passes the Fair Swap.</Locked> : d.credentials.map(c => {
        const url = `${base ? base.url : window.location.origin + window.location.pathname}#/verify/${c.cred_hash}`
        return (
          <div key={c.id} className="card passport">
            <div className="stack">
              <div className="row">{c.verified ? <Pill tone="ok" icon={ShieldCheck}>Verified against the ledger</Pill> : <Pill tone="bad" icon={ShieldAlert}>Not verified: {c.message}</Pill>}
                <Pill tone={isPaid(c.model) ? 'gold' : 'violet'}>{isPaid(c.model) ? `Paid ${inr(c.paid)}` : `Unpaid · ${(MODEL_NAME[c.model] || '').toLowerCase()}`}</Pill></div>
              <h2 className="serif" style={{ fontSize: 20 }}>{c.title}</h2>
              <dl className="stack small" style={{ margin: 0, gap: 4 }}>
                <div><span className="muted">Role: </span>{c.role}</div>
                <div><span className="muted">Contribution: </span>{c.contribution}</div>
                <div><span className="muted">Reviewed by: </span>{c.reviewer}</div>
                <div><span className="muted">Issued: </span>{c.issued_at}{c.ledger_seq ? ` · ledger entry #${c.ledger_seq}` : ''}</div>
              </dl>
              <AiLabel human={100 - (c.ai_share || 0)} ai={c.ai_share || 0} />
              {c.credit && <div className="row"><span className="cred-credit"><GraduationCap size={13} />+{c.credit.points} Research Credits</span>
                <StatusPill status={c.verified ? c.credit.status : 'paused'} /><span className="seq-chip">Ledger #{c.credit.ledger_seq}</span>
                {c.credit.revoked > 0 && <Pill icon={Ban}>{c.credit.revoked} revoked after review</Pill>}</div>}
              <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
                <a className="row small" href={url} target="_blank" rel="noreferrer"><ExternalLink size={13} />Open public verification page</a>
                <button type="button" className="btn ghost small" onClick={() => download(`/credentials/${c.cred_hash}/vc`, `credential-${c.cred_hash.slice(0, 12)}.jwt`)}>Download verifiable credential (W3C)</button>
              </div>
            </div>
            <div className="stack" style={{ alignItems: 'center', gap: 6 }}>
              <div className="qr" data-qr={url}>{base ? <QRCodeSVG value={url} size={136} marginSize={2} /> : <div style={{ width: 136, height: 136 }} />}</div>
              <span className="small muted">Scan: this credential and all their work</span>
              <ScanNote base={base} />
            </div>
          </div>)
      })}
    </>
  )
}

function PassportCredit({ cr, uid, name, base }) {
  const { user } = useApp()
  const url = `${base ? base.url : window.location.origin + window.location.pathname}#/verify/profile/${uid}`
  return (
    <div className="grid g2">
      <div className="card stack">
        <h3><GraduationCap size={16} color="var(--gold)" />Verified Research Credit <WhatIsCredit /></h3>
        <div className="pass-credit">
          <div><span className="score">{cr.verified}</span><div className="small muted">credits</div></div>
          <LevelBar level={cr.level} points={cr.verified} />
        </div>
        {cr.paused > 0 && <Pill tone="bad" icon={ShieldAlert}>Verification paused for {cr.paused} credits: a project ledger failed its check</Pill>}
        <div className="row small muted" style={{ gap: 14 }}><span>{cr.counts.contributions} verified contribution{cr.counts.contributions === 1 ? '' : 's'}</span><span>{cr.counts.milestones} accepted sprint{cr.counts.milestones === 1 ? '' : 's'}</span><span>{cr.counts.projects_completed} project{cr.counts.projects_completed === 1 ? '' : 's'} completed</span></div>
        {user && user.id === uid && <div><Btn kind="small" onClick={() => go('credits')}>Credit details<ArrowRight size={14} /></Btn></div>}
      </div>
      <div className="card passport" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
        <div className="stack">
          <h3 style={{ margin: 0 }} className="row"><QrCode size={16} />Scan to see {name}'s contributions</h3>
          <span className="small">Opens a public page, no login, listing every accepted contribution in every project {name} worked on: sprint, Human/AI share, credit and ledger entry, re-checked against the ledger. The work itself and confidential briefs are never shown.</span>
          <a className="row small" href={url} target="_blank" rel="noreferrer"><ExternalLink size={13} />Open the page</a>
          <span className="mono small muted" style={{ wordBreak: 'break-all' }}>{url}</span>
        </div>
        <div className="stack" style={{ alignItems: 'center', gap: 6 }}>
          <div className="qr" data-qr={url}>{base ? <QRCodeSVG value={url} size={136} marginSize={2} /> : <div style={{ width: 136, height: 136 }} />}</div>
          <ScanNote base={base} />
        </div>
      </div>
      <div className="card stack" style={{ gridColumn: '1 / -1' }}>
        <h3>Credit history <small>every award and correction, newest first</small></h3>
        {!cr.history.length ? <span className="muted small">No credit yet. Credit is earned when work is accepted at a Fair Swap.</span> : cr.history.map(h => (
          <div key={h.id} className="hist">
            <span className={'credit-pts ' + h.status}>+{h.points}</span>
            <div style={{ minWidth: 0 }}><b className="small">{h.reason}</b><div className="small muted">{h.project.slice(0, 64)} · {h.role} · {h.date.slice(0, 10)}</div></div>
            <div className="row"><StatusPill status={h.status} /><span className="seq-chip">#{h.ledger_seq}</span></div>
          </div>))}
      </div>
    </div>
  )
}
