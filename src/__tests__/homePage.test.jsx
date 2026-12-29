import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { DEFAULT_HOME, DEFAULT_CATEGORIES } from '../context/SettingsContext'

const settingsState = { shopName: 'FreshSell', categories: DEFAULT_CATEGORIES, settings: { phone: '+91 98765 43210', hero_badge: 'Fresh', hero_title: 'Fresh Groceries\nDelivered', hero_subtitle: 'Order online', tagline: 'Fresh daily', home_content: DEFAULT_HOME, reviews: [] } }
vi.mock('../context/SettingsContext', async (orig) => ({ ...(await orig()), useSettings: () => settingsState }))
const productsState = { products: [] }
vi.mock('../context/ProductsContext', () => ({ useProducts: () => productsState }))
const lang = { t: (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? `{${k}}`), lang: 'en' }
vi.mock('../context/LanguageContext', () => ({ useLang: () => lang }))
vi.mock('../lib/useSeo', () => ({ useSeo: vi.fn() }))
vi.mock('../components/ProductCard', () => ({ default: () => null }))
import Home from '../pages/Home'

afterEach(() => cleanup())

describe('home page', () => {
  it('ends with the "why choose us" cards: the bottom "Planning a Party" banner is gone', () => {
    render(<MemoryRouter><Home /></MemoryRouter>)
    expect(screen.getByText('Fresh Every Day')).toBeTruthy()        // the cards are still there
    expect(screen.getByText('Pay on Delivery')).toBeTruthy()
    expect(screen.getByText('Bulk Orders for Parties')).toBeTruthy()
    expect(screen.queryByText(/Planning a Party or Bulk Order/)).toBeNull()
    expect(screen.queryByRole('link', { name: /Browse Catalogue/ })).toBeNull()
    const sections = document.querySelectorAll('section')
    expect(sections[sections.length - 1].textContent).toMatch(/Bulk Orders for Parties/) // the last block of the page
  })
})
