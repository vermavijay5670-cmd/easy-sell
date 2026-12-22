import { useState, useEffect } from 'react'
import { useNavigate, useLocation, Navigate, Link } from 'react-router-dom'
import { useCustomerAuth } from '../context/CustomerAuthContext'
import { useSettings } from '../context/SettingsContext'
import toast from 'react-hot-toast'
import { Loader2, Eye, EyeOff, MailCheck } from 'lucide-react'
import { useLang } from '../context/LanguageContext'
import { useSeo } from '../lib/useSeo'
import BrandMark from '../components/BrandMark'

// Field component defined OUTSIDE to avoid focus-loss bug
function Field({ label, name, type, placeholder, value, onChange, error, rightElement }) {
  return (
    <div>
      <label htmlFor={`field-${name}`} className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <div className="relative">
        <input
          id={`field-${name}`}
          type={type || 'text'}
          name={name}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className={`w-full border rounded-xl px-3 py-2.5 text-sm bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-400 transition pr-10 ${error ? 'border-red-400' : 'border-gray-300'}`}
        />
        {rightElement && <div className="absolute right-3 top-1/2 -translate-y-1/2">{rightElement}</div>}
      </div>
      {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
    </div>
  )
}

export default function CustomerLogin() {
  const { t } = useLang()
  useSeo({ title: 'Login', noindex: true })
  const { signIn, signUp, resendVerification, resetPassword, customer } = useCustomerAuth()
  const { shopName } = useSettings()
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo = location.state?.from || '/my-orders'
  const [tab, setTab] = useState(location.state?.tab === 'signup' ? 'signup' : 'login') // 'login' | 'signup' | 'forgot' | 'verify'
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirmPassword: '' })
  const [errors, setErrors] = useState({})
  const [verifyEmail, setVerifyEmail] = useState('') // address the verification link was sent to
  const [cooldown, setCooldown] = useState(0) // seconds until "resend" can be used again

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown(c => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  // Redirect if already logged in
  if (customer) return <Navigate to={redirectTo} replace />

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm(prev => ({ ...prev, [name]: value }))
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: '' }))
  }

  const validateLogin = () => {
    const e = {}
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = t('Valid email required')
    if (!form.password || form.password.length < 6) e.password = t('Password must be at least 6 characters')
    return e
  }

  const validateSignup = () => {
    const e = {}
    if (!form.fullName.trim()) e.fullName = t('Full name is required')
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = t('Valid email required')
    if (!form.password || form.password.length < 6) e.password = t('Password must be at least 6 characters')
    if (form.password !== form.confirmPassword) e.confirmPassword = t('Passwords do not match')
    return e
  }

  // turns the technical messages of the sign-in service into something a customer can act on
  const friendly = (err, fallback) => {
    const msg = String(err?.message || '')
    if (err?.status === 429 || /rate limit|too many/i.test(msg)) return t('Too many attempts. Please wait a few minutes and try again.')
    if (/confirmation email|not authorized|smtp|sending .*email/i.test(msg)) return t('We could not send the verification email. Please try again later or call the shop.')
    return msg || fallback
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    const errs = validateLogin()
    if (Object.keys(errs).length) { setErrors(errs); return }
    setLoading(true)
    try {
      await signIn(form.email, form.password)
      toast.success(t('Welcome back! 🌿'))
      navigate(redirectTo, { replace: true })
    } catch (err) {
      if (/email not confirmed/i.test(String(err?.message))) {
        setVerifyEmail(form.email.trim())
        setTab('verify')
        toast.error(t('Please verify your email first. Check your inbox for the link.'))
      } else {
        toast.error(friendly(err, t('Login failed')))
      }
    } finally {
      setLoading(false)
    }
  }

  const handleSignup = async (e) => {
    e.preventDefault()
    const errs = validateSignup()
    if (Object.keys(errs).length) { setErrors(errs); return }
    setLoading(true)
    try {
      const data = await signUp(form.email, form.password, form.fullName)
      if (data?.session) {
        toast.success(t('Account created! 🌿'))
        navigate(redirectTo, { replace: true })
      } else if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        // the service answers like this when the address already has an account
        toast.error(t('This email already has an account. Please log in, or use "Forgot password?".'))
        setTab('login')
      } else {
        setVerifyEmail(form.email.trim())
        setCooldown(60)
        setTab('verify')
      }
    } catch (err) {
      toast.error(friendly(err, t('Signup failed')))
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (cooldown > 0 || loading) return
    setLoading(true)
    try {
      await resendVerification(verifyEmail)
      toast.success(t('Verification email sent again.'))
      setCooldown(60)
    } catch (err) {
      toast.error(friendly(err, t('Could not resend the email')))
    } finally {
      setLoading(false)
    }
  }

  const handleForgot = async (e) => {
    e.preventDefault()
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setErrors({ email: t('Valid email required') })
      return
    }
    setLoading(true)
    try {
      await resetPassword(form.email.trim())
      toast.success(t('If that email has an account, a reset link is on its way.'))
      setTab('login')
    } catch (err) {
      toast.error(err.message || t('Could not send reset email'))
    } finally {
      setLoading(false)
    }
  }

  const eyeBtn = (
    <button type="button" onClick={() => setShowPassword(p => !p)} aria-label={showPassword ? t('Hide password') : t('Show password')} className="text-gray-400 hover:text-gray-600">
      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
    </button>
  )

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-50 via-white to-amber-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-xl p-8 w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-6">
          <Link to="/" className="inline-flex items-center gap-2 text-amber-700 font-bold text-xl mb-4">
            <BrandMark size={32} />
            {shopName}
          </Link>
          <h1 className="text-2xl font-bold text-gray-800">
            {tab === 'login' ? t('Welcome Back!') : tab === 'forgot' ? t('Reset Password') : tab === 'verify' ? t('Check your email') : t('Create Account')}
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            {location.state?.from === '/checkout'
              ? t('Please log in or sign up to place your order')
              : tab === 'verify' ? t('One more step to activate your account') : tab === 'login' ? t('Login to track your orders') : tab === 'forgot' ? t('We\'ll email you a link to set a new password') : t('Join {shop} today', { shop: shopName })}
          </p>
        </div>

        {/* Tabs */}
        {tab !== 'forgot' && tab !== 'verify' && <div className="flex bg-gray-100 rounded-xl p-1 mb-6">
          {['login', 'signup'].map(k => (
            <button
              key={k}
              onClick={() => { setTab(k); setErrors({}) }}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${tab === k ? 'bg-white text-amber-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              {k === 'login' ? t('Login') : t('Sign Up')}
            </button>
          ))}
        </div>}

        {/* Verification screen: shown after signing up, until the customer clicks the link in the email */}
        {tab === 'verify' && (
          <div className="text-center space-y-4" role="status">
            <div className="mx-auto w-16 h-16 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center"><MailCheck className="w-8 h-8" /></div>
            <p className="text-gray-700">{t('We sent a verification link to {email}. Click it to activate your account, then log in.', { email: verifyEmail })}</p>
            <p className="text-sm text-gray-500">{t("Didn't get it? Check your spam folder or send it again.")}</p>
            <button type="button" onClick={handleResend} disabled={cooldown > 0 || loading}
              className="w-full border-2 border-amber-500 text-amber-700 hover:bg-amber-50 disabled:opacity-50 disabled:hover:bg-transparent font-bold py-3 rounded-xl transition-colors">
              {cooldown > 0 ? t('Resend in {s}s', { s: cooldown }) : t('Resend verification email')}
            </button>
            <button type="button" onClick={() => { setTab('login'); setErrors({}) }} className="w-full text-sm text-gray-500 hover:text-gray-700">
              {t('← Back to login')}
            </button>
          </div>
        )}

        {/* Forgot Password Form */}
        {tab === 'forgot' && (
          <form onSubmit={handleForgot} className="space-y-4">
            <Field label={t('Email Address')} name="email" type="email" placeholder={t('you@example.com')} value={form.email} onChange={handleChange} error={errors.email} />
            <button type="submit" disabled={loading} className="w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold py-3 rounded-xl transition-colors flex items-center justify-center gap-2">
              {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> {t('Sending...')}</> : t('Send Reset Link')}
            </button>
            <button type="button" onClick={() => { setTab('login'); setErrors({}) }} className="w-full text-sm text-gray-500 hover:text-gray-700">
              {t('← Back to login')}
            </button>
          </form>
        )}

        {/* Login Form */}
        {tab === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <Field label={t('Email Address')} name="email" type="email" placeholder={t('you@example.com')} value={form.email} onChange={handleChange} error={errors.email} />
            <Field label={t('Password')} name="password" type={showPassword ? 'text' : 'password'} placeholder="••••••••" value={form.password} onChange={handleChange} error={errors.password} rightElement={eyeBtn} />
            <button type="submit" disabled={loading} className="w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold py-3 rounded-xl transition-colors flex items-center justify-center gap-2">
              {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> {t('Logging in...')}</> : t('Login')}
            </button>
            <button type="button" onClick={() => { setTab('forgot'); setErrors({}) }} className="w-full text-sm text-amber-600 hover:underline">
              {t('Forgot password?')}
            </button>
          </form>
        )}

        {/* Signup Form */}
        {tab === 'signup' && (
          <form onSubmit={handleSignup} className="space-y-4">
            <Field label={t('Full Name')} name="fullName" placeholder={t('Ramesh Kumar')} value={form.fullName} onChange={handleChange} error={errors.fullName} />
            <Field label={t('Email Address')} name="email" type="email" placeholder={t('you@example.com')} value={form.email} onChange={handleChange} error={errors.email} />
            <Field label={t('Password')} name="password" type={showPassword ? 'text' : 'password'} placeholder={t('Min 6 characters')} value={form.password} onChange={handleChange} error={errors.password} rightElement={eyeBtn} />
            <Field label={t('Confirm Password')} name="confirmPassword" type={showPassword ? 'text' : 'password'} placeholder={t('Repeat password')} value={form.confirmPassword} onChange={handleChange} error={errors.confirmPassword} />
            <button type="submit" disabled={loading} className="w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold py-3 rounded-xl transition-colors flex items-center justify-center gap-2">
              {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> {t('Creating account...')}</> : t('Create Account')}
            </button>
            <p className="text-center text-xs text-gray-400">
              <a href="/terms" target="_blank" rel="noopener noreferrer" className="underline hover:text-amber-700">{t('By creating an account you agree to our Terms & Conditions.')}</a>
            </p>
          </form>
        )}

        <p className="text-center text-xs text-gray-400 mt-6">
          <Link to="/" className="text-amber-600 hover:underline">{t('← Back to Shop')}</Link>
        </p>
      </div>
    </div>
  )
}
