import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { validMrp, discountPercent } from '../lib/discount'
import { normalizeVariants, cleanVariantRows, listPrice } from '../lib/variants'

// ---------- shared mocks
let productsState, authState, dbRows, dbCalls
const fill = (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? `{${k}}`)
vi.mock('../context/ProductsContext', () => ({ useProducts: () => productsState }))
vi.mock('../context/CustomerAuthContext', () => ({ useCustomerAuth: () => authState }))
vi.mock('../context/LanguageContext', () => ({ useLang: () => ({ t: fill, localize: (o, k) => o[k] }) }))
vi.mock('../context/SettingsContext', () => ({
  useSettings: () => ({ shopName: 'Shop', settings: { categories: [{ id: 'shoes', name: 'Shoes', icon: '👟' }] } }),
}))
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }))
vi.mock('../lib/useSeo', () => ({ useSeo: () => {} }))
vi.mock('../components/ProductGallery', () => ({ default: () => null }))
vi.mock('../components/FavouriteButton', () => ({ default: () => null }))
vi.mock('../lib/supabase', () => ({
  supabaseConfigured: true,
  supabase: {
    from: () => ({
      select: () => ({ order: async () => ({ data: dbRows, error: null }) }),
      update: (row) => ({ eq: async (_c, id) => { dbCalls.push({ op: 'update', row, id }); return { error: null } } }),
      insert: async (rows) => { dbCalls.push({ op: 'insert', row: rows[0] }); return { error: null } },
    }),
    storage: { from: () => ({ remove: async () => ({}) }) },
  },
}))
import toast from 'react-hot-toast'
import AdminProducts from '../pages/Admin/AdminProducts'
import PriceTag from '../components/PriceTag'

const base = { category: 'shoes', unit: '1 pair', image: 'a.jpg', images: ['a.jpg'], active: true, variants: [] }
const SNEAKER = { ...base, id: 1, name: 'AeroVortexGlide', price: 1994, mrp: 4999, stock: 20 } // has an original price
const SANDAL = { ...base, id: 2, name: 'Plain Sandal', price: 400, stock: 10 }                  // never had one
const BOOT = {
  ...base, id: 3, name: 'Trail Boot', price: 15, mrp: 30, stock: 130,
  variants: [
    { id: 'v1', label: 'Single', price: 15, mrp: 30, bundle: 1 },
    { id: 'v50', label: 'Pack of 50', price: 337, bundle: 50 },
  ],
}

beforeEach(() => {
  localStorage.clear(); vi.clearAllMocks(); dbCalls = []
  dbRows = [SNEAKER, SANDAL, BOOT]
  productsState = { live: false, products: [SNEAKER, SANDAL, BOOT], refresh: vi.fn(), loading: false }
  authState = { customer: null }
})
afterEach(() => cleanup())

