import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, cleanup, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

// a tiny stand-in for the database: agents, orders and the delivery functions
const db = vi.hoisted(() => ({ rpc: null, orders: [] }))
vi.mock('../lib/supabase', () => {
  const builder = () => {
    const b = { select: () => b, in: () => b, eq: () => b, order: () => b, limit: () => b, then: (res) => res({ data: db.orders, error: null }) }
    return b
  }
  return { supabaseConfigured: true, supabase: { rpc: (...a) => db.rpc(...a), from: () => builder() } }
})
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }))
vi.mock('../lib/useSeo', () => ({ useSeo: () => {} }))
vi.mock('../context/SettingsContext', () => ({ useSettings: () => ({ shopName: 'Test Shop', settings: {} }) }))

import { DeliveryAuthProvider } from '../context/DeliveryAuthContext'
import DeliveryLogin from '../pages/Delivery/DeliveryLogin'
import DeliveryHome from '../pages/Delivery/DeliveryHome'
import AdminDelivery from '../pages/Admin/AdminDelivery'
import Footer from '../components/Footer'
import { LanguageProvider } from '../context/LanguageContext'
import { generatePassword } from '../lib/delivery'

const profileOf = (over = {}) => ({ id: 'a1', login_id: 'ravi01', name: null, phone: null, address: null, vehicle: null, profile_done: false, delivered_count: 0, active_count: 0, ...over })
const order = (over = {}) => ({
  id: 'abcdef12-0000-0000-0000-000000000001', status: 'confirmed', customer_name: 'Meena Devi', phone: '9876500001',
  address: '12 Gandhi Road', city: 'Patna', pincode: '800001', landmark: 'Near temple', notes: null,
  items: [{ name: 'Round plate', quantity: 2, price: 100 }], total: 200, created_at: '2026-12-10T10:00:00Z', assigned_at: '2026-12-11T10:00:00Z', delivered_at: null, ...over,
})

const renderAgentApp = (path) => render(
  <MemoryRouter initialEntries={[path]}>
    <DeliveryAuthProvider>
      <Routes>
        <Route path="/delivery" element={<DeliveryLogin />} />
        <Route path="/delivery/home" element={<DeliveryHome />} />
      </Routes>
    </DeliveryAuthProvider>
  </MemoryRouter>
)

beforeEach(() => { localStorage.clear(); db.orders = [] })
afterEach(() => cleanup())

describe('delivery login', () => {
  it('shows the error for a wrong password and stays on the login page', async () => {
    db.rpc = vi.fn(async () => ({ data: { error: 'Wrong User ID or password' }, error: null }))
    const user = userEvent.setup()
    await act(async () => { renderAgentApp('/delivery') })
    await user.type(screen.getByLabelText('User ID'), 'ravi01')
    await user.type(screen.getByLabelText('Password'), 'nope')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Wrong User ID or password')
    expect(localStorage.getItem('delivery_session')).toBeNull()
  })

  it('a new agent logs in, fills the profile once, then sees his orders and can finish a delivery', async () => {
    let profile = profileOf()
    let current = order({ status: 'dispatched' })
    db.orders = [current]
    db.rpc = vi.fn(async (fn, args) => {
      if (fn === 'delivery_login') return { data: { token: 't'.repeat(64), profile }, error: null }
      if (fn === 'delivery_me') return { data: profile, error: null }
      if (fn === 'delivery_save_profile') {
        profile = profileOf({ name: args.p_name, phone: args.p_phone.replace(/\D/g, '').slice(-10), address: args.p_address, vehicle: args.p_vehicle, profile_done: true, active_count: 1 })
        return { data: profile, error: null }
      }
      if (fn === 'delivery_my_orders') return { data: [current], error: null }
      if (fn === 'delivery_update_order') {
        current = { ...current, status: 'delivered', delivered_at: '2026-12-12T09:00:00Z' }
        profile = { ...profile, delivered_count: 1, active_count: 0 }
        return { data: { id: current.id, status: 'delivered' }, error: null }
      }
      return { data: null, error: null }
    })
    const user = userEvent.setup()
    await act(async () => { renderAgentApp('/delivery') })
    await user.type(screen.getByLabelText('User ID'), 'ravi01')
    await user.type(screen.getByLabelText('Password'), 'secret123')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    // first time: the profile form comes first, no orders yet
    expect(await screen.findByText(/fill in your details once/i)).toBeTruthy()
    expect(screen.queryByText('Meena Devi')).toBeNull()
    await user.type(screen.getByLabelText('Full name'), 'Ravi Kumar')
    await user.type(screen.getByLabelText('Mobile number'), '9876543210')
    await user.type(screen.getByLabelText('Home address'), 'Boring Road, Patna 800001')
    await user.click(screen.getByRole('button', { name: 'Save and continue' }))
    expect(db.rpc).toHaveBeenCalledWith('delivery_save_profile', expect.objectContaining({ p_name: 'Ravi Kumar', p_phone: '9876543210' }))

    // now the orders show, with the cash to collect and the customer's address
    expect(await screen.findByText('Meena Devi')).toBeTruthy()
    expect(screen.getByText('₹200.00')).toBeTruthy()
    expect(screen.getByText(/12 Gandhi Road/)).toBeTruthy()
    expect(screen.getByTestId('delivered-count').textContent).toBe('0')

    // finishing a delivery needs a second tap so it can't be pressed by accident
    await user.click(screen.getByRole('button', { name: /Mark as delivered/ }))
    expect(db.rpc).not.toHaveBeenCalledWith('delivery_update_order', expect.anything())
    await user.click(screen.getByRole('button', { name: 'Yes, delivered' }))
    await waitFor(() => expect(db.rpc).toHaveBeenCalledWith('delivery_update_order', expect.objectContaining({ p_status: 'delivered' })))
    await waitFor(() => expect(screen.getByTestId('delivered-count').textContent).toBe('1'))
  })

  it('goes back to the login page when the saved session has expired', async () => {
    localStorage.setItem('delivery_session', 'old-token')
    db.rpc = vi.fn(async () => ({ data: null, error: { message: 'Session expired. Please log in again.' } }))
    await act(async () => { renderAgentApp('/delivery/home') })
    expect(await screen.findByRole('button', { name: 'Sign In' })).toBeTruthy()
    expect(localStorage.getItem('delivery_session')).toBeNull()
  })

  it('keeps the login and offers a retry when the shop cannot be reached', async () => {
    localStorage.setItem('delivery_session', 'good-token')
    db.rpc = vi.fn(async () => ({ data: null, error: { message: 'Failed to fetch' } }))
    await act(async () => { renderAgentApp('/delivery/home') })
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(localStorage.getItem('delivery_session')).toBe('good-token')
  })
})

