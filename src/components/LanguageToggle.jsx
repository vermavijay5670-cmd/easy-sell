import { useLang } from '../context/LanguageContext'

// English | हिंदी switch for the header. The choice is remembered on this device.
// Wide screens get the two-part switch; very narrow phones get one small button that
// shows the language you can switch to, so the header still fits.
export default function LanguageToggle({ className = '' }) {
  const { lang, setLang, t } = useLang()
  const btn = (code, text, label) => (
    <button
      type="button"
      onClick={() => setLang(code)}
      aria-pressed={lang === code}
      aria-label={label}
      lang={code}
      className={`px-2.5 py-1.5 rounded-full text-xs font-bold leading-none transition-colors ${
        lang === code ? 'bg-amber-500 text-slate-900' : 'text-slate-300 hover:text-white'
      }`}
    >
      {text}
    </button>
  )
  const other = lang === 'hi' ? { code: 'en', text: 'EN', label: 'English' } : { code: 'hi', text: 'हिं', label: 'हिन्दी' }
  return (
    <>
      <div role="group" aria-label={t('Language')} className={`hidden min-[420px]:inline-flex items-center rounded-full bg-slate-800 border border-slate-600 p-0.5 ${className}`}>
        {btn('en', 'EN', 'English')}
        {btn('hi', 'हिं', 'हिन्दी')}
      </div>
      <button
        type="button"
        onClick={() => setLang(other.code)}
        aria-label={other.label}
        lang={other.code}
        className={`min-[420px]:hidden rounded-full bg-slate-800 border border-slate-600 px-2.5 py-2 text-xs font-bold leading-none text-amber-400 ${className}`}
      >
        {other.text}
      </button>
    </>
  )
}