describe('original price maths', () => {
  it('works out the percentage off, and ignores an original price that is not higher', () => {
    expect(discountPercent(1994, 4999)).toBe(60)
    expect(discountPercent(50, 100)).toBe(50)
    expect(discountPercent(100, 100)).toBe(0)
    expect(discountPercent(100, 80)).toBe(0)
    expect(discountPercent(100, null)).toBe(0)
    expect(discountPercent(100, '')).toBe(0)
    expect(validMrp(1994, 4999)).toBe(4999)
    expect(validMrp(1994, 1000)).toBeNull()
    expect(validMrp(0, 1000)).toBeNull()
  })

  it('keeps an option\'s original price only when it is higher than its price', () => {
    const v = normalizeVariants([
      { id: 'a', label: 'A', price: 10, mrp: 25, bundle: 1 },
      { id: 'b', label: 'B', price: 10, mrp: 5, bundle: 1 },
      { id: 'c', label: 'C', price: 10, bundle: 1 },
    ])
    expect(v[0]).toEqual({ id: 'a', label: 'A', price: 10, bundle: 1, mrp: 25 })
    expect(v[1]).toEqual({ id: 'b', label: 'B', price: 10, bundle: 1 })
    expect(v[2]).toEqual({ id: 'c', label: 'C', price: 10, bundle: 1 })
  })

  it('checks the original price typed for an option', () => {
    expect(cleanVariantRows([{ label: 'A', price: '10', mrp: '25', bundle: '' }]).variants[0]).toMatchObject({ price: 10, mrp: 25 })
    expect(cleanVariantRows([{ label: 'A', price: '10', mrp: '', bundle: '' }]).variants[0]).not.toHaveProperty('mrp')
    expect(cleanVariantRows([{ label: 'A', price: '10', bundle: '' }]).variants[0]).not.toHaveProperty('mrp') // an old row without the field
    expect(cleanVariantRows([{ label: 'A', price: '10', mrp: '10', bundle: '' }]).error).toMatch(/original price must be higher/)
    expect(cleanVariantRows([{ label: 'A', price: '10', mrp: '4', bundle: '' }]).error).toMatch(/original price must be higher/)
    // a row with only an original price typed is not "untouched"
    expect(cleanVariantRows([{ label: '', price: '', mrp: '99', bundle: '' }]).error).toMatch(/enter a name/)
    expect(cleanVariantRows([{ label: '', price: '', mrp: '', bundle: '' }]).variants).toEqual([])
  })

  it('lists a product by its price, or by its cheapest option\'s price and original price', () => {
    expect(listPrice(SNEAKER)).toEqual({ price: 1994, mrp: 4999 })
    expect(listPrice(SANDAL)).toEqual({ price: 400, mrp: null })
    expect(listPrice(BOOT)).toEqual({ price: 15, mrp: 30 })
    expect(listPrice({ ...BOOT, variants: BOOT.variants.map(v => ({ ...v, mrp: undefined })) })).toEqual({ price: 15, mrp: null })
  })
})

describe('price display', () => {
  it('shows the price, the crossed-out original price and the green % off', () => {
    render(<PriceTag price={1994} mrp={4999} />)
    expect(screen.getByText('₹1,994')).toBeTruthy()
    const original = screen.getByText('₹4,999')
    expect(original.className).toContain('line-through')
    expect(screen.getByText('60% off').className).toContain('text-green')
  })

  it('shows only the price when there is no original price, or it is not higher', () => {
    const { rerender } = render(<PriceTag price={400} mrp={null} />)
    expect(screen.getByText('₹400')).toBeTruthy()
    expect(screen.queryByText(/% off/)).toBeNull()
    rerender(<PriceTag price={400} mrp={400} />)
    expect(screen.queryByText(/% off/)).toBeNull()
    rerender(<PriceTag price={400} mrp={300} />)
    expect(screen.queryByText(/% off/)).toBeNull()
    expect(document.querySelector('.line-through')).toBeNull()
  })

  it('can put "From" in front', () => {
    render(<PriceTag price={15} mrp={30} prefix="From" />)
    expect(screen.getByText('From')).toBeTruthy()
    expect(screen.getByText('50% off')).toBeTruthy()
  })
})

