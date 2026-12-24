import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { X, Search, LocateFixed, Loader2, MapPin } from 'lucide-react'
import { useLang } from '../context/LanguageContext'
import { reverseGeocode, searchPlaces } from '../lib/geocode'
import { MAX_LANDMARK } from '../lib/landmark'

const LeafletMap = lazy(() => import('./LeafletMap'))

const INDIA = { lat: 22.9, lng: 79.0, zoom: 5 }

// Full-screen window where the customer taps the map (or drags the pin) to mark their door or nearest landmark.
//   initial: { lat, lng } | null  an existing pin
//   hint: city / pincode typed in the form, so the map opens in the right area
//   onSelect({ lat, lng, label })  the customer pressed Confirm; label is the editable place name ("Near ...")
export default function MapPicker({ initial = null, hint = '', onSelect, onClose }) {
  const { t } = useLang()
  const [pin, setPin] = useState(initial)
  const [view, setView] = useState(initial ? { ...initial, zoom: 17 } : INDIA)
  const [label, setLabel] = useState('')
  const [finding, setFinding] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null) // null = not searched yet
  const [searching, setSearching] = useState(false)
  const [message, setMessage] = useState('')
  const lookupId = useRef(0)
  const timer = useRef(null)

  // fill in the place name for a point (one lookup, a moment after the pin stops moving)
  const nameThePlace = useCallback((lat, lng) => {
    clearTimeout(timer.current)
    const id = ++lookupId.current
    setFinding(true)
    timer.current = setTimeout(async () => {
      let name = ''
      try { name = await reverseGeocode(lat, lng) } catch { /* the pin still works without a name */ }
      if (id !== lookupId.current) return
      setLabel(name)
      setFinding(false)
    }, 500)
  }, [])

  const choose = useCallback((lat, lng, name) => {
    setPin({ lat, lng })
    setMessage('')
    if (name) { lookupId.current++; clearTimeout(timer.current); setLabel(name); setFinding(false) } else { setLabel(''); nameThePlace(lat, lng) }
  }, [nameThePlace])

  // open on the area the customer already typed, or on the existing pin
  useEffect(() => {
    if (initial) { nameThePlace(initial.lat, initial.lng); return }
    if (!hint.trim()) return
    let alive = true
    searchPlaces(hint).then(found => { if (alive && found[0]) setView({ lat: found[0].lat, lng: found[0].lng, zoom: 14 }) }).catch(() => {})
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the picker opens
  }, [])

  useEffect(() => () => clearTimeout(timer.current), [])

  // Esc closes
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const search = async (e) => {
    e.preventDefault()
    setMessage(''); setSearching(true)
    try {
      const found = await searchPlaces(query)
      setResults(found)
      if (!found.length) setMessage(t('No place found. Try another name or tap the map.'))
    } catch {
      setResults(null); setMessage(t('Search failed. Please check your internet.'))
    } finally {
      setSearching(false)
    }
  }

  const pickResult = (r) => {
    setView({ lat: r.lat, lng: r.lng, zoom: 17 })
    choose(r.lat, r.lng, r.label)
    setResults(null)
  }

  const here = () => {
    setMessage('')
    if (!navigator.geolocation) { setMessage(t('Could not get your location. Please allow location access or tap the map.')); return }
    navigator.geolocation.getCurrentPosition(
      (p) => { setView({ lat: p.coords.latitude, lng: p.coords.longitude, zoom: 17 }); choose(p.coords.latitude, p.coords.longitude) },
      () => setMessage(t('Could not get your location. Please allow location access or tap the map.')),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={t('Choose location on map')} className="fixed inset-0 z-[60] bg-white flex flex-col">
      <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200">
        <MapPin className="w-5 h-5 text-amber-600 shrink-0" />
        <h2 className="font-bold text-gray-800 flex-1">{t('Choose location on map')}</h2>
        <button type="button" onClick={onClose} aria-label={t('Close')} className="p-2 rounded-lg hover:bg-gray-100"><X className="w-5 h-5" /></button>
      </div>

      <div className="px-4 py-3 border-b border-gray-100 space-y-2">
        <form onSubmit={search} className="flex gap-2">
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t('Search a place or area')}
            aria-label={t('Search a place or area')}
            className="flex-1 min-w-0 border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
          <button type="submit" disabled={searching || query.trim().length < 2} className="px-4 rounded-xl bg-slate-900 text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-1.5">
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />} {t('Search')}
          </button>
        </form>
        <button type="button" onClick={here} className="text-sm font-semibold text-amber-700 hover:underline inline-flex items-center gap-1.5">
          <LocateFixed className="w-4 h-4" /> {t('Use my current location')}
        </button>
        {results && results.length > 0 && (
          <ul className="max-h-40 overflow-auto border border-gray-200 rounded-xl divide-y divide-gray-100" aria-label={t('Search')}>
            {results.map((r, i) => (
              <li key={i}><button type="button" onClick={() => pickResult(r)} className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-amber-50">{r.title}</button></li>
            ))}
          </ul>
        )}
        {message && <p role="alert" className="text-xs text-red-600">{message}</p>}
      </div>

      <div className="flex-1 min-h-0 relative isolate">
        <Suspense fallback={<div className="h-full grid place-items-center text-gray-400"><Loader2 className="w-6 h-6 animate-spin" /></div>}>
          <LeafletMap view={view} pin={pin} onPick={choose} label={t('Selected location')} />
        </Suspense>
      </div>

      <div className="px-4 py-3 border-t border-gray-200 space-y-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <p className="text-xs text-gray-500">{pin ? t('Drag the pin to adjust it. Check the name below, then confirm.') : t('Tap the map or drag the pin to your door or the nearest landmark.')}</p>
        {pin && (
          <div>
            <label htmlFor="map-label" className="block text-xs font-medium text-gray-600 mb-1">
              {t('Place name for the landmark')} {finding && <span className="text-gray-400"><Loader2 className="w-3 h-3 animate-spin inline" /> {t('Finding the place name…')}</span>}
            </label>
            <input id="map-label" value={label} onChange={e => setLabel(e.target.value)} maxLength={MAX_LANDMARK - 50} placeholder={t('Near MG Road Metro (Optional)')}
              className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400" />
          </div>
        )}
        <button type="button" disabled={!pin} onClick={() => onSelect({ lat: pin.lat, lng: pin.lng, label: label.trim() })}
          className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-900 font-bold py-3 rounded-xl">
          {t('Confirm location')}
        </button>
      </div>
    </div>
  )
}
