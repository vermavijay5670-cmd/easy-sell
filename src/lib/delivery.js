import { supabase } from './supabase'
import { parseLandmark, pinDirectionsLink } from './landmark'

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

// Directions to an order: the exact pin the customer chose on the map when there is one, otherwise a search for the address
export const mapsUrl = (o) => {
  const { text, pin } = parseLandmark(o.landmark)
  if (pin) return pinDirectionsLink(pin)
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([o.address, text, o.city, o.pincode].filter(Boolean).join(', '))}`
}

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

/* ───────────────────────── Aadhaar photos: private storage ─────────────────────────
   The two card photos are never kept in the database. They go to the private bucket "delivery-kyc"
   (no public links). An agent uploads with a one-time ticket; the admin opens a photo through a link that
   stops working after about a minute. Only the LAST 4 DIGITS of the number are ever sent to the server. */
export const KYC_BUCKET = 'delivery-kyc'
const SIGNED_URL_SECONDS = 60

// the only part of the Aadhaar number that leaves the phone
export const lastFour = (value) => cleanAadhaar(value).slice(-4)

// "data:image/jpeg;base64,...." -> a JPEG file to upload
export function dataUrlToBlob(dataUrl) {
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '')
  if (!match) throw new Error('This photo could not be used. Please take it again.')
  const bytes = Uint8Array.from(atob(match[1]), c => c.charCodeAt(0))
  return new Blob([bytes], { type: 'image/jpeg' })
}

const randomHex = (bytes = 16) => {
  const buf = new Uint8Array(bytes)
  ;(globalThis.crypto || window.crypto).getRandomValues(buf)
  return Array.from(buf, b => b.toString(16).padStart(2, '0')).join('')
}

// Agent: asks for a one-time ticket, then uploads the photos that were given. Returns the file names to save
// with the profile ({ front, back }, null where no new photo was given).
export async function uploadKycPhotos({ front = null, back = null }) {
  const { agent_id: agentId, ticket } = await agentRpc('delivery_kyc_ticket')
  const saved = { front: null, back: null }
  for (const [side, dataUrl] of [['front', front], ['back', back]]) {
    if (!dataUrl) continue
    const path = `${agentId}/${ticket}-${side}.jpg`
    const { error } = await supabase.storage.from(KYC_BUCKET).upload(path, dataUrlToBlob(dataUrl), { contentType: 'image/jpeg', upsert: false })
    if (error) throw new Error('The photo could not be uploaded. Please check your internet and try again.')
    saved[side] = path
  }
  return saved
}

// Admin: short-lived links for the photos that are in storage -> { front, back }
export async function kycPhotoUrls({ front_path: front, back_path: back }) {
  const paths = [front, back].filter(Boolean)
  const urls = { front: '', back: '' }
  if (!paths.length) return urls
  const { data, error } = await supabase.storage.from(KYC_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS)
  if (error) throw error
  for (const item of data || []) {
    if (item.path === front) urls.front = item.signedUrl || ''
    if (item.path === back) urls.back = item.signedUrl || ''
  }
  return urls
}

// Admin: a fresh link that makes the browser save the photo as a file
export async function kycDownloadUrl(path, filename) {
  const { data, error } = await supabase.storage.from(KYC_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS, { download: filename })
  if (error) throw error
  return data.signedUrl
}

// Admin: deletes files from the bucket (used for leftovers and when the details are erased)
export async function removeKycFiles(paths) {
  if (!paths?.length) return
  const { error } = await supabase.storage.from(KYC_BUCKET).remove(paths)
  if (error) throw error
}

// Admin: deletes every photo in an agent's folder
export async function removeAgentKycFiles(agentId) {
  const { data, error } = await supabase.storage.from(KYC_BUCKET).list(agentId, { limit: 1000 })
  if (error) throw error
  await removeKycFiles((data || []).filter(f => f.name).map(f => `${agentId}/${f.name}`))
}

// Admin: photos saved by an older version are still in the database as text. Uploads them to the private bucket
// and returns their new file names ({ front, back }, null for a side that is not in the database).
export async function moveLegacyKycPhotos(agentId, { front_image: front, back_image: back }) {
  const moved = { front: null, back: null }
  for (const [side, dataUrl] of [['front', front], ['back', back]]) {
    if (!dataUrl) continue
    const path = `${agentId}/${randomHex()}-${side}.jpg`
    const { error } = await supabase.storage.from(KYC_BUCKET).upload(path, dataUrlToBlob(dataUrl), { contentType: 'image/jpeg', upsert: false })
    if (error) throw new Error('A photo could not be moved to storage. Please try again.')
    moved[side] = path
  }
  return moved
}
