import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { searchProducts } from '../lib/searchProducts'
import CustomerTabBar from '../components/CustomerTabBar'

const auth = { customer: null, customerLoading: false, updateProfile: vi.fn(), signOut: vi.fn() }
vi.mock('../context/CustomerAuthContext', () => ({ useCustomerAuth: () => auth }))
const settings = {
  shopName: 'Test Shop', settings: {},
  categories: [{ id: 'all', name: 'All', icon: '🍽️' }, { id: 'mild-steel', name: 'Mild Steel', icon: '🔩' }, { id: 'cups', name: 'Cups', icon: '🥤' }, { id: 'empty', name: 'Nothing Here', icon: '📭' }],
}
vi.mock('../context/SettingsContext', () => ({ useSettings: () => settings }))
const products = [
  { id: 1, name: 'SS Round Plate 3mm', description: 'Stainless sheet', unit: '1 sheet', category: 'mild-steel', price: 100, stock: 5, image: null, images: [], name_hi: 'गोल प्लेट' },
  { id: 2, name: 'Mild Steel Square Plate', description: 'Heavy gauge', unit: '1 sheet', category: 'mild-steel', price: 200, stock: 5, image: null, images: [] },
  { id: 3, name: 'Paper Cup', description: 'Tea', unit: '50 pcs', category: 'cups', price: 50, stock: 5, image: null, images: [] },
]
vi.mock('../context/ProductsContext', () => ({ useProducts: () => ({ products }) }))
vi.mock('../components/ProductCard', () => ({ default: ({ product }) => <div data-testid="card">{product.name}</div> }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('react-hot-toast', () => ({ default: toast }))
import Account from '../pages/Account'
import Categories from '../pages/Categories'
import Search from '../pages/Search'

beforeEach(() => { auth.customer = null; auth.updateProfile.mockReset(); auth.signOut.mockReset(); toast.success.mockReset(); toast.error.mockReset() })
afterEach(cleanup)

describe('search', () => {
  it('needs every word, searches names, details, categories and Hindi names, best name match first', () => {
    expect(searchProducts(products, 'plate').map(p => p.id)).toEqual([1, 2])
    expect(searchProducts(products, 'mild plate').map(p => p.id)).toEqual([2, 1]) // 2 has both words in its name; 1 only matches through its category
    expect(searchProducts(products, 'tea').map(p => p.id)).toEqual([3])
    expect(searchProducts(products, 'गोल').map(p => p.id)).toEqual([1])
    expect(searchProducts(products, 'mild steel', settings.categories).map(p => p.id)).toEqual([2, 1])
    expect(searchProducts(products, '   ')).toEqual([])
    expect(searchProducts(products, 'zzz')).toEqual([])
  })
  it('the search page lists matches and says when nothing matches', () => {
    render(<MemoryRouter initialEntries={['/search?q=paper']}><Search /></MemoryRouter>)
    expect(screen.getAllByTestId('card').map(c => c.textContent)).toEqual(['Paper Cup'])
    cleanup()
    render(<MemoryRouter initialEntries={['/search?q=zzz']}><Search /></MemoryRouter>)
    expect(screen.getByText('No plates found')).toBeTruthy()
  })
  it('shows category shortcuts before anything is typed', () => {
    render(<MemoryRouter initialEntries={['/search']}><Search /></MemoryRouter>)
    expect(screen.getByRole('link', { name: /Mild Steel/ }).getAttribute('href')).toBe('/products?category=mild-steel')
    expect(screen.queryByRole('link', { name: /Nothing Here/ })).toBeNull()
  })
})

describe('categories page', () => {
  it('links every category to its products and shows how many there are', () => {
    render(<MemoryRouter><Categories /></MemoryRouter>)
    expect(screen.getByRole('link', { name: /Mild Steel/ }).getAttribute('href')).toBe('/products?category=mild-steel')
    expect(screen.getByText('2 products')).toBeTruthy()
    expect(screen.getByText('1 product')).toBeTruthy()
    expect(screen.getByRole('link', { name: /All Products/ }).getAttribute('href')).toBe('/products')
    // no card for the shop's "All" filter and none for a category without products
    expect(screen.queryByRole('link', { name: /Nothing Here/ })).toBeNull()
    expect(screen.getAllByRole('link')).toHaveLength(3)
  })
})

describe('bottom tab bar', () => {
  const at = (path) => render(<MemoryRouter initialEntries={[path]}><CustomerTabBar /></MemoryRouter>)
  const current = () => screen.queryAllByRole('link').filter(a => a.getAttribute('aria-current') === 'page').map(a => a.getAttribute('aria-label'))

  it('has Home (products), Categories, Search and Account', () => {
    at('/products')
    expect(screen.getAllByRole('link').map(a => a.getAttribute('href'))).toEqual(['/products', '/categories', '/search', '/account'])
  })
  it('marks the current tab', () => {
    for (const [path, tab] of [['/products', 'Home'], ['/products/4', 'Home'], ['/', 'Home'], ['/categories', 'Categories'], ['/search', 'Search'], ['/account', 'Account'], ['/my-orders', 'Account']]) {
      at(path); expect(current(), path).toEqual([tab]); cleanup()
    }
  })
  it('marks nothing on pages that are not a tab, and hides on checkout, login and admin', () => {
    at('/cart'); expect(current()).toEqual([]); cleanup()
    for (const path of ['/checkout', '/login', '/reset-password', '/admin/orders']) {
      const { container } = at(path); expect(container.querySelector('nav'), path).toBeNull(); cleanup()
    }
  })
})

describe('account page', () => {
  const user = { id: 'u1', email: 'ramesh@example.com', user_metadata: { full_name: 'Ramesh Kumar', phone: '9876543210', address: '12 MG Road', city: 'Patna', state: 'Bihar', pincode: '800001' } }
  const open = () => render(<MemoryRouter><Routes><Route path="/" element={<Account />} /></Routes></MemoryRouter>)

  it('asks a visitor to log in', () => {
    open()
    expect(screen.getByText('Log in to see your account')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Login' }).getAttribute('href')).toBe('/login')
  })

  it('shows the saved details and the login email, which cannot be edited', () => {
    auth.customer = user; open()
    expect(screen.getByLabelText('Full Name').value).toBe('Ramesh Kumar')
    expect(screen.getByLabelText('Phone Number').value).toBe('9876543210')
    expect(screen.getByLabelText('State').value).toBe('Bihar')
    const email = screen.getByLabelText('Email')
    expect(email.value).toBe('ramesh@example.com')
    expect(email.disabled).toBe(true)
  })

  it('saves the details with a cleaned phone number', async () => {
    auth.customer = user; auth.updateProfile.mockResolvedValue(user); open()
    fireEvent.change(screen.getByLabelText('Phone Number'), { target: { value: '+91 98765-43210' } })
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Ranchi' } })
    fireEvent.change(screen.getByLabelText('State'), { target: { value: 'Jharkhand' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save details' })) })
    expect(auth.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ full_name: 'Ramesh Kumar', phone: '9876543210', city: 'Ranchi', state: 'Jharkhand', pincode: '800001' }))
    expect(toast.success).toHaveBeenCalledWith('Details saved')
  })

  it('does not save a wrong phone number or pincode', async () => {
    auth.customer = user; open()
    fireEvent.change(screen.getByLabelText('Phone Number'), { target: { value: '12345' } })
    fireEvent.change(screen.getByLabelText('Pincode'), { target: { value: '80' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save details' })) })
    expect(auth.updateProfile).not.toHaveBeenCalled()
    expect(screen.getByText('Enter a valid 10-digit phone number')).toBeTruthy()
    expect(screen.getByText('Enter a valid 6-digit pincode')).toBeTruthy()
  })

  it('shows the error when saving fails', async () => {
    auth.customer = user; auth.updateProfile.mockRejectedValue(new Error('Network down')); open()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save details' })) })
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Network down'))
  })
})
