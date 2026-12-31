import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, waitFor, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

let dbRow, productRows, updateError = null
const savedRows = [] // what the page wrote to shop_settings
const storage = vi.hoisted(() => ({ upload: vi.fn(), remove: vi.fn(), getPublicUrl: vi.fn() })) // the photo storage
vi.mock('../lib/supabase', () => ({
  supabaseConfigured: true,
  supabase: {
    from: (t) => t === 'shop_settings'
      ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: dbRow }) }) }), update: (row) => { savedRows.push(row); return { eq: () => ({ select: async () => ({ data: updateError ? null : [{}], error: updateError }) }) } } }
      : { select: async () => ({ data: productRows }) },
    storage: { from: () => storage },
  },
}))
vi.mock('../lib/image', () => ({ resizeImage: vi.fn(async () => new Blob(['x'], { type: 'image/jpeg' })) }))
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }))
import toast from 'react-hot-toast'
import { SettingsProvider, useSettings, DEFAULT_CATEGORIES, DEFAULT_HOME } from '../context/SettingsContext'
import AdminSettings from '../pages/Admin/AdminSettings'

beforeEach(() => { localStorage.clear(); vi.clearAllMocks() })
afterEach(() => cleanup())

const base = { shop_name: 'Shop', phone: '', email: '', address: '', tagline: 't', instagram: '', facebook: '', whatsapp: '', testimonials: [], hero_badge: 'b', hero_title: 'T', hero_subtitle: 's' }

describe('settings defaults', () => {
  it('a fresh database row falls back to the built-in shop defaults, but keeps blank contact details blank', async () => {
    dbRow = { ...base, shop_name: 'Vikash Kirana Store', tagline: '', categories: null, hero_badge: '', hero_title: '', hero_subtitle: '' }
    let s
    const P = () => { s = useSettings(); return null }
    await act(async () => { render(<SettingsProvider><P /></SettingsProvider>) })
    expect(s.shopName).toBe('Vikash Kirana Store')
    expect(s.settings.categories).toEqual(DEFAULT_CATEGORIES)
    expect(s.categories[0].id).toBe('all')
    expect(s.settings.hero_title).toMatch(/Fresh Groceries/)
    expect(s.settings.phone).toBe('')
    expect(s.settings.address).toBe('')
  })

  it('saved categories and banner text are used', async () => {
    dbRow = { ...base, categories: [{ id: 'a', name: 'A', icon: '🅰️' }], hero_title: 'T1\nT2' }
    let s
    const P = () => { s = useSettings(); return null }
    await act(async () => { render(<SettingsProvider><P /></SettingsProvider>) })
    expect(s.settings.categories).toEqual([{ id: 'a', name: 'A', icon: '🅰️' }])
    expect(s.settings.hero_title).toBe('T1\nT2')
  })
})

describe('home page text', () => {
  const load = async (row) => {
    dbRow = row
    let s
    const P = () => { s = useSettings(); return null }
    await act(async () => { render(<SettingsProvider><P /></SettingsProvider>) })
    return s.settings.home_content
  }

  it('uses the standard texts when nothing is saved', async () => {
    expect(await load({ ...base, home_content: null })).toEqual(DEFAULT_HOME)
  })

  it('uses saved texts, and standard ones for blank or missing fields', async () => {
    const h = await load({ ...base, home_content: { featured_title: 'Best Sellers', reviews_title: '   ', why_items: [{ title: 'Own card', desc: '' }] } })
    expect(h.featured_title).toBe('Best Sellers')
    expect(h.reviews_title).toBe(DEFAULT_HOME.reviews_title)
    expect(h).not.toHaveProperty('cta_title') // the bottom banner no longer exists
    expect(h.why_items[0]).toEqual({ title: 'Own card', desc: DEFAULT_HOME.why_items[0].desc })
    expect(h.why_items[2]).toEqual(DEFAULT_HOME.why_items[2])
  })
})

