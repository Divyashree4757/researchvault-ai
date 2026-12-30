import React, { useEffect, useState } from 'react'
import { ShieldCheck, ShieldAlert, RefreshCw, Pencil, Undo2, Lock, Eye, EyeOff, FilePlus2, KeyRound, Download } from 'lucide-react'
import { api, download } from '../../api.js'
import { useApp, Btn, Pill, useAction, Alert } from '../../ui.jsx'

export default function LedgerView({ projectId, canTamper, canAccess }) {
  const { tick, toast } = useApp()
  const [run, busy] = useAction()
  const [data, setData] = useState(null)
  const [newest, setNewest] = useState(true)
  const load = () => api(`/projects/${projectId}/ledger`).then(setData).catch(e => toast(e.message, true))
  useEffect(() => { load() }, [projectId, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!data) return <p className="muted">Loading…</p>
  const v = data.verify
  const broken = v.ok ? 0 : v.broken_at
  const list = newest ? data.entries.slice().reverse() : data.entries
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="card stack">
        <div className="row between">
          <div><h3 style={{ margin: 0 }} className="row">{v.ok ? <ShieldCheck size={17} color="var(--ok)" /> : <ShieldAlert size={17} color="var(--bad)" />}Tamper-evident ledger</h3>
            <span className="small muted">Append-only SHA-256 hash chain. Each entry stores the previous entry's hash and is signed with Ed25519 (elliptic-curve). There is no edit or delete route.</span></div>
          <div className="row">
            <Btn icon={RefreshCw} busy={busy} onClick={async () => { try { const r = await api(`/projects/${projectId}/ledger/verify`); await load(); toast(r.ok ? `Chain verified. ${r.message}` : `Integrity check failed at entry #${r.broken_at}`, !r.ok) } catch (e) { toast(e.message, true) } }}>Verify chain</Btn>
            {canTamper && (broken
              ? <Btn kind="primary" icon={Undo2} busy={busy} onClick={() => run(() => api('/demo/restore', { method: 'POST', body: { project_id: projectId } }), 'Original entry restored. The chain verifies again.')}>Restore original entry</Btn>
              : <>
                <Btn kind="danger" icon={Pencil} busy={busy} onClick={() => run(() => api('/demo/tamper', { method: 'POST', body: { project_id: projectId } }), r => `Entry #${r.edited_seq} edited directly in the database. Verify now fails.`)}>Demo: edit an old entry in the database</Btn>
                <Btn kind="danger" icon={Pencil} busy={busy} onClick={() => run(() => api('/demo/tamper', { method: 'POST', body: { project_id: projectId, mode: 'rehash' } }), r => `Entry #${r.edited_seq} edited and every later hash recomputed. The signatures still catch it.`)}>Demo: edit and re-hash the chain</Btn>
              </>)}
          </div>
        </div>
        {v.ok
          ? <Alert tone="ok" icon={ShieldCheck} title="Chain intact">{v.message}</Alert>
          : <Alert tone="bad" icon={ShieldAlert} title={`Integrity check failed at entry #${broken}`}>{v.message} Payouts and credentials for this project are frozen until it is restored or corrected by a new entry.</Alert>}
        {data.public_key && <div className="row between small" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span className="row" title={data.public_key.public_key_hex}><KeyRound size={14} />Signed with <b>Ed25519</b> · public key <span className="mono">{data.public_key.fingerprint}</span> · anyone can check the signatures with it, without trusting this server</span>
          <span className="row">
            <a className="btn small" href="/api/ledger/public-key" target="_blank" rel="noreferrer">Public key</a>
            {canAccess && <Btn kind="small" icon={Download} onClick={() => download(`/projects/${projectId}/ledger/export`, `ledger_project_${projectId}.json`).catch(e => toast(e.message, true))}>Export signed chain</Btn>}
          </span></div>}
      </div>
      {canTamper && <Correction projectId={projectId} run={run} busy={busy} />}
      {canAccess && <AccessLog projectId={projectId} />}
      <div className="row between"><span className="small muted">{data.entries.length} entries{data.entries.some(e => e.sealed) ? ' · some sealed: visible to project members only' : ''}</span>
        <Btn kind="small" onClick={() => setNewest(!newest)}>{newest ? 'Show oldest first' : 'Show newest first'}</Btn></div>
      <div className="chain">
        {list.map((e, i) => {
          const bad = broken && e.seq === broken
          const after = broken && e.seq > broken
          return (
            <React.Fragment key={e.seq}>
              {i > 0 && <div className={'link' + (bad || after ? ' bad' : '')} />}
              <div className={'ent' + (e.sealed ? ' sealed' : '') + (bad ? ' broken' : '') + (after ? ' after' : '')}>
                <span className="seq">#{e.seq}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="meta"><span className="ty">{e.type}</span><span className="small muted">{e.ts}</span></div>
                  {e.sealed ? <span className="row small"><Lock size={12} />Sealed entry: project members only</span> : (
                    <>
                      <div>{e.text}</div>
                      <div className="small muted">By {e.actor}{e.on_behalf_of ? <> · <Pill tone="violet">AI action, owner: {e.on_behalf_of}</Pill></> : null}</div>
                    </>)}
                  <div className="hs">prev {e.prev_hash.slice(0, 14)}… → hash {e.hash.slice(0, 14)}…{bad ? (v.reason === 'signature' ? '  · signature invalid' : '  ≠ recomputed hash') : ''}{e.sig ? `  · ${e.sig_alg === 'ed25519' ? 'Ed25519' : 'HMAC'} sig ${e.sig.slice(0, 10)}…` : ''}</div>
                </div>
              </div>
            </React.Fragment>
          )
        })}
      </div>
    </div>
  )
}

