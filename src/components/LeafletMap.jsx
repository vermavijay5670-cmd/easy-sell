import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

// The map for the location picker (OpenStreetMap tiles, no key needed). It is loaded only when a customer opens
// the picker, so the shop's other pages do not carry the map code.
//   view: { lat, lng, zoom }  where the map looks; a new object makes it fly there
//   pin:  { lat, lng } | null the pin; it can be dragged
//   onPick(lat, lng)          called when the map is tapped or the pin is dropped somewhere new
const pinIcon = L.divIcon({
  className: 'landmark-pin',
  html: '<svg width="34" height="44" viewBox="0 0 34 44" aria-hidden="true"><path d="M17 1C8.7 1 2 7.6 2 15.8 2 27 17 43 17 43s15-16 15-27.2C32 7.6 25.3 1 17 1z" fill="#f59e0b" stroke="#78350f" stroke-width="2"/><circle cx="17" cy="16" r="5.5" fill="#fff"/></svg>',
  iconSize: [34, 44],
  iconAnchor: [17, 43],
})

export default function LeafletMap({ view, pin, onPick, label = 'Selected location' }) {
  const box = useRef(null)
  const map = useRef(null)
  const marker = useRef(null)
  const pick = useRef(onPick)
  useEffect(() => { pick.current = onPick })

  // create the map once (and remove it again when the picker closes)
  useEffect(() => {
    const m = L.map(box.current, { center: [view.lat, view.lng], zoom: view.zoom, zoomControl: true })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    }).addTo(m)
    m.on('click', e => pick.current(e.latlng.lat, e.latlng.lng))
    map.current = m
    return () => { m.remove(); map.current = null; marker.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the starting view is only for the first draw; later moves use the effect below
  }, [])

  // fly to a new view (a search result, the customer's own location)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    map.current?.flyTo([view.lat, view.lng], view.zoom, { duration: 0.8 })
  }, [view])

  // the pin follows the chosen point
  useEffect(() => {
    const m = map.current
    if (!m) return
    if (!pin) { marker.current?.remove(); marker.current = null; return }
    if (!marker.current) {
      const mk = L.marker([pin.lat, pin.lng], { icon: pinIcon, draggable: true, keyboard: true, title: label, alt: label }).addTo(m)
      mk.on('dragend', () => { const p = mk.getLatLng(); pick.current(p.lat, p.lng) })
      marker.current = mk
    } else {
      marker.current.setLatLng([pin.lat, pin.lng])
    }
  }, [pin, label])

  return <div ref={box} className="w-full h-full min-h-[240px] bg-slate-100" role="application" aria-label={label} />
}