describe('Shop Settings page', () => {
  const setup = async (row, products = []) => {
    dbRow = row; productRows = products
    await act(async () => { render(<MemoryRouter><SettingsProvider><AdminSettings /></SettingsProvider></MemoryRouter>) })
  }

  it('lets the admin change home page texts and save them', async () => {
    const user = userEvent.setup()
    await setup({ ...base, categories: [{ id: 'a', name: 'A', icon: '🅰️' }], home_content: null })
    const btn = screen.getByLabelText('Main button')
    expect(btn.value).toBe(DEFAULT_HOME.hero_button)
    await user.clear(btn)
    await user.type(btn, 'Shop Now')
    await user.click(screen.getByRole('button', { name: /save changes/i }))
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
  })

  it('no longer has the "Planning a Party" banner boxes, and saving does not write them again', async () => {
    savedRows.length = 0
    const user = userEvent.setup()
    // a shop that saved banner texts in the past: they are ignored and dropped on the next save
    await setup({ ...base, categories: [{ id: 'a', name: 'A', icon: '🅰️' }], home_content: { cta_title: 'Old banner', cta_text: 'Old text', cta_button: 'Old button', hero_button: 'Shop Now' } })
    expect(screen.queryByText(/Bottom call-to-action/i)).toBeNull()
    expect(document.getElementById('home-cta-title')).toBeNull()
    expect(document.getElementById('home-cta-text')).toBeNull()
    expect(document.getElementById('home-cta-button')).toBeNull()
    expect(screen.getByLabelText('Main button').value).toBe('Shop Now') // the other saved texts are kept
    await user.type(screen.getByLabelText('Main button'), '!')
    await user.click(screen.getByRole('button', { name: /save changes/i }))
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(JSON.stringify(savedRows)).not.toMatch(/cta_/)
  })

  it('adds a category and saves it with a generated, unique id', async () => {
    const user = userEvent.setup()
    await setup({ ...base, categories: [{ id: 'rice-and-atta', name: 'Rice and Atta', icon: '🌾' }] })
    await user.click(screen.getAllByRole('button', { name: /^add$/i })[0])
    const names = screen.getAllByLabelText('Category name')
    expect(names).toHaveLength(2)
    await user.type(names[1], 'Rice & Atta')
    await user.click(screen.getByRole('button', { name: /save changes/i }))
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('refuses an empty category name', async () => {
    const user = userEvent.setup()
    await setup({ ...base, categories: [{ id: 'a', name: 'Dal', icon: '🫘' }] })
    await user.type(screen.getAllByLabelText('Category name')[0], '{Backspace}{Backspace}{Backspace}')
    await user.click(screen.getByRole('button', { name: /save changes/i }))
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/needs a name/))
  })

  it('does not allow removing a category that still has products', async () => {
    await setup({ ...base, categories: [{ id: 'dal', name: 'Dal', icon: '🫘' }, { id: 'oil', name: 'Oil', icon: '🫒' }] }, [{ category: 'dal' }, { category: 'dal' }])
    await waitFor(() => expect(screen.getAllByLabelText('Remove category')[0].disabled).toBe(true))
    expect(screen.getAllByLabelText('Remove category')[1].disabled).toBe(false)
  })

  it('every settings input has a label (accessibility)', async () => {
    await setup({ ...base, categories: [{ id: 'a', name: 'A', icon: '🅰️' }] })
    expect(screen.getByLabelText('Shop Name')).toBeTruthy()
    expect(screen.getByLabelText('Phone')).toBeTruthy()
    expect(screen.getByLabelText('Email')).toBeTruthy()
  })
})

