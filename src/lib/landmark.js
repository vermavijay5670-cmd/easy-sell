// A landmark is text ("Near Gandhi Chowk") and, when the customer picked it on the map, an exact pin.
// Both live in the one `landmark` text field of the order and the profile (150 characters at most):
//     Near Gandhi Chowk, Kankarbagh https://maps.google.com/?q=25.60935,85.13744
// The link opens in Google Maps. Only a link in exactly this shape (two numbers) is ever treated as a pin,
// so nobody can put another web address there and have it shown as a clickable link.
export const MAX_LANDMARK = 150

const PIN_RE = /https:\/\/maps\.google\.com\/\?q=(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/

export const pinUrl = ({ lat, lng }) => `https://maps.google.com/?q=${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}`

// the exact "text + pin" format, never longer than MAX_LANDMARK (the text is shortened, the pin is kept)
export function composeLandmark(text, pin) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (!pin) return clean.slice(0, MAX_LANDMARK)
  const link = pinUrl(pin)
  const room = MAX_LANDMARK - link.length - 1
  return `${clean.slice(0, Math.max(0, room))} ${link}`.trim()
}

// { text, pin } from a stored landmark; pin is { lat, lng } or null
export function parseLandmark(value) {
  const raw = String(value ?? '')
  const m = PIN_RE.exec(raw)
  if (!m) return { text: raw, pin: null }
  const lat = Number(m[1]), lng = Number(m[2])
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return { text: raw.replace(m[0], '').replace(/\s+/g, ' ').trim(), pin: null }
  return { text: raw.replace(m[0], '').replace(/\s+/g, ' ').trim(), pin: { lat, lng } }
}

// room left for the text while a pin is saved
export const textRoom = (pin) => (pin ? MAX_LANDMARK - pinUrl(pin).length - 1 : MAX_LANDMARK)

// the pin as a link for people (admin, delivery agent); built from the two numbers only
export const pinLink = (pin) => `https://www.google.com/maps/search/?api=1&query=${Number(pin.lat).toFixed(5)},${Number(pin.lng).toFixed(5)}`
export const pinDirectionsLink = (pin) => `https://www.google.com/maps/dir/?api=1&destination=${Number(pin.lat).toFixed(5)},${Number(pin.lng).toFixed(5)}`
