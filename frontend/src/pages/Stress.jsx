import React, { useState } from 'react'
import { ShieldCheck, ShieldAlert, AlertTriangle, Play, PlayCircle, FlaskConical } from 'lucide-react'
import { api } from '../api.js'
import { useApp, Btn, Alert } from '../ui.jsx'

// Every button runs the REAL backend check against a clearly labelled synthetic sandbox project,
// so visitors can attack the platform without disturbing the live demo projects.
const TESTS = [
  ['prompt_injection', 'Test prompt injection', 'A file tells the agent to email the dataset.'],
  ['cross_project', 'Test cross-project access', "An agent on the sandbox asks for RV-001's workspace."],
  ['ai_detection', 'Test AI-content detection', 'Polished AI-style text declared as "no AI".'],
  ['plagiarism', 'Test plagiarism', 'A copied published paragraph is submitted.'],
  ['watermark', 'Test watermark / leak trace', 'A downloaded CSV leaks with its header removed.'],
  ['anti_collusion', 'Test anti-collusion', 'Two members with synchronised, near-identical work and max scores.'],
  ['agent_collaboration', 'Test agent collaboration', 'Researcher → Builder → Reviewer with human approval gates.'],
  ['charter_change', 'Test charter change', 'The sponsor cuts payment from ₹30,000 to ₹0.'],
  ['ledger_tamper', 'Test ledger tampering', 'An attacker edits an old entry and re-hashes the chain.'],
  ['review_checks', 'Test review checks', 'An expert gives 90% to a student who did no work and shares their organisation.'],
]
const ICON = { ok: ShieldCheck, warn: AlertTriangle, bad: ShieldAlert }

export default function Stress() {
  const { user, toast, refresh } = useApp()
  const [res, setRes] = useState({})
  const [busy, setBusy] = useState('')
  if (user.role !== 'admin') return <Alert tone="warn" title="The stress test is run from the admin account (log in as Platform Admin)." />
  const runTest = async k => {
    setBusy(k)
    try { const r = await api(`/stress/${k}`, { method: 'POST' }); setRes(x => ({ ...x, [k]: r })); refresh() }
    catch (e) { toast(e.message, true) } finally { setBusy('') }
  }
  const runAll = async () => { for (const [k] of TESTS) await runTest(k) }
  return (
    <>
      <div className="page-head">
        <div><div className="eyebrow row" style={{ gap: 6 }}><FlaskConical size={14} />Demo centre</div><h1>Trust & AI stress test</h1>
          <p className="sub" style={{ margin: '4px 0 0' }}>Each button runs the real backend check, not an animation, on a synthetic sandbox project (RV sandbox). Results show the evidence and the ledger entries written.</p></div>
        <Btn kind="gold" icon={PlayCircle} busy={!!busy} onClick={runAll}>Run all nine</Btn>
      </div>
      <div className="stress-grid">
        {TESTS.map(([k, label, what]) => {
          const r = res[k]
          const Icon = r ? ICON[r.tone] || ShieldCheck : Play
          return (
            <div key={k} className={'card stack stress ' + (r ? r.tone : '')}>
              <div className="row between" style={{ alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0 }}><b>{label.replace('Test ', '').replace(/^./, ch => ch.toUpperCase())}</b><div className="small muted">{what}</div></div>
                <Btn kind="small" icon={Play} busy={busy === k} onClick={() => runTest(k)}>{r ? 'Run again' : 'Run'}</Btn>
              </div>
              {r && (
                <div className="stack" style={{ gap: 6 }}>
                  {r.input && <div className="small"><span className="eyebrow">Input</span><div className="mono small" style={{ whiteSpace: 'pre-wrap' }}>{r.input}</div></div>}
                  <div className={'stress-result ' + r.tone}><Icon size={18} />{r.result}</div>
                  <div className="small">{r.reason}</div>
                  <ul className="stress-ev">{r.evidence.map((e, i) => <li key={i}>{e}</li>)}</ul>
                  <div className="row small muted" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <span>Project: {r.project}</span>{r.agent && <span>Agent: {r.agent}</span>}
                    {r.ledger.length > 0 && <span className="row" style={{ gap: 4 }}>Ledger:{r.ledger.map(s => <span key={s} className="seq-chip">#{s}</span>)}</span>}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
      <p className="small muted">What is real: the access gate, injection detection, similarity, AI-content heuristic, watermark fingerprints, collusion scoring, approval-gated handoffs, charter versioning and signature checks all run in the backend. What is synthetic: the sandbox project, its four accounts and the history the collusion test adds to it.</p>
    </>
  )
}
