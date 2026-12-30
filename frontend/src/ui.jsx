import React, { createContext, useCallback, useContext, useState } from 'react'
import { CheckCircle2, AlertTriangle, Lock } from 'lucide-react'

export const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

export function useToasts() {
  const [toasts, setToasts] = useState([])
  const push = useCallback((text, bad = false) => {
    const id = Math.random()
    setToasts(t => [...t, { id, text, bad }])
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), bad ? 6000 : text.length > 90 ? 7500 : 3800)
  }, [])
  const view = (
    <div className="toasts" aria-live="polite">
      {toasts.map(t => (
        <div key={t.id} className={'toast' + (t.bad ? ' bad' : '')}>
          {t.bad ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}<span>{t.text}</span>
        </div>
      ))}
    </div>
  )
  return [push, view]
}

export function Pill({ tone = '', children, icon: Icon }) {
  return <span className={'pill ' + tone}>{Icon && <Icon size={12} />}{children}</span>
}

export function Btn({ kind = '', icon: Icon, as, children, busy, disabled, ...rest }) {
  // disabled is taken out of rest so a caller's disabled={false} can never re-enable a busy button (double submits).
  return (
    <button className={'btn ' + kind} {...rest} disabled={!!(busy || disabled)} aria-busy={busy || undefined}>
      {Icon && <Icon size={15} />}{children}{as && <span className="as">as {as}</span>}
    </button>
  )
}

export function Locked({ title, children }) {
  return <div className="locked"><Lock size={20} /><b>{title}</b><span>{children}</span></div>
}

export function Alert({ tone = 'info', icon: Icon, title, children }) {
  return <div className={'alert ' + tone}>{Icon && <Icon size={17} />}<div>{title && <b>{title}</b>}{children}</div></div>
}

export function AiLabel({ human, ai }) {
  return (
    <div className="ailabel" title="AI Contribution Label">
      <div className="bar"><i style={{ width: human + '%' }} /><i style={{ width: ai + '%' }} /></div>
      <span className="small muted">Human {human}% · AI {ai}%</span>
    </div>
  )
}

export function Avatar({ name, role }) {
  const initials = (name || '?').replace(/^(Dr\.|Prof\.)\s*/, '').split(' ').map(w => w[0]).slice(0, 2).join('')
  return <span className={'avatar ' + role}>{initials}</span>
}

// Runs an API action with a busy flag, a success toast and an error toast.
export function useAction() {
  const { toast, refresh } = useApp()
  const [busy, setBusy] = useState(false)
  const run = useCallback(async (fn, okText, after) => {
    setBusy(true)
    try {
      const r = await fn()
      if (okText) toast(typeof okText === 'function' ? okText(r) : okText)
      if (after) after(r)
      refresh()
      return r
    } catch (e) {
      toast(e.message, true)
    } finally {
      setBusy(false)
    }
  }, [toast, refresh])
  return [run, busy]
}

// "Why?" button: shows the evidence behind a number or decision.
export function Why({ title, lines }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="why-btn" aria-expanded={open} onClick={e => { e.stopPropagation(); setOpen(!open) }}>Why?</button>
      {open && <div className="why-box"><b>{title}</b>{lines.filter(Boolean).map((l, i) => <div key={i} className={'why-line ' + (l[0] || '')}>{l[1]}</div>)}</div>}
    </>
  )
}
