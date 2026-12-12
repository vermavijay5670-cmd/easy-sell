import { supabase } from './supabase'

// Delivery agents are not Supabase Auth users. Admin gives them a User ID + password; logging in returns
// a random session token that is kept here and sent with every call (the database checks it).
const KEY = 'delivery_session'

export const getToken = () => {
  try { return localStorage.getItem(KEY) || '' } catch { return '' }
}
export const setToken = (token) => {
  try {
    if (token) localStorage.setItem(KEY, token)
    else localStorage.removeItem(KEY)
  } catch { /* private mode: the session just won't be remembered */ }
}

// the database says this when the token is unknown, expired or the account was switched off
export const isSessionError = (err) => /session expired/i.test(err?.message || '')

export async function agentRpc(fn, args = {}) {
  const { data, error } = await supabase.rpc(fn, { p_token: getToken(), ...args })
  if (error) throw error
  return data
}

export const shortId = (id) => String(id).slice(0, 8).toUpperCase()

export const mapsUrl = (o) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([o.address, o.landmark, o.city, o.pincode].filter(Boolean).join(', '))}`

// 8 characters without look-alikes (no 0/O, 1/l/I) so a password read out over the phone is not misheard
const PASSWORD_CHARS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function generatePassword(length = 8) {
  const out = []
  const buf = new Uint32Array(length)
  ;(globalThis.crypto || window.crypto).getRandomValues(buf)
  for (const n of buf) out.push(PASSWORD_CHARS[n % PASSWORD_CHARS.length])
  return out.join('')
}

export const formatDateTime = (value) =>
  value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : ''
