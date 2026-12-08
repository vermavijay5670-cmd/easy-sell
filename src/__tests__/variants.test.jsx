import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { cleanVariantRows, cartKey, keyOf, priceRange, defaultVariant, maxQty, unitsUsed, optionAvailable } from '../lib/variants'

// ---------- shared mocks
let productsState, authState, cartApi, dbRows, dbCalls
const fill = (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? `{${k}}`)
vi.mock('../context/ProductsContext', () => ({ useProducts: () => productsState }))
vi.mock('../context/CustomerAuthContext', () => ({ useCustomerAuth: () => authState }))
vi.mock('../context/LanguageContext', () => ({ useLang: () => ({ t: fill, localize: (o, k) => o[k] }) }))
vi.mock('../context/SettingsContext', () => ({
  useSettings: () => ({ shopName: 'Shop', settings: { categories: [{ id: 'plates', name: 'Plates', icon: '🔩' }] } }),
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
import { CartProvider, useCart } from '../context/CartContext'
import AdminProducts from '../pages/Admin/AdminProducts'

// one stock (130 single units) shared by three options: a single piece, a bundle of 50, a bundle of 100
const PLATE = {
  id: 1, name: 'Punched Plate', category: 'plates', unit: '1x25', image: 'a.jpg', images: ['a.jpg'], active: true,
  price: 15, stock: 130,
  variants: [
    { id: 'v1', label: '1 x 25', price: 15, bundle: 1 },
    { id: 'v50', label: '1x25 x 50', price: 337, bundle: 50 },
    { id: 'v100', label: '1x25 x 100', price: 668, bundle: 100 },
  ],
}
const PLAIN = { id: 2, name: 'Plain Sheet', category: 'plates', unit: '1 pc', image: 'b.jpg', images: ['b.jpg'], active: true, price: 40, stock: 10, variants: [] }

beforeEach(() => {
  localStorage.clear(); vi.clearAllMocks(); dbCalls = []
  dbRows = [PLATE, PLAIN]
  productsState = { live: false, products: [PLATE, PLAIN], refresh: vi.fn(), loading: false }
  authState = { customer: null }
})
afterEach(() => cleanup())

// ---------- helpers
describe('option helpers', () => {
  it('checks the rows typed by the admin', () => {
    expect(cleanVariantRows([{ label: '', price: '', bundle: '' }]).variants).toEqual([])
    expect(cleanVariantRows([{ label: '', price: '5', bundle: '1' }]).error).toMatch(/enter a name/)
    expect(cleanVariantRows([{ label: '50', price: '0', bundle: '50' }]).error).toMatch(/valid price/)
    expect(cleanVariantRows([{ label: '50', price: '5', bundle: '0' }]).error).toMatch(/whole number/)
    expect(cleanVariantRows([{ label: '50', price: '5', bundle: '2.5' }]).error).toMatch(/whole number/)
    expect(cleanVariantRows([{ label: '50', price: '5', bundle: '1' }, { label: '50 ', price: '6', bundle: '1' }]).error).toMatch(/both called/)
    const ok = cleanVariantRows([{ id: 'keep', label: ' x50 ', price: '337.5', bundle: '50' }, { label: 'single', price: '9', bundle: '' }])
    expect(ok.variants[0]).toEqual({ id: 'keep', label: 'x50', price: 337.5, bundle: 50 })
    expect(ok.variants[1].id).toBeTruthy()
    expect(ok.variants[1].bundle).toBe(1) // empty means a single unit
  })

  it('keys cart lines, finds the price range and the units taken from the one stock', () => {
    expect(cartKey(7)).toBe(7)
    expect(keyOf({ id: 7 })).toBe(7)
    expect(keyOf({ id: 7, variantId: 'v50' })).toBe('7:v50')
    expect(priceRange(PLATE)).toEqual({ min: 15, max: 668, varies: true })
    expect(priceRange(PLAIN)).toEqual({ min: 40, max: 40, varies: false })
    expect(maxQty(130, 50)).toBe(2)
    expect(maxQty(130, 50, 100)).toBe(0)
    expect(maxQty(49, 50)).toBe(0)
    expect(optionAvailable(PLATE, PLATE.variants[2])).toBe(1)
    expect(optionAvailable(PLATE, undefined)).toBe(130)
    const lines = [{ id: 1, variantId: 'v50', bundle: 50, quantity: 2 }, { id: 1, variantId: 'v1', bundle: 1, quantity: 3 }, { id: 2, quantity: 9 }]
    expect(unitsUsed(lines, 1)).toBe(103)
    expect(unitsUsed(lines, 1, '1:v50')).toBe(3)
  })

  it('opens on the first option that the remaining stock can still cover', () => {
    expect(defaultVariant({ ...PLATE, stock: 130 }).id).toBe('v1')
    expect(defaultVariant({ ...PLATE, variants: PLATE.variants.slice(1), stock: 70 }).id).toBe('v50')
    expect(defaultVariant({ ...PLATE, variants: PLATE.variants.slice(1), stock: 10 }).id).toBe('v50') // nothing fits: first one, shown sold out
  })
})

// ---------- cart
describe('cart with options', () => {
  const mount = async () => { await act(async () => { render(<CartProvider><Probe /></CartProvider>) }) }
  const Probe = () => { cartApi = useCart(); return null }
  const [one, b50, b100] = PLATE.variants

  it('keeps each option as its own line, priced per bundle', async () => {
    await mount()
    await act(async () => { cartApi.addToCart(PLATE, one) })
    await act(async () => { cartApi.addToCart(PLATE, b50) })
    await act(async () => { cartApi.addToCart(PLATE, b50) })
    expect(cartApi.cart.map(i => [i.id, i.variantId, i.variant, i.price, i.bundle, i.quantity])).toEqual([
      [1, 'v1', '1 x 25', 15, 1, 1], [1, 'v50', '1x25 x 50', 337, 50, 2]])
    expect(cartApi.cartTotal).toBe(15 + 674)
    expect(cartApi.cart[0].variants).toBeUndefined() // the option list is not copied into the cart
  })

  it('all options draw from the product\'s one stock, and each line shows what it can still reach', async () => {
    await mount()
    await act(async () => { cartApi.addToCart(PLATE, b100) }) // 100 of 130 used
    await act(async () => { cartApi.addToCart(PLATE, b50) })   // 50 more would be 150
    expect(cartApi.cart.map(i => i.variantId)).toEqual(['v100'])
    expect(toast.error).toHaveBeenCalledWith('Not enough stock left for this option')
    for (let n = 0; n < 31; n++) await act(async () => { cartApi.addToCart(PLATE, one) }) // the 31st single does not fit
    expect(cartApi.cart.find(i => i.variantId === 'v1').quantity).toBe(30)
    expect(toast.error).toHaveBeenCalledWith('Only 30 available')
    // the most each line can be: 100-bundle 1 (30 units left is not enough for another), singles 30
    expect(cartApi.cart.map(i => [i.variantId, i.stock])).toEqual([['v100', 1], ['v1', 30]])
  })

  it('changing one line makes room, or takes it, for the others', async () => {
    await mount()
    await act(async () => { cartApi.addToCart(PLATE, b50) })
    await act(async () => { cartApi.addToCart(PLATE, one) })
    await act(async () => { cartApi.updateQuantity('1:v50', 2) }) // 100 units, 30 left for singles
    expect(cartApi.cart.find(i => i.variantId === 'v1').stock).toBe(30)
    await act(async () => { cartApi.updateQuantity('1:v50', 3) }) // 150 would not fit
    expect(cartApi.cart.find(i => i.variantId === 'v50').quantity).toBe(2)
    expect(toast.error).toHaveBeenCalledWith('Only 2 available')
    await act(async () => { cartApi.removeFromCart('1:v50') })
    expect(cartApi.cart.map(i => [i.variantId, i.stock])).toEqual([['v1', 130]])
  })

  it('refuses a product with options when none is chosen', async () => {
    await mount()
    await act(async () => { cartApi.addToCart(PLATE) })
    expect(cartApi.cart).toHaveLength(0)
    expect(toast.error).toHaveBeenCalledWith('Please choose an option')
  })

  it('still adds a product without options as before', async () => {
    await mount()
    await act(async () => { cartApi.addToCart(PLAIN) })
    await act(async () => { cartApi.updateQuantity(2, 3) })
    expect(cartApi.cart.map(i => [i.id, i.variantId, i.quantity, i.stock])).toEqual([[2, undefined, 3, 10]])
    await act(async () => { cartApi.updateQuantity(2, 11) })
    expect(cartApi.cart[0].quantity).toBe(10)
  })

  it('follows the live shop: new price and stock, lines that no longer fit are trimmed or dropped', async () => {
    localStorage.setItem('greenbasket-cart', JSON.stringify([
      { id: 1, variantId: 'v100', variant: '1x25 x 100', bundle: 100, name: 'Punched Plate', price: 600, unit: '1x25', image: 'a.jpg', stock: 300, quantity: 1 },
      { id: 1, variantId: 'v50', variant: '1x25 x 50', bundle: 50, name: 'Punched Plate', price: 337, unit: '1x25', image: 'a.jpg', stock: 300, quantity: 2 },
      { id: 1, variantId: 'gone', variant: '9 x 9', bundle: 9, name: 'Punched Plate', price: 1, unit: '1x25', image: 'a.jpg', stock: 300, quantity: 1 },
    ]))
    // stock fell to 130 and the 100-bundle got cheaper: the first line fits (100), the next only has room for 0 more bundles of 50
    productsState = { live: true, products: [{ ...PLATE, variants: [one, b50, { ...b100, price: 650 }] }] }
    await mount()
    expect(cartApi.cart.map(i => [i.variantId, i.price, i.quantity])).toEqual([['v100', 650, 1]])
    expect(toast.error).toHaveBeenCalled()
  })

  it('trims a line when the shared stock fell, and keeps the earlier lines first', async () => {
    localStorage.setItem('greenbasket-cart', JSON.stringify([
      { id: 1, variantId: 'v50', variant: '1x25 x 50', bundle: 50, name: 'Punched Plate', price: 337, unit: '1x25', image: 'a.jpg', stock: 300, quantity: 2 },
      { id: 1, variantId: 'v1', variant: '1 x 25', bundle: 1, name: 'Punched Plate', price: 15, unit: '1x25', image: 'a.jpg', stock: 300, quantity: 40 },
    ]))
    productsState = { live: true, products: [{ ...PLATE, stock: 120 }] } // 100 for the bundles, 20 left for singles
    await mount()
    expect(cartApi.cart.map(i => [i.variantId, i.quantity])).toEqual([['v50', 2], ['v1', 20]])
  })

  it('drops a saved option line when its product no longer has options', async () => {
    localStorage.setItem('greenbasket-cart', JSON.stringify([
      { id: 2, variantId: 'v1', variant: '1 x 25', bundle: 1, name: 'Plain Sheet', price: 40, unit: '1 pc', image: 'b.jpg', stock: 5, quantity: 1 },
    ]))
    productsState = { live: true, products: [PLAIN] }
    await mount()
    expect(cartApi.cart).toHaveLength(0)
  })

  it('Order again puts back the same options within the one stock, and skips what does not fit', async () => {
    await mount()
    let skipped
    await act(async () => { skipped = cartApi.addItems([{ product: PLATE, variant: b100, quantity: 1 }, { product: PLATE, variant: b50, quantity: 1 }, { product: PLATE, variant: one, quantity: 40 }]) })
    expect(cartApi.cart.map(i => [i.variantId, i.quantity])).toEqual([['v100', 1], ['v1', 30]])
    expect(skipped).toEqual(['Punched Plate (1x25 x 50)', 'Punched Plate (1 x 25) (only 30 available)'])
  })
})

// ---------- admin: the options section of the product form
describe('admin product form: options', () => {
  const open = async () => { await act(async () => { render(<MemoryRouter><AdminProducts /></MemoryRouter>) }) }
  const editRow = (name) => within(screen.getByText(name).closest('tr'))

  it('lists a product with options by its lowest price, with one stock box for all of them', async () => {
    await open()
    const row = editRow('Punched Plate')
    expect(row.getByText('From')).toBeTruthy()
    expect(row.getByText('3 options')).toBeTruthy()
    expect(row.getByLabelText('Stock for Punched Plate').value).toBe('130')
  })

  it('shows "Bundle of" instead of a stock box per option, and the stock stays one editable number', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(editRow('Punched Plate').getByTitle('Edit'))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Bundle of')).toBeTruthy()
    expect(within(dialog).queryByLabelText('Option 1 stock')).toBeNull()
    expect([1, 2, 3].map(n => within(dialog).getByLabelText(`Option ${n} bundle of`).value)).toEqual(['1', '50', '100'])
    expect(within(dialog).getByLabelText('Stock').disabled).toBe(false)
    expect(within(dialog).getByLabelText('Stock').value).toBe('130')
    expect(within(dialog).getByLabelText('Price (₹)', { exact: false }).disabled).toBe(true)
  })

  it('edits options and saves price = lowest option, stock = the one number typed, ids kept', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(editRow('Punched Plate').getByTitle('Edit'))
    const dialog = screen.getByRole('dialog')
    await user.clear(within(dialog).getByLabelText('Option 1 price'))
    await user.type(within(dialog).getByLabelText('Option 1 price'), '12')
    await user.clear(within(dialog).getByLabelText('Option 2 bundle of'))
    await user.type(within(dialog).getByLabelText('Option 2 bundle of'), '25')
    await user.clear(within(dialog).getByLabelText('Stock'))
    await user.type(within(dialog).getByLabelText('Stock'), '500')
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
    expect(dbCalls).toHaveLength(1)
    const { row, id } = dbCalls[0]
    expect(id).toBe(1)
    expect(row.price).toBe(12)
    expect(row.stock).toBe(500)
    expect(row.variants).toEqual([
      { id: 'v1', label: '1 x 25', price: 12, bundle: 1 },
      { id: 'v50', label: '1x25 x 50', price: 337, bundle: 25 },
      { id: 'v100', label: '1x25 x 100', price: 668, bundle: 100 },
    ])
  })

  it('adds options to a plain product (empty bundle = 1), and removing them all goes back to a single price', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(editRow('Plain Sheet').getByTitle('Edit'))
    let dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /Add option/ }))
    await user.type(within(dialog).getByLabelText('Option 1 name'), 'Single')
    await user.type(within(dialog).getByLabelText('Option 1 price'), '55')
    await user.click(within(dialog).getByRole('button', { name: /Add option/ }))
    await user.type(within(dialog).getByLabelText('Option 2 name'), 'Pack of 20')
    await user.type(within(dialog).getByLabelText('Option 2 price'), '900')
    await user.type(within(dialog).getByLabelText('Option 2 bundle of'), '20')
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
    expect(dbCalls[0].row.price).toBe(55)
    expect(dbCalls[0].row.stock).toBe(10) // the stock typed in the product, untouched by the options
    expect(dbCalls[0].row.variants.map(v => [v.label, v.price, v.bundle])).toEqual([['Single', 55, 1], ['Pack of 20', 900, 20]])
    expect(dbCalls[0].row.variants.every(v => v.id)).toBe(true)

    // now take every option off the other product
    cleanup(); dbCalls = []
    await open()
    await user.click(editRow('Punched Plate').getByTitle('Edit'))
    dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByLabelText('Remove option 3'))
    await user.click(within(dialog).getByLabelText('Remove option 2'))
    await user.click(within(dialog).getByLabelText('Remove option 1'))
    await user.clear(within(dialog).getByLabelText('Price (₹)', { exact: false }))
    await user.type(within(dialog).getByLabelText('Price (₹)', { exact: false }), '99')
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
    expect(dbCalls[0].row.variants).toEqual([])
    expect(dbCalls[0].row.price).toBe(99)
    expect(dbCalls[0].row.stock).toBe(130)
  })

  it('rejects an incomplete option instead of saving it', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(editRow('Plain Sheet').getByTitle('Edit'))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /Add option/ }))
    await user.type(within(dialog).getByLabelText('Option 1 name'), 'Small')
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
    expect(toast.error).toHaveBeenCalledWith('Option "Small": enter a valid price')
    expect(dbCalls).toHaveLength(0)
    await user.type(within(dialog).getByLabelText('Option 1 price'), '5')
    // a bundle of 0 or 2.5 is stopped by the box itself (min 1, whole numbers) before anything is sent
    for (const bad of ['0', '2.5']) {
      const box = within(dialog).getByLabelText('Option 1 bundle of')
      await user.clear(box); await user.type(box, bad)
      expect(box.validity.valid).toBe(false)
      await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
      expect(dbCalls).toHaveLength(0)
    }
  })

  it('the quick Save in the list saves the one stock number like any product', async () => {
    const user = userEvent.setup()
    await open()
    await user.clear(screen.getByLabelText('Stock for Punched Plate'))
    await user.type(screen.getByLabelText('Stock for Punched Plate'), '77')
    await user.click(editRow('Punched Plate').getByRole('button', { name: /Save/ }))
    expect(dbCalls[0].row).toEqual({ stock: 77, active: true })
  })
})