// Corrections are new signed entries pointing at the entry they correct. Old entries are never edited.
function Correction({ projectId, run, busy }) {
  const [ref, setRef] = useState('')
  const [reason, setReason] = useState('')
  return (
    <div className="card stack">
      <h3><FilePlus2 size={16} />Add a correction entry <small>admin · the original entry is never changed</small></h3>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div className="field" style={{ width: 120 }}><label htmlFor="cor-ref">Entry #</label><input id="cor-ref" className="input" type="number" min="1" value={ref} onChange={e => setRef(e.target.value)} /></div>
        <div className="field" style={{ flex: 1, minWidth: 220 }}><label htmlFor="cor-why">What is wrong and what is right</label><input id="cor-why" className="input" value={reason} onChange={e => setReason(e.target.value)} /></div>
        <Btn kind="primary" busy={busy} disabled={!ref || !reason.trim()} onClick={() => run(() => api(`/projects/${projectId}/ledger/correction`, { method: 'POST', body: { ref_seq: Number(ref), reason } }),
          r => `Correction recorded as entry #${r.seq}`, () => { setRef(''); setReason('') })}>Record correction</Btn>
      </div>
    </div>
  )
}

// Who opened protected material, and who was refused. Kept outside the ledger so page views do not flood it.
function AccessLog({ projectId }) {
  const { tick } = useApp()
  const [rows, setRows] = useState(null)
  const [open, setOpen] = useState(false)
  useEffect(() => { if (open) api(`/projects/${projectId}/access-log`).then(setRows).catch(() => setRows([])) }, [open, projectId, tick])
  return (
    <div className="card stack">
      <div className="row between"><h3 style={{ margin: 0 }}><Eye size={16} />Access log <small>every view of the brief, workspace and dataset, allowed or refused</small></h3>
        <Btn kind="small" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</Btn></div>
      {open && (!rows ? <p className="muted small">Loading…</p> : !rows.length ? <p className="muted small" style={{ margin: 0 }}>No access recorded yet.</p> : (
        <div className="tbl"><table><thead><tr><th>When</th><th>Who</th><th>What</th><th>Result</th></tr></thead><tbody>
          {rows.map(a => <tr key={a.id}><td className="small mono">{a.ts}</td><td>{a.name}<div className="small muted" style={{ textTransform: 'capitalize' }}>{a.role}</div></td><td>{a.resource}</td>
            <td>{a.allowed ? <Pill tone="ok" icon={Eye}>Allowed</Pill> : <Pill tone="bad" icon={EyeOff}>Refused</Pill>}{a.reason && <div className="small muted">{a.reason}</div>}</td></tr>)}
        </tbody></table></div>))}
    </div>
  )
}
