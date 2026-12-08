import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { cleanVariantRows, cartKey, keyOf, priceRange, defaultVariant } from '../lib/variants'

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

const PLATE = {
  id: 1, name: 'Punched Plate', category: 'plates', unit: '1 sheet', image: 'a.jpg', images: ['a.jpg'], active: true,
  price: 100, stock: 8,
  variants: [{ id: 'va', label: '2 mm', price: 100, stock: 5 }, { id: 'vb', label: '3 mm', price: 150, stock: 3 }],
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
    expect(cleanVariantRows([{ label: '', price: '', stock: '' }]).variants).toEqual([])
    expect(cleanVariantRows([{ label: '', price: '5', stock: '1' }]).error).toMatch(/enter a name/)
    expect(cleanVariantRows([{ label: '2 mm', price: '0', stock: '1' }]).error).toMatch(/valid price/)
    expect(cleanVariantRows([{ label: '2 mm', price: '5', stock: '-1' }]).error).toMatch(/negative/)
    expect(cleanVariantRows([{ label: '2 mm', price: '5', stock: '1' }, { label: '2 MM', price: '6', stock: '1' }]).error).toMatch(/both called/)
    const ok = cleanVariantRows([{ id: 'keep', label: ' 2 mm ', price: '5.5', stock: '3.9' }, { label: '3 mm', price: '9', stock: '' }])
    expect(ok.variants[0]).toEqual({ id: 'keep', label: '2 mm', price: 5.5, stock: 3 })
    expect(ok.variants[1].id).toBeTruthy()
    expect(ok.variants[1].stock).toBe(0)
  })

  it('keys cart lines, and finds the price range and the first buyable option', () => {
    expect(cartKey(7)).toBe(7)
    expect(keyOf({ id: 7 })).toBe(7)
    expect(keyOf({ id: 7, variantId: 'va' })).toBe('7:va')
    expect(priceRange(PLATE)).toEqual({ min: 100, max: 150, varies: true })
    expect(priceRange(PLAIN)).toEqual({ min: 40, max: 40, varies: false })
    expect(defaultVariant({ variants: [{ id: 'x', label: 'x', price: 1, stock: 0 }, { id: 'y', label: 'y', price: 1, stock: 2 }] }).id).toBe('y')
  })
})

// ---------- cart
describe('cart with options', () => {
  const mount = async () => { await act(async () => { render(<CartProvider><Probe /></CartProvider>) }) }
  const Probe = () => { cartApi = useCart(); return null }
  const va = PLATE.variants[0], vb = PLATE.variants[1]

  it('keeps each option as its own line, with its own price and stock cap', async () => {
    await mount()
    await act(async () => { cartApi.addToCart(PLATE, va) })
    await act(async () => { cartApi.addToCart(PLATE, vb) })
    await act(async () => { cartApi.addToCart(PLATE, vb) })
    expect(cartApi.cart.map(i => [i.id, i.variantId, i.variant, i.price, i.quantity])).toEqual([[1, 'va', '2 mm', 100, 1], [1, 'vb', '3 mm', 150, 2]])
    expect(cartApi.cartTotal).toBe(100 + 300)
    expect(cartApi.cart[0].variants).toBeUndefined() // the option list is not copied into the cart
    await act(async () => { cartApi.addToCart(PLATE, vb) }) // 3 mm has 3 -> third is fine
    await act(async () => { cartApi.addToCart(PLATE, vb) }) // fourth is over the option's stock
    expect(cartApi.cart[1].quantity).toBe(3)
    expect(toast.error).toHaveBeenCalledWith('Only 3 available')
  })

  it('changes and removes one option without touching the other', async () => {
    await mount()
    await act(async () => { cartApi.addToCart(PLATE, va) })
    await act(async () => { cartApi.addToCart(PLATE, vb) })
    await act(async () => { cartApi.updateQuantity('1:vb', 2) })
    expect(cartApi.cart.map(i => i.quantity)).toEqual([1, 2])
    await act(async () => { cartApi.removeFromCart('1:va') })
    expect(cartApi.cart.map(i => i.variantId)).toEqual(['vb'])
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
    expect(cartApi.cart.map(i => [i.id, i.variantId, i.quantity])).toEqual([[2, undefined, 3]])
  })

  it('follows the live shop: new option price, sold-out or removed option leaves the cart, quantity capped', async () => {
    localStorage.setItem('greenbasket-cart', JSON.stringify([
      { id: 1, variantId: 'va', variant: '2 mm', name: 'Punched Plate', price: 90, unit: '1 sheet', image: 'a.jpg', stock: 5, quantity: 9 },
      { id: 1, variantId: 'vb', variant: '3 mm', name: 'Punched Plate', price: 150, unit: '1 sheet', image: 'a.jpg', stock: 3, quantity: 1 },
      { id: 1, variantId: 'gone', variant: '9 mm', name: 'Punched Plate', price: 1, unit: '1 sheet', image: 'a.jpg', stock: 3, quantity: 1 },
    ]))
    const live = { ...PLATE, variants: [{ ...va, price: 110, stock: 4 }, { ...vb, stock: 0 }] }
    productsState = { live: true, products: [live] }
    await mount()
    expect(cartApi.cart.map(i => [i.variantId, i.price, i.quantity])).toEqual([['va', 110, 4]])
    expect(toast.error).toHaveBeenCalled()
  })

  it('drops a saved option line when its product no longer has options', async () => {
    localStorage.setItem('greenbasket-cart', JSON.stringify([
      { id: 2, variantId: 'va', variant: '2 mm', name: 'Plain Sheet', price: 40, unit: '1 pc', image: 'b.jpg', stock: 5, quantity: 1 },
    ]))
    productsState = { live: true, products: [PLAIN] }
    await mount()
    expect(cartApi.cart).toHaveLength(0)
  })

  it('Order again puts back the same option, and skips sold-out options', async () => {
    await mount()
    let skipped
    await act(async () => { skipped = cartApi.addItems([{ product: PLATE, variant: vb, quantity: 2 }, { product: PLATE, variant: { ...va, stock: 0 }, quantity: 1 }]) })
    expect(cartApi.cart.map(i => [i.variantId, i.quantity])).toEqual([['vb', 2]])
    expect(skipped).toEqual(['Punched Plate (2 mm)'])
  })
})

