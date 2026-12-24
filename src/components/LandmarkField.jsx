import { lazy, Suspense, useState } from 'react'
import { MapPin, X } from 'lucide-react'
import { useLang } from '../context/LanguageContext'
import { parseLandmark, composeLandmark, textRoom } from '../lib/landmark'

const MapPicker = lazy(() => import('./MapPicker'))

// The Landmark box with a "Choose on map" button. The form keeps ONE string (value / onChange): the text the customer
// typed plus, when they picked a spot on the map, its exact pin (see lib/landmark.js). Only the text is shown in the box;
// the pin shows as a small "Map pin saved" line under it.
//   hint: city / pincode from the form, so the map opens in the right area
export default function LandmarkField({ id, value, onChange, inputClass, placeholder, hint = '' }) {
  const { t } = useLang()
  const [open, setOpen] = useState(false)
  const { text, pin } = parseLandmark(value)

  // What the customer is typing is kept as typed (spaces included); only the saved value is tidied up. When the value
  // changes from outside (a spot picked on the map, the pin removed, the profile loaded), the box follows it.
  const [draft, setDraft] = useState(text)
  const [sent, setSent] = useState(value)
  if (value !== sent) { setSent(value); setDraft(text) }

  const setText = (e) => {
    const raw = e.target.value.replace(/^\s+/, '')
    const next = composeLandmark(raw, pin)
    setDraft(raw)
    setSent(next)
    onChange(next)
  }
  const picked = ({ lat, lng, label }) => {
    onChange(composeLandmark(label || text, { lat, lng }))
    setOpen(false)
  }

  return (
    <div>
      <div className="flex gap-2">
        <input id={id} name="landmark" value={draft} onChange={setText} maxLength={textRoom(pin)} placeholder={placeholder} className={inputClass} autoComplete="off" />
        <button type="button" onClick={() => setOpen(true)}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-sm font-semibold hover:bg-amber-100">
          <MapPin className="w-4 h-4" /> {t('Choose on map')}
        </button>
      </div>
      {pin && (
        <p className="mt-1.5 text-xs text-green-700 flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1 font-semibold"><MapPin className="w-3.5 h-3.5" /> {t('Map pin saved')}</span>
          <button type="button" onClick={() => setOpen(true)} className="underline hover:text-green-900">{t('Change')}</button>
          <button type="button" onClick={() => onChange(composeLandmark(text, null))} className="inline-flex items-center gap-0.5 underline hover:text-red-700"><X className="w-3 h-3" /> {t('Remove')}</button>
        </p>
      )}
      {open && (
        <Suspense fallback={null}>
          <MapPicker initial={pin} hint={hint} onSelect={picked} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </div>
  )
}
