import React from 'react'
import { LogIn, Vault } from 'lucide-react'
import { Btn } from '../ui.jsx'
import { go } from '../App.jsx'

export default function LoggedOut() {
  return (
    <div className="out">
      <div className="card">
        <span className="brand-mark" style={{ background: 'var(--navy)', width: 44, height: 44 }}><Vault size={22} /></span>
        <h1 className="serif" style={{ fontSize: 26 }}>You have been logged out</h1>
        <p className="muted" style={{ margin: 0 }}>Your session token was removed from this browser. Nothing you did is lost: every action is already recorded in the ledger.</p>
        <Btn kind="primary" icon={LogIn} onClick={() => go('login')}>Log in again</Btn>
      </div>
    </div>
  )
}
