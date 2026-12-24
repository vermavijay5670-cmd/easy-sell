import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

let ordersInDb, updateResult
const updates = []
const builder = () => {
  const b = {}
  for (const m of ['select', 'order', 'range', 'eq', 'or', 'gte', 'lte']) b[m] = () => b
  b.then = (resolve) => resolve({ data: ordersInDb, count: ordersInDb.length, error: null })
  b.update = (row) => ({ eq: async (_c, id) => { updates.push({ row, id }); return updateResult } })
  return b
}
vi.mock('../lib/supabase', () => ({ supabaseConfigured: true, supabase: { from: () => builder() } }))
const settingsState = vi.hoisted(() => ({ shopName: 'Apna Bazaar', settings: {} }))
vi.mock('../context/SettingsContext', () => ({ useSettings: () => settingsState }))
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }))
import toast from 'react-hot-toast'
import AdminOrders from '../pages/Admin/AdminOrders'

const order = (id, status) => ({
  id: `${id}0000000-0000-0000-0000-000000000000`, status, created_at: '2026-12-20T07:41:00Z', total: 90, customer_name: 'Ravi', phone: '9876543210',
  address: 'Main Road', city: 'Patna', pincode: '800001', landmark: '', notes: '', items: [{ id: 1, name: 'Fresh Paneer', price: 90, quantity: 1, unit: '200 g' }],
})
const open = async () => { await act(async () => { render(<MemoryRouter><AdminOrders /></MemoryRouter>) }) }

beforeEach(() => { vi.clearAllMocks(); updates.length = 0; updateResult = { error: null } })
afterEach(() => cleanup())

describe('admin: changing an order', () => {
  it('can change an order the customer cancelled, and says it was re-opened', async () => {
    ordersInDb = [order('cancel01', 'cancelled')]
    const user = userEvent.setup()
    await open()
    const select = await screen.findByDisplayValue('Cancelled')
    expect(select.disabled).toBe(false)
    await user.selectOptions(select, 'confirmed')
    await waitFor(() => expect(updates).toEqual([{ row: { status: 'confirmed' }, id: ordersInDb[0].id }]))
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/re-opened.*check your stock/i))
    expect(screen.getByDisplayValue('Confirmed')).toBeTruthy()
  })

  it('still says "Order status updated!" for a normal change', async () => {
    ordersInDb = [order('normal01', 'pending')]
    const user = userEvent.setup()
    await open()
    await user.selectOptions(await screen.findByDisplayValue('Pending'), 'confirmed')
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Order status updated!'))
  })

  it('points to the SQL file if an older database refuses to re-open for lack of stock', async () => {
    ordersInDb = [order('cancel02', 'cancelled')]
    updateResult = { error: new Error('Not enough stock for Fresh Paneer') }
    const user = userEvent.setup()
    await open()
    await user.selectOptions(await screen.findByDisplayValue('Cancelled'), 'delivered')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Not enough stock for Fresh Paneer.*supabase-migration-reopen\.sql/)))
    expect(screen.getByDisplayValue('Cancelled')).toBeTruthy() // nothing changed on screen
  })

  it('shows the map pin the customer chose as a link, and never the raw web address', async () => {
    ordersInDb = [{ ...order('pinned01', 'pending'), landmark: 'Near Gandhi Chowk https://maps.google.com/?q=25.60935,85.13744' }]
    const user = userEvent.setup()
    await open()
    await user.click(await screen.findByText(/PINNED01/i))
    expect(await screen.findByText(/Near: Near Gandhi Chowk/)).toBeTruthy()
    const link = screen.getByRole('link', { name: /Open pinned location/ })
    expect(link.getAttribute('href')).toBe('https://www.google.com/maps/search/?api=1&query=25.60935,85.13744')
    expect(link.getAttribute('rel')).toMatch(/noopener/)
    expect(document.body.textContent).not.toContain('maps.google.com')
  })

  it('does not turn any other web address in a landmark into a link', async () => {
    ordersInDb = [{ ...order('plain001', 'pending'), landmark: 'Near temple https://evil.example/phish' }]
    const user = userEvent.setup()
    await open()
    await user.click(await screen.findByText(/PLAIN001/i))
    expect(screen.queryByRole('link', { name: /Open pinned location/ })).toBeNull()
    expect(document.querySelectorAll('a[href*="evil.example"]')).toHaveLength(0)
  })
})
