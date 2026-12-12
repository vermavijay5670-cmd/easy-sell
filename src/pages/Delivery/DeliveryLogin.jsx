import { useState } from 'react'
import { useNavigate, Navigate, Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Loader2, ArrowLeft, Eye, EyeOff, Truck } from 'lucide-react'
import { useDeliveryAuth } from '../../context/DeliveryAuthContext'
import { useSettings } from '../../context/SettingsContext'
import { useSeo } from '../../lib/useSeo'
import BrandMark from '../../components/BrandMark'

const inputClass = 'w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-400 transition'

export default function DeliveryLogin() {
  useSeo({ title: 'Delivery login', noindex: true })
  const { login, profile, loading: authLoading } = useDeliveryAuth()
  const { shopName } = useSettings()
  const navigate = useNavigate()
  const [loginId, setLoginId] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // already logged in on this phone -> straight to the delivery page
  if (!authLoading && profile) return <Navigate to="/delivery/home" replace />

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(loginId, password)
      navigate('/delivery/home')
    } catch (err) {
      setError(err.message || 'Login failed. Check your User ID and password.')
      toast.error('Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-50 to-amber-100 flex items-center justify-center p-4">
      <div className="relative bg-white rounded-2xl shadow-lg p-8 w-full max-w-sm">
        <Link to="/" title="Back to website" aria-label="Back to website" className="absolute top-4 left-4 text-gray-400 hover:text-gray-700 transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="text-center mb-8">
          <div className="inline-flex mb-3"><BrandMark size={64} className="shadow-md" /></div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center justify-center gap-2"><Truck className="w-6 h-6 text-amber-600" /> Delivery Login</h1>
          <p className="text-sm text-gray-500 mt-1">{shopName} delivery partners</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="dlogin-id" className="block text-sm font-medium text-gray-700 mb-1">User ID</label>
            <input id="dlogin-id" value={loginId} onChange={e => setLoginId(e.target.value)} required
              autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              placeholder="Given to you by the shop" className={inputClass} />
          </div>
          <div>
            <label htmlFor="dlogin-pw" className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <div className="relative">
              <input id="dlogin-pw" type={show ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} required
                autoComplete="current-password" placeholder="••••••••" className={`${inputClass} pr-11`} />
              <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-700">
                {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="bg-red-50 text-red-600 text-sm px-3 py-2 rounded-lg border border-red-200">{error}</div>
          )}

          <button type="submit" disabled={loading}
            className="w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2">
            {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Signing in...</> : 'Sign In'}
          </button>
        </form>
        <p className="text-xs text-gray-400 text-center mt-5">No User ID yet? Ask the shop owner to create one for you.</p>
      </div>
    </div>
  )
}
