import React, { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useApp } from '../ui.jsx'
import LedgerView from './project/LedgerView.jsx'

export default function LedgerPage() {
  const { user, tick, toast } = useApp()
  const [projects, setProjects] = useState([])
  const [pid, setPid] = useState(1)
  useEffect(() => { api('/projects').then(setProjects).catch(e => toast(e.message, true)) }, [tick, toast])
  return (
    <>
      <div className="page-head">
        <div><div className="eyebrow">Audit</div><h1>Ledger audit</h1>
          <p className="sub" style={{ margin: '4px 0 0' }}>Every contribution, AI action, acceptance, review, payment and dispute is an entry in a hash chain. Anyone can verify it; nobody can edit it without being caught.</p></div>
        <div className="field" style={{ minWidth: 280 }}>
          <label htmlFor="lp">Chain</label>
          <select id="lp" className="input" value={pid} onChange={e => setPid(Number(e.target.value))}>
            {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
            <option value={0}>Platform: identity verification</option>
          </select>
        </div>
      </div>
      <LedgerView projectId={pid} canTamper={user.role === 'admin' && pid !== 0} />
    </>
  )
}
