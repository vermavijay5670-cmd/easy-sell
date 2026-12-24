import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Loader2, Package, Truck, LogOut, User } from 'lucide-react'
import toast from 'react-hot-toast'
import { useCustomerAuth } from '../context/CustomerAuthContext'
import { useLang } from '../context/LanguageContext'
import { useSeo } from '../lib/useSeo'
import { INDIA_STATES } from '../lib/indiaStates'
import LandmarkField from '../components/LandmarkField'

const input = (error) => `w-full border rounded-xl px-3 py-2.5 text-sm bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-400 ${error ? 'border-red-400' : 'border-gray-300'}`

// Field is defined outside Account so typing never loses focus
function Field({ id, label, error, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      {children}
      {hint && !error && <p className="text-xs text-gray-400 mt-1">{hint}</p>}
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  )
}

// 10 digits, also accepting +91 / 0 in front and spaces or dashes
const cleanPhone = (value) => {
  let d = String(value || '').replace(/\D/g, '')
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2)
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
  return d
}

const fromProfile = (customer) => {
  const m = customer?.user_metadata || {}
  return {
    fullName: m.full_name || '', phone: m.phone || '', address: m.address || '', city: m.city || '',
    state: m.state || '', pincode: m.pincode || '', landmark: m.landmark || '',
  }
}

