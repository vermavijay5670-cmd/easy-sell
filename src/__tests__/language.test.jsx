import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import fs from 'node:fs'
import path from 'node:path'
import { LanguageProvider, useLang, translate } from '../context/LanguageContext'
import LanguageToggle from '../components/LanguageToggle'
import { hi } from '../i18n/hi'
import { DEFAULT_HOME, DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from '../context/SettingsContext'

afterEach(() => { cleanup(); localStorage.clear(); document.documentElement.lang = 'en' })

function Sample() {
  const { t, localize } = useLang()
  return (
    <div>
      <LanguageToggle />
      <p data-testid="a">{t('Add to Cart')}</p>
      <p data-testid="b">{t('{name} added to cart!', { name: 'Plate' })}</p>
      <p data-testid="c">{t('A text nobody translated')}</p>
      <p data-testid="d">{localize({ name: 'Plate', name_hi: 'प्लेट' }, 'name')}</p>
      <p data-testid="e">{localize({ name: 'Plate', name_hi: '' }, 'name')}</p>
    </div>
  )
}

const hiButton = () => screen.getAllByRole('button', { name: 'हिन्दी' })[0]
const enButton = () => screen.getAllByRole('button', { name: 'English' })[0]

describe('language switch', () => {
  it('starts in English and switches the whole page to Hindi and back', () => {
    render(<LanguageProvider><Sample /></LanguageProvider>)
    expect(screen.getByTestId('a').textContent).toBe('Add to Cart')
    expect(screen.getByTestId('d').textContent).toBe('Plate')
    fireEvent.click(hiButton())
    expect(screen.getByTestId('a').textContent).toBe('कार्ट में जोड़ें')
    expect(screen.getByTestId('b').textContent).toBe('Plate कार्ट में जोड़ा गया!')
    expect(screen.getByTestId('d').textContent).toBe('प्लेट')
    expect(document.documentElement.lang).toBe('hi')
    fireEvent.click(enButton())
    expect(screen.getByTestId('a').textContent).toBe('Add to Cart')
    expect(document.documentElement.lang).toBe('en')
  })

  it('keeps English for texts without a Hindi version or without a Hindi product name', () => {
    localStorage.setItem('site_language', 'hi')
    render(<LanguageProvider><Sample /></LanguageProvider>)
    expect(screen.getByTestId('c').textContent).toBe('A text nobody translated')
    expect(screen.getByTestId('e').textContent).toBe('Plate')
  })

  it('remembers the choice on this device', () => {
    const { unmount } = render(<LanguageProvider><Sample /></LanguageProvider>)
    fireEvent.click(hiButton())
    expect(localStorage.getItem('site_language')).toBe('hi')
    unmount()
    render(<LanguageProvider><Sample /></LanguageProvider>)
    expect(screen.getByTestId('a').textContent).toBe('कार्ट में जोड़ें')
  })

  it('fills in {placeholders} and leaves unknown ones alone', () => {
    expect(translate('en', 'Hi {a} and {b}', { a: 'X' })).toBe('Hi X and {b}')
  })
})

describe('Hindi texts are complete', () => {
  const placeholders = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',')

  it('keeps the same {placeholders} as the English text', () => {
    for (const [en, h] of Object.entries(hi)) expect(placeholders(h), en).toBe(placeholders(en))
  })

  it('has a Hindi text for every t(\'...\') in the customer pages', () => {
    const root = path.resolve(__dirname, '..')
    const files = []
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
      const p = path.join(d, e.name)
      if (e.isDirectory()) { if (!['__tests__', 'Admin', 'i18n'].includes(e.name)) walk(p) } else if (/\.jsx?$/.test(e.name) && e.name !== 'AdminLayout.jsx') files.push(p)
    })
    walk(root)
    const missing = []
    for (const f of files) {
      const src = fs.readFileSync(f, 'utf8')
      for (const m of src.matchAll(/\bt\(\s*(['"])((?:\\.|(?!\1).)*)\1/g)) {
        const key = m[2].replace(/\\'/g, "'").replace(/\\n/g, '\n')
        if (/^(x\{\w+\}|\S+@\S+)$/.test(key)) continue // quantities and sample e-mail addresses read the same in every language
        if (!(key in hi)) missing.push(`${path.basename(f)}: ${key}`)
      }
    }
    expect(missing).toEqual([])
  })

  it('translates the built-in home page, hero, footer and category texts', () => {
    const texts = [
      ...Object.entries(DEFAULT_HOME).flatMap(([k, v]) => k === 'why_items' ? v.flatMap(i => [i.title, i.desc]) : [v]),
      ...DEFAULT_CATEGORIES.map(c => c.name),
      DEFAULT_SETTINGS.hero_badge, DEFAULT_SETTINGS.hero_title, DEFAULT_SETTINGS.hero_subtitle, DEFAULT_SETTINGS.tagline,
    ]
    expect(texts.filter(x => !(x in hi))).toEqual([])
  })
})
