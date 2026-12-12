import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

const adminLogout = vi.fn(async () => {})
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ admin: { email: 'owner@shop.in' }, adminLogout }),
}))
vi.mock('../context/SettingsContext', () => ({ useSettings: () => ({ shopName: 'Test Shop' }) }))
import AdminLayout from '../components/AdminLayout'

const setup = (path = '/admin/orders') => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/admin" element={<p>login page</p>} />
      <Route element={<AdminLayout />}>
        <Route path="/admin/dashboard" element={<p>dashboard page</p>} />
        <Route path="/admin/orders" element={<p>orders page</p>} />
        <Route path="/admin/products" element={<p>products page</p>} />
        <Route path="/admin/delivery" element={<p>delivery page</p>} />
        <Route path="/admin/settings" element={<p>settings page</p>} />
      </Route>
    </Routes>
  </MemoryRouter>
)

afterEach(() => { cleanup(); localStorage.clear(); adminLogout.mockClear() })

describe('admin layout', () => {
  it('shows the five sections in the desktop sidebar and the phone tab bar', () => {
    setup()
    for (const label of ['Dashboard', 'Manage Orders', 'Manage Products', 'Delivery Agents', 'Shop Settings']) {
      expect(screen.getAllByRole('link', { name: label })[0].getAttribute('href')).toMatch(/^\/admin\//)
    }
    for (const short of ['Dashboard', 'Orders', 'Products', 'Delivery', 'Settings']) {
      expect(screen.getAllByRole('link', { name: short }).length).toBeGreaterThan(0)
    }
    expect(screen.getByText('orders page')).toBeTruthy()
  })

  it('moves between sections', async () => {
    const user = userEvent.setup()
    setup('/admin/dashboard')
    await user.click(screen.getAllByRole('link', { name: 'Manage Products' })[0])
    expect(screen.getByText('products page')).toBeTruthy()
    await user.click(screen.getAllByRole('link', { name: 'Delivery Agents' })[0])
    expect(screen.getByText('delivery page')).toBeTruthy()
  })

  it('logs out and returns to the admin login', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getAllByRole('button', { name: 'Log out' })[0])
    expect(adminLogout).toHaveBeenCalled()
    expect(await screen.findByText('login page')).toBeTruthy()
  })

  it('collapses the sidebar and remembers it', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('button', { name: 'Collapse menu' }))
    expect(screen.getByRole('button', { name: 'Expand menu' })).toBeTruthy()
    expect(localStorage.getItem('admin_sidebar_collapsed')).toBe('1')
  })
})