// ---------- admin: the options section of the product form
describe('admin product form: options', () => {
  const open = async () => { await act(async () => { render(<MemoryRouter><AdminProducts /></MemoryRouter>) }) }
  const editRow = (name) => within(screen.getByText(name).closest('tr'))

  it('shows the total stock and the lowest price of a product with options in the list', async () => {
    await open()
    const row = editRow('Punched Plate')
    expect(row.getByText('From')).toBeTruthy()
    expect(row.getByText('8')).toBeTruthy()
    expect(row.getByText(/2 mm: 5 · 3 mm: 3/)).toBeTruthy()
    expect(row.queryByLabelText('Stock for Punched Plate')).toBeNull() // no single stock box for it
    expect(screen.getByLabelText('Stock for Plain Sheet')).toBeTruthy()
  })

  it('edits an option and saves price = lowest option, stock = total, ids kept', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(editRow('Punched Plate').getByTitle('Edit'))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('Option 1 name').value).toBe('2 mm')
    expect(within(dialog).getByLabelText('Price (₹)', { exact: false }).disabled).toBe(true)
    await user.clear(within(dialog).getByLabelText('Option 1 price'))
    await user.type(within(dialog).getByLabelText('Option 1 price'), '120')
    await user.clear(within(dialog).getByLabelText('Option 2 stock'))
    await user.type(within(dialog).getByLabelText('Option 2 stock'), '10')
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
    expect(dbCalls).toHaveLength(1)
    const { row, id } = dbCalls[0]
    expect(id).toBe(1)
    expect(row.price).toBe(120)
    expect(row.stock).toBe(15)
    expect(row.variants).toEqual([{ id: 'va', label: '2 mm', price: 120, stock: 5 }, { id: 'vb', label: '3 mm', price: 150, stock: 10 }])
  })

  it('adds options to a plain product, and removing them all goes back to a single price', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(editRow('Plain Sheet').getByTitle('Edit'))
    let dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /Add option/ }))
    await user.type(within(dialog).getByLabelText('Option 1 name'), 'Small')
    await user.type(within(dialog).getByLabelText('Option 1 price'), '55')
    await user.type(within(dialog).getByLabelText('Option 1 stock'), '4')
    await user.click(within(dialog).getByRole('button', { name: /Add option/ }))
    await user.type(within(dialog).getByLabelText('Option 2 name'), 'Large')
    await user.type(within(dialog).getByLabelText('Option 2 price'), '75')
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
    expect(dbCalls[0].row.price).toBe(55)
    expect(dbCalls[0].row.stock).toBe(4)
    expect(dbCalls[0].row.variants.map(v => [v.label, v.price, v.stock])).toEqual([['Small', 55, 4], ['Large', 75, 0]])
    expect(dbCalls[0].row.variants.every(v => v.id)).toBe(true)

    // now take every option off the other product
    cleanup(); dbCalls = []
    await open()
    await user.click(editRow('Punched Plate').getByTitle('Edit'))
    dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByLabelText('Remove option 2'))
    await user.click(within(dialog).getByLabelText('Remove option 1'))
    await user.clear(within(dialog).getByLabelText('Price (₹)', { exact: false }))
    await user.type(within(dialog).getByLabelText('Price (₹)', { exact: false }), '99')
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))
    expect(dbCalls[0].row.variants).toEqual([])
    expect(dbCalls[0].row.price).toBe(99)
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
  })

  it('the quick Save in the list never overwrites option stock', async () => {
    const user = userEvent.setup()
    await open()
    await user.click(editRow('Punched Plate').getByRole('button', { name: /Save/ }))
    expect(dbCalls[0].row).toEqual({ active: true })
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

  it('starts on the first option in stock, updates the price when another is picked, and adds that option', async () => {
    const user = userEvent.setup()
    await show()
    expect(screen.getByRole('radio', { name: /2 mm/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('₹100', { selector: 'span.text-3xl' })).toBeTruthy()
    await user.click(screen.getByRole('radio', { name: /3 mm/ }))
    expect(screen.getByText('₹150', { selector: 'span.text-3xl' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Add to Cart' }))
    expect(addToCart).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), expect.objectContaining({ id: 'vb', price: 150 }))
  })

  it('disables a sold-out option and opens on one that can be bought', async () => {
    productsState.products = [{ ...PLATE, variants: [{ ...PLATE.variants[0], stock: 0 }, PLATE.variants[1]] }]
    await show()
    expect(screen.getByRole('radio', { name: /2 mm/ }).disabled).toBe(true)
    expect(screen.getByRole('radio', { name: /3 mm/ }).getAttribute('aria-checked')).toBe('true')
  })

  it('shows Out of Stock when every option is sold out, and no option picker for a plain product', async () => {
    productsState.products = [{ ...PLATE, stock: 0, variants: PLATE.variants.map(v => ({ ...v, stock: 0 })) }]
    await show()
    expect(screen.getByRole('button', { name: 'Out of Stock' }).disabled).toBe(true)
    cleanup()
    productsState.products = [{ ...PLAIN, id: 1 }]
    await show()
    expect(screen.queryByRole('radiogroup')).toBeNull()
    expect(screen.getByRole('button', { name: 'Add to Cart' })).toBeTruthy()
  })
})