// ---------- customer: product page
describe('product page with options', () => {
  let ProductDetail
  const addToCart = vi.fn()
  const show = async (cart = []) => {
    vi.doMock('../context/CartContext', () => ({ useCart: () => ({ cart, addToCart, updateQuantity: vi.fn() }) }))
    ;({ default: ProductDetail } = await import('../pages/ProductDetail'))
    render(<MemoryRouter initialEntries={['/products/1']}><Routes><Route path="/products/:id" element={<ProductDetail />} /></Routes></MemoryRouter>)
  }
  beforeEach(() => { addToCart.mockReset(); vi.resetModules() })

  it('shows each bundle size, updates the price when another option is picked, and adds that option', async () => {
    const user = userEvent.setup()
    await show()
    expect(screen.getByRole('radio', { name: /1 x 25/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('₹15', { selector: 'span.text-3xl' })).toBeTruthy()
    expect(screen.getByText('Bundle of 50')).toBeTruthy()
    expect(screen.getByText('Bundle of 100')).toBeTruthy()
    expect(screen.queryByText('Bundle of 1')).toBeNull() // a single piece needs no label
    await user.click(screen.getByRole('radio', { name: /1x25 x 50/ }))
    expect(screen.getByText('₹337', { selector: 'span.text-3xl' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Add to Cart' }))
    expect(addToCart).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), expect.objectContaining({ id: 'v50', price: 337, bundle: 50 }))
  })

  it('greys out an option when the stock left cannot cover one bundle of it', async () => {
    productsState.products = [{ ...PLATE, stock: 70 }]
    await show()
    expect(screen.getByRole('radio', { name: /1x25 x 100/ }).disabled).toBe(true)
    expect(screen.getByRole('radio', { name: /1x25 x 50/ }).disabled).toBe(false)
    expect(screen.getByRole('radio', { name: /1 x 25/ }).disabled).toBe(false)
  })

  it('opens on a bundle that can be bought when the single piece is gone', async () => {
    productsState.products = [{ ...PLATE, variants: PLATE.variants.slice(1), stock: 60 }]
    await show()
    expect(screen.getByRole('radio', { name: /1x25 x 100/ }).disabled).toBe(true)
    expect(screen.getByRole('radio', { name: /1x25 x 50/ }).getAttribute('aria-checked')).toBe('true')
  })

  it('shows Out of Stock when not even the smallest option fits, and no option picker for a plain product', async () => {
    productsState.products = [{ ...PLATE, variants: PLATE.variants.slice(1), stock: 20 }]
    await show()
    expect(screen.getByRole('button', { name: 'Out of Stock' }).disabled).toBe(true)
    cleanup()
    productsState.products = [{ ...PLAIN, id: 1 }]
    await show()
    expect(screen.queryByRole('radiogroup')).toBeNull()
    expect(screen.getByRole('button', { name: 'Add to Cart' })).toBeTruthy()
  })
})
