import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import OrderTimeline from '../components/OrderTimeline'
import { STATUS_STEPS, STATUS_INFO } from '../lib/orderStatus'

// ---------- stand-ins for everything the page talks to
let ordersFromDb
const channel = { on: () => channel, subscribe: () => channel }
vi.mock('../lib/supabase', () => ({
  supabaseConfigured: true,
  supabase: {
    from: () => ({ select: () => ({ eq: () => ({ order: async () => ({ data: ordersFromDb, error: null }) }) }) }),
    rpc: vi.fn(async () => ({ data: null, error: null })),
    channel: () => channel,
    removeChannel: () => {},
  },
}))
const auth = vi.hoisted(() => ({ customer: { id: 'u1', email: 'a@b.in' }, signOut: () => {}, customerLoading: false }))
vi.mock('../context/CustomerAuthContext', () => ({ useCustomerAuth: () => auth }))
const settingsState = vi.hoisted(() => ({ shopName: 'Apna Bazaar', settings: { phone: '98765 43210' } }))
vi.mock('../context/SettingsContext', () => ({ useSettings: () => settingsState }))
const cart = vi.hoisted(() => ({ addItems: () => {}, setIsCartOpen: () => {} }))
vi.mock('../context/CartContext', () => ({ useCart: () => cart }))
const productsState = vi.hoisted(() => ({ products: [] }))
vi.mock('../context/ProductsContext', () => ({ useProducts: () => productsState }))
const lang = vi.hoisted(() => ({ t: (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? `{${k}}`), lang: 'en' }))
vi.mock('../context/LanguageContext', () => ({ useLang: () => lang }))
vi.mock('../lib/useSeo', () => ({ useSeo: vi.fn() }))
vi.mock('../lib/orderSlip', () => ({ canDownloadSlip: () => true, downloadOrderSlip: vi.fn() }))
import CustomerOrders from '../pages/CustomerOrders'

const order = (id, status) => ({
  id: `${id}0000000-0000-0000-0000-000000000000`, status, created_at: '2026-12-20T07:41:00Z', total: 60, payment_method: 'cod',
  customer_name: 'Ravi', customer_phone: '9876543210', delivery_address: 'Main Road', city: 'Patna', pincode: '800001',
  items: [{ id: 1, name: 'Pure Milk', price: 60, quantity: 1, unit: '1 litre' }],
  order_status_history: [{ status: 'pending', created_at: '2026-12-20T07:41:00Z' }],
})

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => cleanup())

describe('order progress line', () => {
  it('has a label and an icon for every status the shop uses', () => {
    for (const s of ['pending', 'confirmed', 'dispatched', 'delivered', 'cancelled']) {
      expect(STATUS_INFO[s].label).toBeTruthy()
      expect(STATUS_INFO[s].icon).toBeTruthy()
    }
    expect(STATUS_STEPS).toEqual(['pending', 'confirmed', 'dispatched', 'delivered'])
  })

  it.each(['pending', 'confirmed', 'dispatched', 'delivered'])('draws all the steps for a %s order', (status) => {
    render(<OrderTimeline status={status} history={[{ status: 'pending', at: '2026-12-20T07:41:00Z' }]} />)
    for (const s of STATUS_STEPS) expect(screen.getByText(STATUS_INFO[s].label)).toBeTruthy()
  })

  it('shows a cancelled banner for a cancelled order', () => {
    render(<OrderTimeline status="cancelled" history={[{ status: 'cancelled', at: '2026-12-20T09:00:00Z' }]} />)
    expect(screen.getByText('Order Cancelled')).toBeTruthy()
  })
})

describe('My Orders: opening an order', () => {
  it.each(['pending', 'confirmed', 'dispatched', 'delivered', 'cancelled'])('opens a %s order and shows its details', async (status) => {
    ordersFromDb = [order('abc12345', status)]
    const user = userEvent.setup()
    await act(async () => { render(<MemoryRouter><CustomerOrders /></MemoryRouter>) })
    const header = await screen.findByRole('button', { expanded: false })
    expect(screen.getByText('#ABC12345')).toBeTruthy()
    await user.click(header)
    // the details open instead of the page crashing
    expect(screen.queryByText(/Something went wrong/)).toBeNull()
    await waitFor(() => expect(screen.getByRole('button', { expanded: true })).toBeTruthy())
    expect(screen.getAllByText(/Pure Milk/).length).toBeGreaterThan(0)
    if (status === 'cancelled') expect(screen.getByText('Order Cancelled')).toBeTruthy()
    else expect(screen.getAllByText('Order Placed').length).toBeGreaterThan(0) // the first step of the progress line
    if (status === 'pending') expect(screen.getByRole('button', { name: /Cancel Order/ })).toBeTruthy()
    else expect(screen.queryByRole('button', { name: /Cancel Order/ })).toBeNull()
  })

  it('opens and closes several orders one after another', async () => {
    ordersFromDb = [order('aaaa1111', 'delivered'), order('bbbb2222', 'pending')]
    const user = userEvent.setup()
    await act(async () => { render(<MemoryRouter><CustomerOrders /></MemoryRouter>) })
    const headers = await screen.findAllByRole('button', { expanded: false })
    await user.click(headers[0]); await user.click(headers[1])
    expect(screen.queryByText(/Something went wrong/)).toBeNull()
    expect(within(document.body).getAllByRole('button', { expanded: true })).toHaveLength(1) // one open at a time
  })

  it('shows the landmark text and "Map pin saved", not the raw link', async () => {
    ordersFromDb = [{ ...order('pin00001', 'confirmed'), landmark: 'Near Gandhi Chowk https://maps.google.com/?q=25.60935,85.13744' }]
    const user = userEvent.setup()
    await act(async () => { render(<MemoryRouter><CustomerOrders /></MemoryRouter>) })
    await user.click(await screen.findByRole('button', { expanded: false }))
    expect(screen.getByText(/Near: Near Gandhi Chowk/)).toBeTruthy()
    expect(screen.getByText(/Map pin saved/)).toBeTruthy()
    expect(document.body.textContent).not.toContain('maps.google.com')
  })
})
