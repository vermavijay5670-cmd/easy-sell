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

/* ───────────────────────── Aadhaar helpers ───────────────────────── */
const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1], [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
]
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
]

// digits only, at most 12
export const cleanAadhaar = (value) => String(value || '').replace(/\D/g, '').slice(0, 12)

// "234567890124" -> "2345 6789 0124" (typing-friendly: works on partial numbers too)
export const formatAadhaar = (value) => cleanAadhaar(value).replace(/(\d{4})(?=\d)/g, '$1 ')

// 12 digits, not starting with 0 or 1, and the Verhoeff check digit matches (catches a mistyped digit)
export function isValidAadhaar(value) {
  const n = cleanAadhaar(value)
  if (!/^[2-9]\d{11}$/.test(n)) return false
  let c = 0
  ;[...n].reverse().forEach((ch, i) => { c = VERHOEFF_D[c][VERHOEFF_P[i % 8][Number(ch)]] })
  return c === 0
}

export const maskAadhaar = (last4) => (last4 ? `XXXX XXXX ${last4}` : '')

// Turns a photo from the phone camera or gallery into a small JPEG (data URL) so it uploads quickly and stays
// well under the database limit: longest side 1400 px, quality lowered step by step until it is small enough.
const MAX_IMAGE_CHARS = 450000
export async function fileToJpegDataUrl(file) {
  if (!file || !/^image\//.test(file.type || '')) throw new Error('Please choose a photo (JPG or PNG)')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('This photo could not be opened. Please try another one.'))
      el.src = url
    })
    let scale = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight))
    for (let attempt = 0; attempt < 6; attempt++) {
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#fff' // a PNG with transparency would turn black in a JPEG
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      for (const quality of [0.8, 0.65, 0.5]) {
        const dataUrl = canvas.toDataURL('image/jpeg', quality)
        if (dataUrl.length <= MAX_IMAGE_CHARS) return dataUrl
      }
      scale *= 0.75
    }
    throw new Error('This photo is too large. Please take it again from a little further away.')
  } finally {
    URL.revokeObjectURL(url)
  }
}
