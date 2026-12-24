import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Loader2, LogOut, Phone, MapPin, Navigation, RefreshCw, PackageCheck, Truck, User, CheckCircle2, ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react'
import { useDeliveryAuth } from '../../context/DeliveryAuthContext'
import { useSettings } from '../../context/SettingsContext'
import { useSeo } from '../../lib/useSeo'
import { parseLandmark, pinLink } from '../../lib/landmark'
import { agentRpc, getToken, isSessionError, shortId, mapsUrl, formatDateTime, fileToJpegDataUrl, cleanAadhaar, formatAadhaar, isValidAadhaar, maskAadhaar } from '../../lib/delivery'
import BrandMark from '../../components/BrandMark'

const inputClass = 'w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-400 transition'
const STATUS_LABEL = { confirmed: 'Ready to pick up', dispatched: 'Out for delivery', delivered: 'Delivered' }
const STATUS_COLOR = { confirmed: 'bg-blue-100 text-blue-700', dispatched: 'bg-purple-100 text-purple-700', delivered: 'bg-green-100 text-green-700' }

/* ───────────────────────── profile form (first time + later edits) ───────────────────────── */
function PhotoPicker({ id, label, photo, onPick, onError }) {
  const choose = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // so the same photo can be picked again after an error
    if (!file) return
    try { onPick(await fileToJpegDataUrl(file)) } catch (err) { onError(err.message || 'This photo could not be used') }
  }
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <input id={id} type="file" accept="image/*" onChange={choose}
        className="block w-full text-sm text-gray-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-amber-50 file:text-amber-800 file:font-semibold hover:file:bg-amber-100" />
      {photo && <img src={photo} alt={`${label} preview`} className="mt-2 h-32 rounded-lg border border-gray-200 object-contain bg-gray-50" />}
    </div>
  )
}

