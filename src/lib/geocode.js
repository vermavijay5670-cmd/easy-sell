// Place names for the map picker, from OpenStreetMap's free Nominatim service. No account or key is needed.
// Their rules: a few requests a second at most, no search-as-you-type, and the browser sends the website as the
// referrer. The shop uses it lightly: one search when the customer presses Search, one lookup per pin.
// For a very busy shop, switch to a paid map service (the two functions below are the only place to change).
const BASE = 'https://nominatim.openstreetmap.org'

const clean = (s) => String(s || '').trim()

// "Near Gandhi Chowk, Kankarbagh" from a Nominatim result
export function placeLabel(r) {
  const a = r?.address || {}
  const road = clean(a.road || a.pedestrian || a.footway)
  const poi = clean(r?.name) && clean(r.name) !== road ? clean(r.name) : ''
  const area = clean(a.neighbourhood || a.suburb || a.quarter || a.village || a.hamlet || a.town || a.city_district || a.city)
  const parts = [poi || road, area].filter(Boolean).filter((p, i, all) => all.indexOf(p) === i)
  if (!parts.length) parts.push(...clean(r?.display_name).split(',').map(clean).filter(Boolean).slice(0, 2))
  return parts.length ? `Near ${parts.join(', ')}` : ''
}

async function get(path) {
  const res = await fetch(`${BASE}${path}`, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`geocoder ${res.status}`)
  return res.json()
}

// the name of the place at a point; '' when nothing is found
export async function reverseGeocode(lat, lng) {
  const j = await get(`/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=en`)
  return j && !j.error ? placeLabel(j) : ''
}

// up to 5 places in India for the words typed: [{ lat, lng, title }]
export async function searchPlaces(query) {
  const q = clean(query)
  if (q.length < 2) return []
  const list = await get(`/search?format=jsonv2&q=${encodeURIComponent(q)}&countrycodes=in&limit=5&addressdetails=1&accept-language=en`)
  return (Array.isArray(list) ? list : [])
    .map(r => ({ lat: Number(r.lat), lng: Number(r.lon), title: clean(r.display_name).split(',').slice(0, 3).join(',').trim(), label: placeLabel(r) }))
    .filter(r => Number.isFinite(r.lat) && Number.isFinite(r.lng))
}