describe('admin product form: original price', () => {
  const open = async () => { await act(async () => { render(<MemoryRouter><AdminProducts /></MemoryRouter>) }) }
  const editRow = (name) => within(screen.getByText(name).closest('tr'))
  const price = (dialog) => within(dialog).getByLabelText(/^Price \(₹\)/)
  const original = (dialog) => within(dialog).getByLabelText(/^Original price/)

  it('shows the discount in the product list', async () => {
    await open()
    const row = editRow('AeroVortexGlide')
    expect(row.getByText('₹4999').className).toContain('line-through')
    expect(row.getAllByText(/₹1994/).length).toBeGreaterThan(0)
    expect(document.querySelectorAll('tbody .line-through')).toHaveLength(2) // the sneaker and the boot, not the sandal
  })

  it('shows a live preview of what customers will see and saves the original price', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(editRow('Plain Sandal').getByTitle('Edit'))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByText(/% off/)).toBeNull()
    await user.clear(price(dialog)); await user.type(price(dialog), '1994')
    await user.type(original(dialog), '4999')
    expect(within(dialog).getByText('60% off')).toBeTruthy()
    expect(within(dialog).getByText('₹4,999').className).toContain('line-through')
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
    expect(dbCalls[0].row.price).toBe(1994)
    expect(dbCalls[0].row.mrp).toBe(4999)
  })

  it('does not save an original price that is not higher than the price', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(editRow('Plain Sandal').getByTitle('Edit'))
    const dialog = screen.getByRole('dialog')
    await user.type(original(dialog), '300') // the price is 400
    expect(within(dialog).getByRole('alert').textContent).toMatch(/must be higher/)
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
    expect(dbCalls).toHaveLength(0)
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/original price must be higher/))
  })

  it('leaves the original price out of the save when there is none, so saving works before the SQL file is run', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(editRow('Plain Sandal').getByTitle('Edit'))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save Changes' }))
    expect(dbCalls[0].row).not.toHaveProperty('mrp')
  })

  it('clears an original price that was removed', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(editRow('AeroVortexGlide').getByTitle('Edit'))
    const dialog = screen.getByRole('dialog')
    expect(original(dialog).value).toBe('4999')
    await user.clear(original(dialog))
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
    expect(dbCalls[0].row.mrp).toBeNull()
  })

  it('saves an original price per option, and the product keeps the cheapest option\'s', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(editRow('Trail Boot').getByTitle('Edit'))
    const dialog = screen.getByRole('dialog')
    expect(original(dialog).disabled).toBe(true) // set per option instead
    expect(within(dialog).getByLabelText('Option 1 original price').value).toBe('30')
    expect(within(dialog).getByLabelText('Option 2 original price').value).toBe('')
    await user.type(within(dialog).getByLabelText('Option 2 original price'), '600')
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
    const row = dbCalls[0].row
    expect(row.variants.map(v => [v.label, v.price, v.mrp])).toEqual([['Single', 15, 30], ['Pack of 50', 337, 600]])
    expect(row.price).toBe(15)
    expect(row.mrp).toBe(30)
  })

  it('refuses an option whose original price is not higher', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(editRow('Trail Boot').getByTitle('Edit'))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Option 2 original price'), '300') // the option costs 337
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
    expect(dbCalls).toHaveLength(0)
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Pack of 50.*original price must be higher/))
  })
})

describe('product page: original price', () => {
  let ProductDetail
  const show = async (id) => {
    vi.doMock('../context/CartContext', () => ({ useCart: () => ({ cart: [], addToCart: vi.fn(), updateQuantity: vi.fn() }) }))
    ;({ default: ProductDetail } = await import('../pages/ProductDetail'))
    render(<MemoryRouter initialEntries={[`/products/${id}`]}><Routes><Route path="/products/:id" element={<ProductDetail />} /></Routes></MemoryRouter>)
  }
  beforeEach(() => { vi.resetModules() })

  it('shows the crossed-out price and % off for a product', async () => {
    await show(1)
    expect(screen.getByText('₹1,994', { selector: 'span.text-3xl' })).toBeTruthy()
    expect(screen.getByText('₹4,999').className).toContain('line-through')
    expect(screen.getByText('60% off')).toBeTruthy()
  })

  it('shows nothing extra for a product without an original price', async () => {
    await show(2)
    expect(screen.getByText('₹400', { selector: 'span.text-3xl' })).toBeTruthy()
    expect(screen.queryByText(/% off/)).toBeNull()
  })

  it('follows the option that is picked', async () => {
    const user = userEvent.setup()
    await show(3)
    expect(screen.getByText('50% off')).toBeTruthy() // the first option: 15 instead of 30
    await user.click(screen.getByRole('radio', { name: /Pack of 50/ }))
    expect(screen.getByText('₹337', { selector: 'span.text-3xl' })).toBeTruthy()
    expect(screen.queryByText(/% off/)).toBeNull() // this option has no original price
    await user.click(screen.getByRole('radio', { name: /Single/ }))
    expect(screen.getByText('50% off')).toBeTruthy()
  })
})
