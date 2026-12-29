import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { shareApp } from '../lib/share'

const ARGS = { title: 'FreshSell', text: 'Order fresh groceries', url: 'https://freshsell.in' }
const setNav = (props) => {
  for (const k of ['share', 'clipboard']) Object.defineProperty(navigator, k, { value: undefined, configurable: true })
  for (const [k, v] of Object.entries(props)) Object.defineProperty(navigator, k, { value: v, configurable: true })
}
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('sharing the shop link', () => {
  it('opens the phone\'s share sheet when it has one', async () => {
    const share = vi.fn().mockResolvedValue()
    setNav({ share })
    expect(await shareApp(ARGS)).toBe('shared')
    expect(share).toHaveBeenCalledWith(ARGS)
  })

  it('does nothing more when the customer closes the share sheet', async () => {
    const clipboard = { writeText: vi.fn() }
    setNav({ share: vi.fn().mockRejectedValue(Object.assign(new Error('closed'), { name: 'AbortError' })), clipboard })
    expect(await shareApp(ARGS)).toBe('cancelled')
    expect(clipboard.writeText).not.toHaveBeenCalled()
  })

  it('copies the link when there is no share sheet (a computer)', async () => {
    const clipboard = { writeText: vi.fn().mockResolvedValue() }
    setNav({ clipboard })
    expect(await shareApp(ARGS)).toBe('copied')
    expect(clipboard.writeText).toHaveBeenCalledWith('https://freshsell.in')
  })

  it('copies the link when the share sheet breaks for another reason', async () => {
    const clipboard = { writeText: vi.fn().mockResolvedValue() }
    setNav({ share: vi.fn().mockRejectedValue(new Error('not allowed')), clipboard })
    expect(await shareApp(ARGS)).toBe('copied')
  })

  it('has an old-fashioned way to copy, and says so when nothing works', async () => {
    setNav({ clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) } })
    document.execCommand = vi.fn(() => true)
    expect(await shareApp(ARGS)).toBe('copied')
    document.execCommand = vi.fn(() => false)
    expect(await shareApp(ARGS)).toBe('failed')
    expect(document.querySelector('textarea')).toBeNull() // the helper box is always removed again
  })
})

// ---------- the Share row in the customer Settings menu
vi.mock('../context/CustomerAuthContext', () => ({ useCustomerAuth: () => authState }))
const authState = { customer: null, signOut: vi.fn() }
const settingsState = { shopName: 'FreshSell', settings: {} }
vi.mock('../context/SettingsContext', () => ({ useSettings: () => settingsState }))
const lang = { t: (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? `{${k}}`), lang: 'en' }
vi.mock('../context/LanguageContext', () => ({ useLang: () => lang }))
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }))
import toast from 'react-hot-toast'
import SettingsSheet from '../components/SettingsSheet'

describe('Settings menu: Share', () => {
  beforeEach(() => { vi.clearAllMocks() })
  const open = () => render(<MemoryRouter><SettingsSheet open onClose={() => {}} /></MemoryRouter>)

  it('has a "Share FreshSell" row that shares the shop link', async () => {
    const share = vi.fn().mockResolvedValue()
    const user = userEvent.setup()
    setNav({ share })
    open()
    await user.click(screen.getByRole('button', { name: /Share FreshSell/ }))
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    const sent = share.mock.calls[0][0]
    expect(sent.title).toBe('FreshSell')
    expect(sent.url).toBe(window.location.origin) // the address the shop is opened on
    expect(sent.text).toMatch(/FreshSell/)
    expect(toast.success).not.toHaveBeenCalled() // the share sheet is feedback enough
  })

  it('copies the link and tells the customer when the phone cannot share', async () => {
    const clipboard = { writeText: vi.fn().mockResolvedValue() }
    const user = userEvent.setup() // (it installs its own clipboard, so ours is set afterwards)
    setNav({ clipboard })
    open()
    await user.click(screen.getByRole('button', { name: /Share FreshSell/ }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/Link copied/)))
    expect(clipboard.writeText).toHaveBeenCalledWith(window.location.origin)
  })

  it('says so when nothing works', async () => {
    const user = userEvent.setup()
    setNav({ clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) } })
    document.execCommand = vi.fn(() => false)
    open()
    await user.click(screen.getByRole('button', { name: /Share FreshSell/ }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Could not share/)))
  })
})