export default function Account() {
  const { customer, customerLoading, updateProfile, signOut } = useCustomerAuth()
  const { t, isHi } = useLang()
  const navigate = useNavigate()
  useSeo({ title: 'My Account', noindex: true })

  const [form, setForm] = useState(() => fromProfile(customer))
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  // fill the form again when the login data arrives (or changes)
  const profileKey = customer ? JSON.stringify(fromProfile(customer)) : ''
  const [seenProfileKey, setSeenProfileKey] = useState(profileKey)
  if (seenProfileKey !== profileKey) { setSeenProfileKey(profileKey); if (customer) setForm(fromProfile(customer)) }

  if (customerLoading) {
    return <div className="flex items-center justify-center min-h-[50vh] text-gray-400">{t('Loading...')}</div>
  }

  if (!customer) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <div className="mx-auto w-16 h-16 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center"><User className="w-8 h-8" /></div>
        <h1 className="text-xl font-bold text-slate-800 mt-4">{t('Log in to see your account')}</h1>
        <p className="text-slate-500 mt-2">{t('Save your details once and we will fill them in when you order.')}</p>
        <div className="flex gap-3 mt-6">
          <Link to="/login" state={{ from: '/account' }} className="flex-1 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold py-3 rounded-xl">{t('Login')}</Link>
          <Link to="/login" state={{ from: '/account', tab: 'signup' }} className="flex-1 border-2 border-amber-500 text-amber-700 font-bold py-3 rounded-xl hover:bg-amber-50">{t('Sign Up')}</Link>
        </div>
        <Link to="/track" className="inline-block mt-6 text-sm text-slate-500 hover:text-slate-700">{t('Track Order')}</Link>
      </div>
    )
  }

  const set = (e) => {
    const { name, value } = e.target
    setForm(prev => ({ ...prev, [name]: value }))
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: undefined }))
  }

  const validate = () => {
    const e = {}
    if (!form.fullName.trim()) e.fullName = t('Full name is required')
    if (form.phone.trim() && cleanPhone(form.phone).length !== 10) e.phone = t('Enter a valid 10-digit phone number')
    if (form.pincode.trim() && !/^\d{6}$/.test(form.pincode.trim())) e.pincode = t('Enter a valid 6-digit pincode')
    return e
  }

  const save = async (ev) => {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) { toast.error(t('Please fix the form errors')); return }
    setSaving(true)
    try {
      await updateProfile({
        full_name: form.fullName.trim(),
        phone: form.phone.trim() ? cleanPhone(form.phone) : '',
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state,
        pincode: form.pincode.trim(),
        landmark: form.landmark.trim(),
      })
      toast.success(t('Details saved'))
    } catch (err) {
      toast.error(err.message || t('Could not save your details'))
    } finally {
      setSaving(false)
    }
  }

  const initial = (form.fullName || customer.email || '?')[0].toUpperCase()

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-5">
      <div className="flex items-center gap-4">
        <span className="w-14 h-14 rounded-full bg-slate-900 text-amber-400 text-xl font-bold flex items-center justify-center shrink-0">{initial}</span>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-800 truncate">{form.fullName || t('My Account')}</h1>
          <p className="text-sm text-slate-500 truncate">{customer.email}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Link to="/my-orders" className="flex items-center justify-center gap-2 bg-white border border-slate-200 rounded-xl py-3 font-semibold text-slate-700 hover:border-amber-400"><Package className="w-4 h-4" /> {t('My Orders')}</Link>
        <Link to="/track" className="flex items-center justify-center gap-2 bg-white border border-slate-200 rounded-xl py-3 font-semibold text-slate-700 hover:border-amber-400"><Truck className="w-4 h-4" /> {t('Track Order')}</Link>
      </div>

      <form onSubmit={save} noValidate className="space-y-5">
        <section className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 space-y-4">
          <h2 className="font-bold text-slate-800">{t('Personal details')}</h2>
          <Field id="acc-name" label={t('Full Name')} error={errors.fullName}>
            <input id="acc-name" name="fullName" value={form.fullName} onChange={set} autoComplete="name" maxLength={100} className={input(errors.fullName)} />
          </Field>
          <Field id="acc-phone" label={t('Phone Number')} error={errors.phone}>
            <input id="acc-phone" name="phone" type="tel" inputMode="tel" value={form.phone} onChange={set} autoComplete="tel" maxLength={20} placeholder="9876543210" className={input(errors.phone)} />
          </Field>
          <Field id="acc-email" label={t('Email')} hint={t('Your login email. It cannot be changed here.')}>
            <input id="acc-email" value={customer.email || ''} readOnly disabled className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-gray-50 text-gray-500" />
          </Field>
        </section>

        <section className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 space-y-4">
          <h2 className="font-bold text-slate-800">{t('Delivery Address')}</h2>
          <Field id="acc-address" label={t('Address (house no., street, area)')}>
            <textarea id="acc-address" name="address" rows={2} value={form.address} onChange={set} autoComplete="street-address" maxLength={300} className={input(false)} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field id="acc-city" label={t('City')}>
              <input id="acc-city" name="city" value={form.city} onChange={set} autoComplete="address-level2" maxLength={100} className={input(false)} />
            </Field>
            <Field id="acc-pin" label={t('Pincode')} error={errors.pincode}>
              <input id="acc-pin" name="pincode" inputMode="numeric" value={form.pincode} onChange={set} autoComplete="postal-code" maxLength={6} className={input(errors.pincode)} />
            </Field>
          </div>
          <Field id="acc-state" label={t('State')}>
            <select id="acc-state" name="state" value={form.state} onChange={set} autoComplete="address-level1" className={input(false)}>
              <option value="">{t('Select state')}</option>
              {INDIA_STATES.map(([en, hi]) => <option key={en} value={en}>{isHi ? hi : en}</option>)}
              {form.state && !INDIA_STATES.some(([en]) => en === form.state) && <option value={form.state}>{form.state}</option>}
            </select>
          </Field>
          <Field id="acc-landmark" label={t('Landmark (optional)')}>
            <LandmarkField id="acc-landmark" value={form.landmark} onChange={(landmark) => setForm(prev => ({ ...prev, landmark }))} hint={`${form.city} ${form.pincode}`} inputClass={input(false)} />
          </Field>
        </section>

        <button type="submit" disabled={saving} className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-slate-900 font-bold py-3 rounded-xl flex items-center justify-center gap-2">
          {saving ? <><Loader2 className="w-4 h-4 animate-spin" /> {t('Saving...')}</> : t('Save details')}
        </button>
      </form>

      <button type="button" onClick={async () => { await signOut(); navigate('/products') }}
        className="w-full flex items-center justify-center gap-2 text-slate-500 hover:text-red-600 font-medium py-3">
        <LogOut className="w-4 h-4" /> {t('Logout')}
      </button>
    </div>
  )
}
