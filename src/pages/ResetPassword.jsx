import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCustomerAuth } from '../context/CustomerAuthContext'
import { useSettings } from '../context/SettingsContext'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import { useLang } from '../context/LanguageContext'
import { useSeo } from '../lib/useSeo'
import BrandMark from '../components/BrandMark'

const input = 'w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-400'

// Opened from the link in the "reset password" email. Supabase signs the user in
// with a temporary recovery session, which lets us set a new password.
export default function ResetPassword() {
  const { t } = useLang()
  useSeo({ title: 'Reset Password', noindex: true })
  const { customer, customerLoading, updatePassword } = useCustomerAuth()
  const { shopName } = useSettings()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (password.length < 6) return toast.error(t('Password must be at least 6 characters'))
    if (password !== confirm) return toast.error(t('Passwords do not match'))
    setLoading(true)
    try {
      await updatePassword(password)
      toast.success(t('Password updated!'))
      navigate('/my-orders', { replace: true })
    } catch (err) {
      toast.error(err.message || t('Could not update password'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-50 via-white to-amber-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-xl p-8 w-full max-w-md">
        <div className="text-center mb-6">
          <Link to="/" className="inline-flex items-center gap-2 text-amber-700 font-bold text-xl mb-4">
            <BrandMark size={32} /> {shopName}
          </Link>
          <h1 className="text-2xl font-bold text-gray-800">{t('Set a New Password')}</h1>
        </div>

        {customerLoading ? (
          <p className="text-center text-gray-400 text-sm">{t('Loading...')}</p>
        ) : !customer ? (
          <div className="text-center space-y-3">
            <p className="text-sm text-gray-600">{t('This reset link is invalid or has expired.')}</p>
            <Link to="/login" className="inline-block text-amber-600 font-semibold hover:underline text-sm">
              {t('Request a new link')}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="reset-1" className="block text-sm font-medium text-gray-700 mb-1">{t('New Password')}</label>
              <input id="reset-1" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder={t('Min 6 characters')} className={input} />
            </div>
            <div>
              <label htmlFor="reset-2" className="block text-sm font-medium text-gray-700 mb-1">{t('Confirm Password')}</label>
              <input id="reset-2" type="password" value={confirm} onChange={e => setConfirm(e.target.value)} className={input} />
            </div>
            <button type="submit" disabled={loading}
              className="w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2">
              {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> {t('Updating...')}</> : t('Update Password')}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
