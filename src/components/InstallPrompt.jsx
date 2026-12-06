import { useEffect, useState } from 'react'
import { Download, Share, X } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { useLang } from '../context/LanguageContext'

const DISMISS_KEY = 'install_prompt_dismissed_at'
const SNOOZE_DAYS = 14

function isInstalled() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
}

function recentlyDismissed() {
  try {
    const t = Number(localStorage.getItem(DISMISS_KEY))
    return t && Date.now() - t < SNOOZE_DAYS * 86400000
  } catch {
    return false
  }
}

// Small banner offering to install the shop as an app.
// Android / Chrome: real install button. iPhone: Safari has no button, so it shows the steps.
export default function InstallPrompt() {
  const { t } = useLang()
  const { pathname } = useLocation()
  const [deferred, setDeferred] = useState(null)
  const [iosHint, setIosHint] = useState(false)
  const [hidden, setHidden] = useState(true)

  useEffect(() => {
    if (isInstalled() || recentlyDismissed()) return
    const onPrompt = (e) => {
      e.preventDefault()
      setDeferred(e)
      setHidden(false)
    }
    const onInstalled = () => setHidden(true)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)

    const ua = window.navigator.userAgent
    const isIos = /iphone|ipad|ipod/i.test(ua) && !/crios|fxios/i.test(ua) // Safari only
    let timer
    if (isIos) {
      timer = setTimeout(() => { setIosHint(true); setHidden(false) }, 4000)
    }
    return () => {
      clearTimeout(timer)
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  // never get in the way on admin screens, checkout or login
  const quietPage = ['/checkout', '/login', '/cart', '/order-confirmation'].includes(pathname) || pathname.startsWith('/admin')
  if (hidden || quietPage) return null

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())) } catch { /* private mode */ }
    setHidden(true)
  }

  const install = async () => {
    if (!deferred) return
    deferred.prompt()
    await deferred.userChoice
    setDeferred(null)
    setHidden(true)
  }

  return (
    <div
      role="dialog"
      aria-label={t('Install the app')}
      className="fixed inset-x-3 z-40 mx-auto bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:bottom-[calc(0.75rem+env(safe-area-inset-bottom))] max-w-md rounded-2xl bg-slate-900 text-white shadow-2xl border border-slate-700 p-4 flex items-start gap-3"
    >
      <img src="/icons/icon-192.png" alt="" className="w-11 h-11 rounded-xl shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm">{t('Install our app')}</p>
        {iosHint && !deferred ? (
          <p className="text-xs text-slate-300 mt-0.5">
            {t('Tap')} <Share className="inline w-3.5 h-3.5 -mt-0.5" /> {t('Share, then')} <b>{t('Add to Home Screen')}</b>.
          </p>
        ) : (
          <p className="text-xs text-slate-300 mt-0.5">{t('Faster ordering and order tracking from your home screen.')}</p>
        )}
        {deferred && (
          <button onClick={install} className="mt-2 inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-slate-900 text-sm font-semibold px-4 py-1.5 rounded-lg">
            <Download className="w-4 h-4" /> {t('Install')}
          </button>
        )}
      </div>
      <button onClick={dismiss} aria-label={t('Not now')} className="text-slate-400 hover:text-white p-1 -m-1">
        <X className="w-5 h-5" />
      </button>
    </div>
  )
}
