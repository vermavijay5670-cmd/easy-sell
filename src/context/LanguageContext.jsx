import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { hi } from '../i18n/hi'

// English is the default. When a customer switches to Hindi, every text that goes through t() is
// looked up in src/i18n/hi.js. A text that has no Hindi entry simply stays in English.
const KEY = 'site_language'
export const LANGUAGES = ['en', 'hi']

export function interpolate(text, vars) {
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (m, k) => (k in vars && vars[k] != null ? vars[k] : m))
}

export function translate(lang, text, vars) {
  if (typeof text !== 'string') return text
  const s = lang === 'hi' ? (hi[text] ?? text) : text
  return interpolate(s, vars)
}

const initial = () => {
  try {
    const saved = localStorage.getItem(KEY)
    if (LANGUAGES.includes(saved)) return saved
  } catch { /* private mode */ }
  return 'en'
}

// outside a provider (small tests, error screens) everything just stays English
const fallback = { lang: 'en', isHi: false, setLang: () => {}, t: (text, vars) => translate('en', text, vars), localize: (p, f) => p?.[f] }
const LanguageContext = createContext(fallback)

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(initial)

  const setLang = useCallback((next) => {
    if (!LANGUAGES.includes(next)) return
    setLangState(next)
    try { localStorage.setItem(KEY, next) } catch { /* private mode */ }
  }, [])

  // screen readers, browser translate prompts and hyphenation all rely on the page language
  useEffect(() => { document.documentElement.lang = lang === 'hi' ? 'hi' : 'en' }, [lang])

  const value = useMemo(() => ({
    lang,
    isHi: lang === 'hi',
    setLang,
    t: (text, vars) => translate(lang, text, vars),
    // a product's own Hindi text (field "name_hi" for "name"), if the admin wrote one
    localize: (obj, field) => (lang === 'hi' && obj?.[`${field}_hi`]) || obj?.[field],
  }), [lang, setLang])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export const useLang = () => useContext(LanguageContext)