describe('category pictures', () => {
  const OLD = 'https://files.test/storage/v1/object/public/product-images/categories/old-pic.jpg'
  const cats = [{ id: 'veg', name: 'Vegetables', icon: '🥦' }, { id: 'fruit', name: 'Fruits', icon: '🍎', image: OLD }]
  const photo = new File(['x'], 'veg.png', { type: 'image/png' })
  const setup = async (categories = cats) => {
    dbRow = { ...base, categories, home_content: null }; productRows = []; savedRows.length = 0; updateError = null
    await act(async () => { render(<MemoryRouter><SettingsProvider><AdminSettings /></SettingsProvider></MemoryRouter>) })
  }
  const save = (user) => user.click(screen.getByRole('button', { name: /save changes/i }))
  beforeEach(() => {
    vi.clearAllMocks()
    storage.upload.mockResolvedValue({ error: null }); storage.remove.mockResolvedValue({})
    storage.getPublicUrl.mockImplementation((path) => ({ data: { publicUrl: `https://files.test/storage/v1/object/public/product-images/${path}` } }))
    URL.createObjectURL = vi.fn(() => 'blob:preview'); URL.revokeObjectURL = vi.fn()
  })

  it('shows the saved picture of a category, and an empty slot for one without', async () => {
    await setup()
    expect(document.querySelector(`img[src="${OLD}"]`)).toBeTruthy()
    expect(screen.getByLabelText('Picture for Vegetables')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Remove picture of Vegetables' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Remove picture of Fruits' })).toBeTruthy()
  })

  it('previews a chosen picture, uploads it when saving, and saves its address with the category', async () => {
    const user = userEvent.setup()
    await setup()
    expect(screen.getByRole('button', { name: /save changes/i }).disabled).toBe(true) // nothing changed yet
    await user.upload(screen.getByLabelText('Picture for Vegetables'), photo)
    expect(document.querySelector('img[src="blob:preview"]')).toBeTruthy()          // previewed straight away
    expect(storage.upload).not.toHaveBeenCalled()                                    // but not uploaded before saving
    expect(screen.getByRole('button', { name: /save changes/i }).disabled).toBe(false) // a new picture counts as a change
    await save(user)
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    const [path, blob, opts] = storage.upload.mock.calls[0]
    expect(path).toMatch(/^categories\/\d+-[a-z0-9]+\.jpg$/)
    expect(blob).toBeInstanceOf(Blob)
    expect(opts).toMatchObject({ contentType: 'image/jpeg' })
    const saved = savedRows[0].categories
    expect(saved[0]).toEqual({ id: 'veg', name: 'Vegetables', icon: '🥦', image: `https://files.test/storage/v1/object/public/product-images/${path}` })
    expect(saved[1].image).toBe(OLD)                                                 // the other category keeps its picture
    expect(JSON.stringify(saved)).not.toContain('blob:')                             // nothing temporary is ever saved
    expect(storage.remove).not.toHaveBeenCalled()                                    // nothing was replaced
  })

  it('deletes the old picture file after it is replaced', async () => {
    const user = userEvent.setup()
    await setup()
    await user.upload(screen.getByLabelText('Picture for Fruits'), photo)
    await save(user)
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(storage.remove).toHaveBeenCalledWith(['categories/old-pic.jpg'])
    expect(savedRows[0].categories[1].image).not.toBe(OLD)
  })

  it('removes a picture: the category is saved without one and its file is deleted', async () => {
    const user = userEvent.setup()
    await setup()
    await user.click(screen.getByRole('button', { name: 'Remove picture of Fruits' }))
    expect(document.querySelector(`img[src="${OLD}"]`)).toBeNull()
    await save(user)
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(storage.upload).not.toHaveBeenCalled()
    expect(savedRows[0].categories[1]).toEqual({ id: 'fruit', name: 'Fruits', icon: '🍎' }) // no empty "image" key left behind
    expect(storage.remove).toHaveBeenCalledWith(['categories/old-pic.jpg'])
  })

  it('deletes the picture of a category that is removed', async () => {
    const user = userEvent.setup()
    await setup()
    await user.click(screen.getAllByRole('button', { name: 'Remove category' })[1]) // the Fruits row
    await save(user)
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(storage.remove).toHaveBeenCalledWith(['categories/old-pic.jpg'])
  })

  it('does not keep the new file when saving fails, and keeps the old picture', async () => {
    const user = userEvent.setup()
    await setup()
    updateError = new Error('database is down')
    await user.upload(screen.getByLabelText('Picture for Fruits'), photo)
    await save(user)
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/database is down/)))
    const uploadedPath = storage.upload.mock.calls[0][0]
    expect(storage.remove).toHaveBeenCalledWith([uploadedPath])                      // the file just uploaded is cleaned up
    expect(storage.remove).not.toHaveBeenCalledWith(['categories/old-pic.jpg'])      // the old one is still in use
  })

  it('explains an upload problem and saves nothing', async () => {
    const user = userEvent.setup()
    await setup()
    storage.upload.mockResolvedValue({ error: { message: 'Bucket not found' } })
    await user.upload(screen.getByLabelText('Picture for Vegetables'), photo)
    await save(user)
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Picture upload failed: Bucket not found/)))
    expect(savedRows).toHaveLength(0)
  })

  it('refuses a file that is not a photo', async () => {
    await setup()
    const input = screen.getByLabelText('Picture for Vegetables')
    await act(async () => { Object.defineProperty(input, 'files', { value: [new File(['x'], 'notes.txt', { type: 'text/plain' })], configurable: true }); input.dispatchEvent(new Event('change', { bubbles: true })) })
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/choose a photo/i))
    expect(document.querySelector('img[src="blob:preview"]')).toBeNull()
  })

  it('never uses a picture address that is not https', async () => {
    await setup([{ id: 'veg', name: 'Vegetables', icon: '🥦', image: 'javascript:alert(1)' }, { id: 'f', name: 'Fruits', icon: '🍎', image: 'http://insecure.test/a.jpg' }])
    expect(document.querySelectorAll('img[src^="javascript"], img[src^="http:"]')).toHaveLength(0)
  })
})