function ProfileForm({ profile, first, onSave, onSessionExpired }) {
  const [form, setForm] = useState({
    name: profile.name || '', phone: profile.phone || '', address: profile.address || '', vehicle: profile.vehicle || '',
  })
  const hasKyc = !!profile.aadhaar_last4
  const [replacing, setReplacing] = useState(false)
  const [aadhaar, setAadhaar] = useState('')
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [consent, setConsent] = useState(false)
  const [saving, setSaving] = useState(false)
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }))
  const kycOpen = !hasKyc || replacing
  const aadhaarWrong = cleanAadhaar(aadhaar).length === 12 && !isValidAadhaar(aadhaar)

  const submit = async (e) => {
    e.preventDefault()
    const typed = cleanAadhaar(aadhaar)
    if (kycOpen) {
      if (!hasKyc && !isValidAadhaar(typed)) return toast.error('Please enter your 12-digit Aadhaar number correctly')
      if (hasKyc && typed && !isValidAadhaar(typed)) return toast.error('This Aadhaar number does not look right')
      if (!hasKyc && (!front || !back)) return toast.error('Please add photos of both sides of your Aadhaar card')
      if ((typed || front || back) && !consent) return toast.error('Please tick the box to allow the shop to keep your Aadhaar details')
    }
    setSaving(true)
    try {
      await onSave({
        ...form,
        aadhaar: kycOpen && typed ? typed : null,
        front: kycOpen && front ? front : null,
        back: kycOpen && back ? back : null,
        consent: kycOpen && consent,
      })
      toast.success(first ? 'Profile saved. You can start delivering!' : 'Profile updated')
      setReplacing(false); setAadhaar(''); setFront(''); setBack(''); setConsent(false)
    } catch (err) {
      if (isSessionError(err)) onSessionExpired()
      else toast.error(err.message || 'Could not save the profile')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4">
      {first && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-3 py-2.5">
          Welcome! Please fill in your details once. Only the shop owner can see them, and your orders appear right after you save.
        </div>
      )}
      <div>
        <label htmlFor="dp-userid" className="block text-sm font-medium text-gray-700 mb-1">User ID</label>
        <input id="dp-userid" value={profile.login_id} readOnly className={`${inputClass} bg-gray-50 text-gray-500`} />
      </div>
      <div>
        <label htmlFor="dp-name" className="block text-sm font-medium text-gray-700 mb-1">Full name</label>
        <input id="dp-name" value={form.name} onChange={set('name')} required minLength={2} maxLength={100} autoComplete="name" placeholder="e.g. Ravi Kumar" className={inputClass} />
      </div>
      <div>
        <label htmlFor="dp-phone" className="block text-sm font-medium text-gray-700 mb-1">Mobile number</label>
        <input id="dp-phone" type="tel" inputMode="numeric" value={form.phone} onChange={set('phone')} required autoComplete="tel" placeholder="10-digit number" className={inputClass} />
      </div>
      <div>
        <label htmlFor="dp-address" className="block text-sm font-medium text-gray-700 mb-1">Home address</label>
        <textarea id="dp-address" value={form.address} onChange={set('address')} required minLength={5} maxLength={300} rows={3} autoComplete="street-address" placeholder="House no., street, area, city, pincode" className={inputClass} />
      </div>
      <div>
        <label htmlFor="dp-vehicle" className="block text-sm font-medium text-gray-700 mb-1">Vehicle number <span className="text-gray-400 font-normal">(optional)</span></label>
        <input id="dp-vehicle" value={form.vehicle} onChange={set('vehicle')} maxLength={60} placeholder="e.g. BR01 AB 1234" className={inputClass} />
      </div>

      <fieldset className="border border-gray-200 rounded-xl p-4 space-y-4">
        <legend className="px-2 text-sm font-semibold text-gray-700 flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-amber-600" /> Aadhaar card (identity check)</legend>

        {hasKyc && !replacing ? (
          <div className="flex items-center gap-3 flex-wrap bg-green-50 border border-green-200 rounded-xl px-3 py-2.5">
            <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
            <div className="text-sm text-green-900 flex-1">
              <p className="font-semibold">Aadhaar number: {maskAadhaar(profile.aadhaar_last4)}</p>
              <p className="text-xs text-green-800">Front and back photos are saved with the shop.</p>
            </div>
            <button type="button" onClick={() => setReplacing(true)} className="text-xs font-semibold text-green-800 border border-green-300 rounded-lg px-3 py-1.5 hover:bg-green-100">Replace</button>
          </div>
        ) : (
          <>
            <div>
              <label htmlFor="dp-aadhaar" className="block text-sm font-medium text-gray-700 mb-1">Aadhaar number</label>
              <input id="dp-aadhaar" value={formatAadhaar(aadhaar)} onChange={e => setAadhaar(cleanAadhaar(e.target.value))}
                inputMode="numeric" autoComplete="off" maxLength={14} placeholder="1234 5678 9012" className={inputClass} />
              {aadhaarWrong && <p role="alert" className="text-xs text-red-600 mt-1">This number does not look right. Please check all 12 digits.</p>}
            </div>
            <PhotoPicker id="dp-front" label="Aadhaar card, front photo" photo={front} onPick={setFront} onError={toast.error} />
            <PhotoPicker id="dp-back" label="Aadhaar card, back photo" photo={back} onPick={setBack} onError={toast.error} />
            <label className="flex items-start gap-2 text-xs text-gray-600">
              <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-0.5 w-4 h-4 accent-amber-600" />
              <span>I agree that the shop may keep my Aadhaar number and photos only to check my identity as a delivery partner.</span>
            </label>
            {hasKyc && <button type="button" onClick={() => { setReplacing(false); setAadhaar(''); setFront(''); setBack(''); setConsent(false) }} className="text-xs font-semibold text-gray-500 hover:text-gray-700">Cancel, keep the saved details</button>}
          </>
        )}
      </fieldset>

      <button type="submit" disabled={saving}
        className="w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2">
        {saving ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</> : (first ? 'Save and continue' : 'Save changes')}
      </button>
    </form>
  )
}

