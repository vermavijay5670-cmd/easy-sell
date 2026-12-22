import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

let settingsState
vi.mock('../context/SettingsContext', () => ({ useSettings: () => settingsState }))
vi.mock('../context/LanguageContext', () => ({ useLang: () => ({ t: (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? `{${k}}`), lang: 'en' }) }))
vi.mock('../lib/useSeo', () => ({ useSeo: vi.fn() }))
import { useSeo } from '../lib/useSeo'
import Terms from '../pages/Terms'
import Footer from '../components/Footer'

const show = (ui = <Terms />) => render(<MemoryRouter>{ui}</MemoryRouter>)
afterEach(() => cleanup())

describe('Terms & Conditions page', () => {
  it('has the title, the date, a short summary and numbered sections', () => {
    settingsState = { shopName: 'Apna Bazaar', settings: {} }
    show()
    expect(screen.getByRole('heading', { level: 1, name: 'Terms & Conditions' })).toBeTruthy()
    expect(screen.getByText(/Last updated:/)).toBeTruthy()
    expect(screen.getByLabelText('In short')).toBeTruthy()
    const headings = screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)
    expect(headings.length).toBe(15)
    expect(headings[0]).toBe('1. About these terms')
    expect(headings.join('|')).toMatch(/Payment: Cash on Delivery/)
    expect(headings.join('|')).toMatch(/Cancelling an order/)
    expect(headings.join('|')).toMatch(/Your information and privacy/)
  })

  it('uses the shop name from the settings', () => {
    settingsState = { shopName: 'Apna Bazaar', settings: {} }
    show()
    expect(screen.getAllByText(/Apna Bazaar/).length).toBeGreaterThan(2)
    expect(useSeo).toHaveBeenCalledWith(expect.objectContaining({ title: 'Terms & Conditions', path: '/terms' }))
  })

  it('shows the shop\'s contact details, and says so when there are none yet', () => {
    settingsState = { shopName: 'Apna Bazaar', settings: { phone: '+91 98765 43210', email: 'hello@apna.in', address: 'Main Road\nPatna' } }
    const { unmount } = show()
    const contact = screen.getByRole('region', { name: /Contact us and complaints/ })
    expect(within(contact).getByRole('link', { name: '+91 98765 43210' }).getAttribute('href')).toBe('tel:+919876543210')
    expect(within(contact).getByRole('link', { name: 'hello@apna.in' }).getAttribute('href')).toBe('mailto:hello@apna.in')
    expect(within(contact).getByText(/Main Road/)).toBeTruthy()
    unmount()
    settingsState = { shopName: 'Apna Bazaar', settings: {} }
    show()
    expect(screen.getByText(/once the shop adds them/)).toBeTruthy()
  })

  it('says the same things the shop really does: cash on delivery only, free delivery, cancel until confirmed', () => {
    settingsState = { shopName: 'Apna Bazaar', settings: {} }
    show()
    const text = document.body.textContent
    expect(text).toMatch(/Cash on Delivery is the only payment method/)
    expect(text).toMatch(/Delivery is free/)
    expect(text).toMatch(/while its status is Pending/)
  })
})

describe('link to the terms', () => {
  it('is in the footer', () => {
    settingsState = { shopName: 'Apna Bazaar', settings: {} }
    show(<Footer />)
    expect(screen.getByRole('link', { name: 'Terms & Conditions' }).getAttribute('href')).toBe('/terms')
  })
})