describe('admin: delivery agents', () => {
  const agents = [
    { id: 'a1', login_id: 'ravi01', name: 'Ravi Kumar', phone: '9876543210', address: 'Boring Road, Patna', vehicle: 'BR01 AB 1234', active: true, profile_done: true, created_at: '2026-12-01T00:00:00Z', last_login_at: '2026-12-11T08:00:00Z', delivered_count: 12, active_count: 2 },
    { id: 'a2', login_id: 'sunil', name: null, phone: null, address: null, vehicle: null, active: true, profile_done: false, created_at: '2026-12-10T00:00:00Z', last_login_at: null, delivered_count: 0, active_count: 0 },
  ]
  const open = async () => { await act(async () => { render(<MemoryRouter><AdminDelivery /></MemoryRouter>) }) }

  it('shows each agent\'s details and delivery record', async () => {
    db.rpc = vi.fn(async () => ({ data: agents, error: null }))
    await open()
    expect(await screen.findByText('Ravi Kumar')).toBeTruthy()
    expect(screen.getByText('Boring Road, Patna')).toBeTruthy()
    expect(screen.getByText('BR01 AB 1234')).toBeTruthy()
    expect(screen.getByLabelText('ravi01 deliveries done').textContent).toBe('12')
    expect(screen.getByLabelText('ravi01 orders to deliver').textContent).toBe('2')
    expect(screen.getByText('Profile not filled yet')).toBeTruthy()
  })

  it('creates an agent and shows the User ID and password to hand over', async () => {
    db.rpc = vi.fn(async (fn) => fn === 'admin_create_delivery_agent' ? { data: { id: 'a3', login_id: 'newguy' }, error: null } : { data: agents, error: null })
    const user = userEvent.setup()
    await open()
    await user.click(await screen.findByRole('button', { name: /Add delivery agent/ }))
    await user.type(screen.getByLabelText('User ID'), 'NewGuy')
    await user.clear(screen.getByLabelText('Password'))
    await user.type(screen.getByLabelText('Password'), 'pass1234')
    await user.click(screen.getByRole('button', { name: 'Create agent' }))
    expect(db.rpc).toHaveBeenCalledWith('admin_create_delivery_agent', { p_login_id: 'NewGuy', p_password: 'pass1234' })
    const card = await screen.findByRole('status')
    expect(within(card).getByText('newguy')).toBeTruthy()
    expect(within(card).getByText('pass1234')).toBeTruthy()
  })

  it('assigns the selected orders to the chosen agent', async () => {
    db.orders = [
      { id: 'o1-aaaaaaaa', status: 'confirmed', customer_name: 'Meena Devi', city: 'Patna', pincode: '800001', total: 200, created_at: '2026-12-10T00:00:00Z', delivery_agent_id: null },
      { id: 'o2-bbbbbbbb', status: 'dispatched', customer_name: 'Raju Singh', city: 'Gaya', pincode: '823001', total: 450, created_at: '2026-12-10T01:00:00Z', delivery_agent_id: 'a1' },
    ]
    db.rpc = vi.fn(async (fn) => fn === 'admin_assign_orders' ? { data: 1, error: null } : { data: agents, error: null })
    const user = userEvent.setup()
    await open()
    expect(await screen.findByText('Meena Devi')).toBeTruthy()
    expect(screen.getByText('→ Ravi Kumar')).toBeTruthy() // Raju's order already belongs to Ravi
    const assignButton = screen.getByRole('button', { name: /^Assign$/ })
    expect(assignButton.disabled).toBe(true)
    await user.click(screen.getByLabelText('Select order O1-AAAAA'))
    await user.selectOptions(screen.getByLabelText('Delivery agent'), 'a1')
    await user.click(assignButton)
    expect(db.rpc).toHaveBeenCalledWith('admin_assign_orders', { p_agent: 'a1', p_orders: ['o1-aaaaaaaa'] })
  })
})

describe('website footer', () => {
  it('has a Delivery Login link at the bottom', () => {
    render(<LanguageProvider><MemoryRouter><Footer /></MemoryRouter></LanguageProvider>)
    expect(screen.getByRole('link', { name: /Delivery Login/ }).getAttribute('href')).toBe('/delivery')
  })
})

describe('generated passwords', () => {
  it('are 8 characters without look-alike letters, and differ each time', () => {
    const a = generatePassword(), b = generatePassword()
    expect(a).toMatch(/^[a-hj-km-np-zA-HJ-NP-Z2-9]{8}$/)
    expect(a).not.toBe(b)
  })
})