/* ───────────────────────── one order card ───────────────────────── */
function OrderCard({ order, busy, confirming, onStart, onAskDelivered, onCancelAsk, onDelivered }) {
  const items = Array.isArray(order.items) ? order.items : []
  const done = order.status === 'delivered'
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
      <div className="flex items-center gap-2 flex-wrap mb-2">
        <span className="font-mono text-xs text-gray-400">#{shortId(order.id)}</span>
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${STATUS_COLOR[order.status] || 'bg-gray-100 text-gray-600'}`}>{STATUS_LABEL[order.status] || order.status}</span>
        <span className="ml-auto text-right">
          <span className="block text-[10px] uppercase tracking-wide text-gray-400">{done ? 'Cash order' : 'Collect cash'}</span>
          <span className="font-bold text-green-700 text-lg leading-none">₹{Number(order.total).toFixed(2)}</span>
        </span>
      </div>

      <p className="font-semibold text-gray-800">{order.customer_name}</p>
      <p className="text-sm text-gray-600 flex gap-1.5 mt-1"><MapPin className="w-4 h-4 mt-0.5 shrink-0 text-gray-400" />
        <span>{order.address}, {order.city} - {order.pincode}{(() => {
          const lm = parseLandmark(order.landmark)
          return (
            <>
              {lm.text ? <span className="text-gray-500"> (Near: {lm.text})</span> : null}
              {lm.pin ? <> <a href={pinLink(lm.pin)} target="_blank" rel="noopener noreferrer" className="font-semibold text-amber-700 hover:underline">📍 Open pinned location</a></> : null}
            </>
          )
        })()}</span>
      </p>
      {order.notes && <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-2.5 py-1.5 mt-2">Note: {order.notes}</p>}

      {items.length > 0 && (
        <ul className="mt-2 text-sm text-gray-600 space-y-0.5">
          {items.map((item, i) => <li key={i}>{item.name}{item.variant ? ` · ${item.variant}` : ''} × {item.quantity}</li>)}
        </ul>
      )}

      {done ? (
        <p className="mt-3 text-xs text-green-700 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Delivered {formatDateTime(order.delivered_at)}</p>
      ) : (
        <>
          <div className="flex gap-2 mt-3">
            <a href={`tel:${order.phone}`} className="flex-1 inline-flex items-center justify-center gap-1.5 border border-gray-300 hover:bg-gray-50 text-gray-700 text-sm font-semibold py-2 rounded-xl">
              <Phone className="w-4 h-4" /> Call
            </a>
            <a href={mapsUrl(order)} target="_blank" rel="noopener noreferrer" className="flex-1 inline-flex items-center justify-center gap-1.5 border border-gray-300 hover:bg-gray-50 text-gray-700 text-sm font-semibold py-2 rounded-xl">
              <Navigation className="w-4 h-4" /> Directions
            </a>
          </div>

          {order.status === 'confirmed' && (
            <button onClick={onStart} disabled={busy}
              className="mt-2 w-full bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl flex items-center justify-center gap-2">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Truck className="w-4 h-4" />} Start delivery
            </button>
          )}
          {order.status === 'dispatched' && (confirming ? (
            <div className="mt-2 bg-green-50 border border-green-200 rounded-xl p-3">
              <p className="text-sm text-green-900 font-medium mb-2">Cash collected and order handed over?</p>
              <div className="flex gap-2">
                <button onClick={onDelivered} disabled={busy}
                  className="flex-1 bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white font-semibold py-2 rounded-lg flex items-center justify-center gap-2">
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />} Yes, delivered
                </button>
                <button onClick={onCancelAsk} disabled={busy} className="px-4 border border-gray-300 bg-white text-gray-700 font-semibold py-2 rounded-lg">Not yet</button>
              </div>
            </div>
          ) : (
            <button onClick={onAskDelivered}
              className="mt-2 w-full bg-green-600 hover:bg-green-700 text-white font-semibold py-2.5 rounded-xl flex items-center justify-center gap-2">
              <PackageCheck className="w-4 h-4" /> Mark as delivered
            </button>
          ))}
        </>
      )}
    </div>
  )
}

/* ───────────────────────── orders tab ───────────────────────── */
function OrdersTab({ onSessionExpired, refreshProfile }) {
  const [orders, setOrders] = useState(null) // null until the first load finishes
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [confirmId, setConfirmId] = useState(null)
  const [showDone, setShowDone] = useState(false)

  const load = useCallback(async () => {
    setRefreshing(true)
    try {
      const data = await agentRpc('delivery_my_orders')
      setOrders(Array.isArray(data) ? data : [])
      setError('')
    } catch (err) {
      if (isSessionError(err)) onSessionExpired()
      else setError(err.message || 'Could not load your orders')
    } finally {
      setRefreshing(false)
    }
  }, [onSessionExpired])

  // load now, and again whenever the agent comes back to the page (new orders may have been assigned)
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- loads the orders from the server
    load()
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  const move = async (order, status) => {
    setBusyId(order.id)
    try {
      await agentRpc('delivery_update_order', { p_order: order.id, p_status: status })
      toast.success(status === 'delivered' ? 'Marked as delivered' : 'Delivery started')
      setConfirmId(null)
      await Promise.all([load(), refreshProfile()])
    } catch (err) {
      if (isSessionError(err)) onSessionExpired()
      else { toast.error(err.message || 'Could not update the order'); setConfirmId(null); await load() }
    } finally {
      setBusyId(null)
    }
  }

  const todo = (orders || []).filter(o => o.status !== 'delivered')
  const done = (orders || []).filter(o => o.status === 'delivered')

  return (
    <div className="space-y-3">
      <div className="flex items-center">
        <h2 className="font-bold text-gray-800">To deliver ({todo.length})</h2>
        <button onClick={load} disabled={refreshing} aria-label="Refresh orders"
          className="ml-auto inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 hover:text-amber-800 disabled:opacity-60">
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {error && <div role="alert" className="bg-red-50 text-red-600 text-sm px-3 py-2 rounded-lg border border-red-200">{error}</div>}

      {orders === null && !error ? (
        <div className="text-center py-10 text-gray-400">Loading your orders...</div>
      ) : todo.length === 0 ? (
        <div className="text-center py-10 bg-white rounded-2xl border border-gray-100">
          <span className="text-4xl">📦</span>
          <p className="text-gray-500 mt-3 text-sm">No orders assigned to you right now.</p>
          <p className="text-gray-400 text-xs mt-1">New orders from the shop will show up here.</p>
        </div>
      ) : (
        todo.map(o => (
          <OrderCard key={o.id} order={o} busy={busyId === o.id} confirming={confirmId === o.id}
            onStart={() => move(o, 'dispatched')} onAskDelivered={() => setConfirmId(o.id)}
            onCancelAsk={() => setConfirmId(null)} onDelivered={() => move(o, 'delivered')} />
        ))
      )}

      {done.length > 0 && (
        <div className="pt-2">
          <button onClick={() => setShowDone(s => !s)} className="w-full flex items-center justify-between text-sm font-semibold text-gray-600 bg-white border border-gray-100 rounded-xl px-4 py-3">
            Delivered in the last 7 days ({done.length})
            {showDone ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showDone && <div className="space-y-3 mt-3">{done.map(o => <OrderCard key={o.id} order={o} />)}</div>}
        </div>
      )}
    </div>
  )
}

/* ───────────────────────── page ───────────────────────── */
export default function DeliveryHome() {
  useSeo({ title: 'Delivery', noindex: true })
  const { profile, loading, connectionError, logout, saveProfile, refreshProfile, expire } = useDeliveryAuth()
  const { shopName } = useSettings()
  const [tab, setTab] = useState('orders')

  if (loading) return <div className="flex items-center justify-center min-h-screen text-gray-400">Loading...</div>

  if (!profile) {
    // a login is saved on this phone but the shop could not be reached: let the agent retry instead of logging out
    if (connectionError && getToken()) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 text-center bg-slate-50">
          <div>
            <p className="text-gray-700 font-medium">Can't reach the shop right now.</p>
            <p className="text-sm text-gray-500 mt-1">Check your internet connection and try again.</p>
            <button onClick={refreshProfile} className="mt-4 bg-amber-600 hover:bg-amber-700 text-white font-semibold px-5 py-2.5 rounded-xl">Try again</button>
          </div>
        </div>
      )
    }
    return <Navigate to="/delivery" replace />
  }

  const tabClass = (t) => `flex-1 py-2.5 text-sm font-semibold rounded-xl transition-colors ${tab === t ? 'bg-amber-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`

  return (
    <div className="min-h-screen bg-slate-50 pb-10">
      <header className="sticky top-0 z-30 bg-slate-950 text-white flex items-center gap-3 px-4 py-3">
        <BrandMark size={28} className="!rounded-lg" />
        <span className="font-bold truncate">{shopName}</span>
        <span className="text-[10px] tracking-[0.2em] text-slate-400 font-semibold">DELIVERY</span>
        <button onClick={logout} aria-label="Log out" className="ml-auto p-2 -mr-2 rounded-full hover:bg-white/10"><LogOut className="w-5 h-5" /></button>
      </header>

      <div className="max-w-2xl mx-auto px-4 pt-5 space-y-4">
        <div>
          <p className="text-xs text-gray-400">Hello,</p>
          <h1 className="text-xl font-bold text-gray-800">{profile.name || profile.login_id}</h1>
        </div>

        {!profile.profile_done ? (
          <ProfileForm first profile={profile} onSave={saveProfile} onSessionExpired={expire} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
                <p className="text-xs text-gray-400">Deliveries done</p>
                <p className="text-3xl font-bold text-green-700 mt-1" data-testid="delivered-count">{profile.delivered_count}</p>
              </div>
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
                <p className="text-xs text-gray-400">To deliver now</p>
                <p className="text-3xl font-bold text-amber-600 mt-1" data-testid="active-count">{profile.active_count}</p>
              </div>
            </div>

            <div className="flex gap-1 bg-white border border-gray-100 rounded-2xl p-1" role="tablist">
              <button role="tab" aria-selected={tab === 'orders'} onClick={() => setTab('orders')} className={tabClass('orders')}>My orders</button>
              <button role="tab" aria-selected={tab === 'profile'} onClick={() => setTab('profile')} className={tabClass('profile')}><User className="w-4 h-4 inline -mt-0.5 mr-1" />My profile</button>
            </div>

            {tab === 'orders'
              ? <OrdersTab onSessionExpired={expire} refreshProfile={refreshProfile} />
              : <ProfileForm profile={profile} onSave={saveProfile} onSessionExpired={expire} />}
          </>
        )}
      </div>
    </div>
  )
}
