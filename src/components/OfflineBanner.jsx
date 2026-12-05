import { useEffect, useState } from 'react'
import { WifiOff } from 'lucide-react'
import { useLang } from '../context/LanguageContext'

// Thin bar shown when the phone has no internet, so a failed order or empty list is understood.
export default function OfflineBanner() {
  const { t } = useLang()
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [])
  if (online) return null
  return (
    <div role="status" className="bg-amber-500 text-slate-900 text-sm font-medium px-4 py-2 flex items-center justify-center gap-2">
      <WifiOff className="w-4 h-4" /> {t('You are offline. Orders and prices need an internet connection.')}
    </div>
  )
}
