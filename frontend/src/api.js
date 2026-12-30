// Small wrapper around fetch. The login lives in an HttpOnly cookie that page scripts cannot read, so a
// script injected into the page cannot steal it. Requests that change something also send the CSRF token
// from the readable rv_csrf cookie; another website cannot read it, so it cannot forge those requests.
try { localStorage.removeItem('rv_token') } catch { /* private window */ } // tokens from older versions

function csrf() {
  return decodeURIComponent((document.cookie.match(/(?:^|;\s*)rv_csrf=([^;]+)/) || [])[1] || '')
}

function headers(json = true) {
  return { ...(json ? { 'Content-Type': 'application/json' } : {}), 'X-RV-Client': 'web', 'X-CSRF-Token': csrf() }
}

export async function logoutSession() {
  try { await fetch('/api/logout', { method: 'POST', headers: headers(), credentials: 'same-origin' }) } catch { /* offline */ }
}

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: headers(),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  let data = {}
  try { data = await res.json() } catch { /* empty body */ }
  if (!res.ok) {
    const d = data.detail
    const msg = Array.isArray(d) ? d.map(x => x.msg).join('; ') : (d && typeof d === 'object' ? d.message : d) || `Request failed (${res.status})`
    const err = new Error(msg)
    err.status = res.status
    if (d && typeof d === 'object' && !Array.isArray(d)) err.data = d
    throw err
  }
  return data
}

export const inr = n => '₹' + Math.round(n || 0).toLocaleString('en-IN')

// Base address for QR codes. "localhost" on a phone means the phone itself, so when the app is opened
// as localhost we swap in this computer's Wi-Fi address (or PUBLIC_URL from backend/.env, e.g. a tunnel).
let basePromise = null
export function publicBase() {
  const here = window.location.origin + window.location.pathname.replace(/index\.html$/, '')
  const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(window.location.hostname)
  if (!basePromise) {
    basePromise = api('/network').then(n => {
      if (n.public_url) return { url: n.public_url + '/', reachable: true, how: 'public' }
      if (local && n.lan_ip) return { url: `${window.location.protocol}//${n.lan_ip}:${window.location.port || 80}${window.location.pathname}`, reachable: true, how: 'wifi' }
      return { url: here, reachable: !local, how: local ? 'local' : 'same' }
    }).catch(() => ({ url: here, reachable: !local, how: local ? 'local' : 'same' }))
  }
  return basePromise
}

// Engagement models. Only funded and stipend projects pay; the others must never imply payment.
export const isPaid = m => m === 'funded' || m === 'stipend'
export const MODEL_NAME = { funded: 'Funded', stipend: 'Stipend / honorarium', knowledge: 'Knowledge-sharing', institutional: 'Institutional credit' }

// Conflicts of interest are typed one per line: "Organisation: reason".
export const parseCoi = text => (text || '').split('\n').map(l => l.trim()).filter(Boolean)
  .map(l => { const i = l.search(/[:—-]/); return i > 0 ? { org: l.slice(0, i).trim(), reason: l.slice(i + 1).trim() } : { org: l, reason: '' } })
export const coiText = list => (list || []).map(c => `${c.org}: ${c.reason}`).join('\n')

// Downloads a protected file (watermarked per viewer) and saves it.
export async function download(path, fallback = 'download') {
  const res = await fetch('/api' + path, { headers: headers(false), credentials: 'same-origin' })
  if (!res.ok) {
    let msg = `Download failed (${res.status})`
    try { msg = (await res.json()).detail || msg } catch { /* not JSON */ }
    throw new Error(msg)
  }
  const blob = await res.blob()
  const name = (res.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/)?.[1] || fallback
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return { name, copyId: res.headers.get('X-Copy-Id') }
}
