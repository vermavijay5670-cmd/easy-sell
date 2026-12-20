import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import CustomerTabBar from '../components/CustomerTabBar'
import FavouriteButton from '../components/FavouriteButton'
import { FavouritesProvider } from '../context/FavouritesContext'

const auth = { customer: null, customerLoading: false, updateProfile: vi.fn(), signOut: vi.fn() }
vi.mock('../context/CustomerAuthContext', () => ({ useCustomerAuth: () => auth }))
const settings = {
  shopName: 'Test Shop',
  settings: { tagline: 'Plates for every job.', address: '1 Main Road\nPatna', phone: '', email: '', whatsapp: '', instagram: '', facebook: '' },
  categories: [{ id: 'all', name: 'All', icon: '🍽️' }, { id: 'mild-steel', name: 'Mild Steel', icon: '🔩' }, { id: 'cups', name: 'Cups', icon: '🥤' }, { id: 'empty', name: 'Nothing Here', icon: '📭' }],
}
vi.mock('../context/SettingsContext', () => ({ useSettings: () => settings }))
const products = [
  { id: 1, name: 'SS Round Plate 3mm', description: 'Stainless sheet', unit: '1 sheet', category: 'mild-steel', price: 100, stock: 5, image: null, images: [] },
  { id: 2, name: 'Mild Steel Square Plate', description: 'Heavy gauge', unit: '1 sheet', category: 'mild-steel', price: 200, stock: 5, image: null, images: [] },
  { id: 3, name: 'Paper Cup', description: 'Tea', unit: '50 pcs', category: 'cups', price: 50, stock: 5, image: null, images: [] },
]
vi.mock('../context/ProductsContext', () => ({ useProducts: () => ({ products }) }))
vi.mock('../components/ProductCard', () => ({ default: ({ product }) => <div data-testid="card">{product.name}</div> }))
const cart = { cartCount: 0 }
vi.mock('../context/CartContext', () => ({ useCart: () => cart }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('react-hot-toast', () => ({ default: toast }))
import Account from '../pages/Account'
import Categories from '../pages/Categories'
import Favourites from '../pages/Favourites'

beforeEach(() => {
  auth.customer = null; auth.updateProfile.mockReset(); auth.signOut.mockReset(); toast.success.mockReset(); toast.error.mockReset()
  cart.cartCount = 0; localStorage.clear()
  Object.assign(settings.settings, { phone: '', email: '', whatsapp: '', instagram: '', facebook: '' })
})
afterEach(cleanup)

describe('categories page', () => {
  const open = (url = '/categories') => render(<MemoryRouter initialEntries={[url]}><Categories /></MemoryRouter>)
  const left = () => within(screen.getByRole('navigation', { name: 'Categories' }))

  it('lists the categories on the left (without the shop\'s own "All") and starts with all products', () => {
    open()
    expect(left().getAllByRole('button').map(b => b.textContent)).toEqual(['🗂️All Products', '🔩Mild Steel', '🥤Cups', '📭Nothing Here'])
    expect(screen.getAllByTestId('card')).toHaveLength(3)
    expect(screen.getByText('3 products found')).toBeTruthy()
  })

  it('shows the products of the chosen category on the right', () => {
    open()
    fireEvent.click(left().getByRole('button', { name: /Cups/ }))
    expect(screen.getAllByTestId('card').map(c => c.textContent)).toEqual(['Paper Cup'])
    expect(left().getByRole('button', { name: /Cups/ }).getAttribute('aria-current')).toBe('true')
    fireEvent.click(left().getByRole('button', { name: /Mild Steel/ }))
    expect(screen.getAllByTestId('card')).toHaveLength(2)
  })

  it('opens on the category in the address and says when a category is empty', () => {
    open('/categories?category=empty')
    expect(screen.queryAllByTestId('card')).toHaveLength(0)
    expect(screen.getByText('No products in this category yet')).toBeTruthy()
    cleanup()
    open('/categories?category=mild-steel')
    expect(screen.getAllByTestId('card')).toHaveLength(2)
  })
})

describe('bottom tab bar', () => {
  const at = (path) => render(<MemoryRouter initialEntries={[path]}><CustomerTabBar /></MemoryRouter>)
  const current = () => screen.queryAllByRole('link').filter(a => a.getAttribute('aria-current') === 'page').map(a => a.getAttribute('aria-label'))

  it('has Home (products), Categories, Favourites and Cart as pages, and Settings as a button', () => {
    at('/products')
    expect(screen.getAllByRole('link').map(a => a.getAttribute('href'))).toEqual(['/products', '/categories', '/favourites', '/cart'])
    expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Search' })).toBeNull()
  })

  it('marks the current tab', () => {
    for (const [path, tab] of [['/products', 'Home'], ['/products/4', 'Home'], ['/', 'Home'], ['/categories', 'Categories'], ['/favourites', 'Favourites'], ['/cart', 'Cart']]) {
      at(path); expect(current(), path).toEqual([tab]); cleanup()
    }
    for (const path of ['/account', '/my-orders']) {
      at(path); expect(current(), path).toEqual([]) // Settings is a button; it carries the highlight
      expect(document.querySelector('.tabbar-bubble svg')).toBeTruthy(); cleanup()
    }
  })

  it('starts the switch animation only after the first tab change', () => {
    at('/products')
    const bar = document.querySelector('nav')
    expect(bar.className).not.toContain('nav-anim')
    fireEvent.click(screen.getByRole('link', { name: /Cart/ }))
    expect(bar.className).toContain('nav-anim')
    expect(bar.querySelector('.tabbar-bubble-body')).toBeTruthy()
    expect(current()).toEqual(['Cart'])
  })

  it('shows how many items are in the cart', () => {
    cart.cartCount = 3
    at('/products')
    expect(screen.getByRole('link', { name: 'Cart (3)' })).toBeTruthy()
    cleanup(); cart.cartCount = 120
    at('/products')
    expect(screen.getByRole('link', { name: 'Cart (99+)' })).toBeTruthy()
  })

  it('marks nothing on pages that are not a tab, and hides on checkout, login and admin', () => {
    at('/track'); expect(current()).toEqual([]); cleanup()
    for (const path of ['/checkout', '/login', '/reset-password', '/admin/orders']) {
      const { container } = at(path); expect(container.querySelector('nav'), path).toBeNull(); cleanup()
    }
  })
})

describe('settings popup', () => {
  const openSheet = () => {
    render(<MemoryRouter initialEntries={['/products']}><Routes><Route path="*" element={<CustomerTabBar />} /></Routes></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    return screen.getByRole('dialog')
  }

  it('opens from the Settings tab with the shortcuts, and closes again', () => {
    const dlg = openSheet()
    for (const label of ['My Orders', 'My Favourites', 'Track Order', 'Delivery Addresses', 'Payment Methods', 'Help & Support', 'About Us']) {
      expect(within(dlg).getByText(label), label).toBeTruthy()
    }
    expect(within(dlg).getByText('My Favourites').closest('a').getAttribute('href')).toBe('/favourites')
    expect(within(dlg).getByText('My Orders').closest('a').getAttribute('href')).toBe('/my-orders')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('offers login to a visitor and shows the profile of a logged-in customer', () => {
    let dlg = openSheet()
    expect(within(dlg).getByRole('link', { name: 'Login' }).getAttribute('href')).toBe('/login')
    expect(within(dlg).queryByText('Logout')).toBeNull()
    cleanup()
    auth.customer = { id: 'u', email: 'ramesh@example.com', user_metadata: { full_name: 'Ramesh Kumar' } }
    dlg = openSheet()
    expect(within(dlg).getByText('Ramesh Kumar')).toBeTruthy()
    expect(within(dlg).getByText('ramesh@example.com')).toBeTruthy()
    expect(within(dlg).getByText('Ramesh Kumar').closest('a').getAttribute('href')).toBe('/account')
    expect(within(dlg).getByText('Logout')).toBeTruthy()
  })

  it('help and support lists only the contacts the admin has added', () => {
    Object.assign(settings.settings, { email: 'help@shop.in', instagram: 'myshop', phone: '+91 99999 00000' })
    const dlg = openSheet()
    fireEvent.click(within(dlg).getByText('Help & Support'))
    const hrefs = within(screen.getByRole('dialog')).getAllByRole('link').map(a => a.getAttribute('href'))
    expect(hrefs).toEqual(['mailto:help@shop.in', 'tel:+919999900000', 'https://instagram.com/myshop'])
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByText('About Us')).toBeTruthy()
  })

  it('says so when no contact details have been added yet', () => {
    const dlg = openSheet()
    fireEvent.click(within(dlg).getByText('Help & Support'))
    expect(screen.getByText('We have not added contact details yet. Please check back soon.')).toBeTruthy()
  })

  it('shows the payment method and the shop details', () => {
    let dlg = openSheet()
    fireEvent.click(within(dlg).getByText('Payment Methods'))
    expect(screen.getAllByText('Cash on Delivery').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    fireEvent.click(screen.getByText('About Us'))
    dlg = screen.getByRole('dialog')
    expect(within(dlg).getByText('Test Shop')).toBeTruthy()
    expect(within(dlg).getByText('Plates for every job.')).toBeTruthy()
    expect(within(dlg).getByText(/1 Main Road/)).toBeTruthy()
  })

  it('logs out from the popup', async () => {
    auth.customer = { id: 'u', email: 'a@b.in', user_metadata: {} }
    auth.signOut.mockResolvedValue()
    const dlg = openSheet()
    await act(async () => { fireEvent.click(within(dlg).getByText('Logout')) })
    expect(auth.signOut).toHaveBeenCalled()
  })
})

describe('favourites', () => {
  it('saves and removes a product with the heart and remembers it', () => {
    render(<FavouritesProvider><FavouriteButton productId={2} /></FavouritesProvider>)
    const heart = () => screen.getByRole('button', { name: /favourites/ })
    expect(heart().getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(heart())
    expect(heart().getAttribute('aria-pressed')).toBe('true')
    expect(heart().getAttribute('aria-label')).toBe('Remove from favourites')
    expect(JSON.parse(localStorage.getItem('favourite_products'))).toEqual([2])
    cleanup()
    render(<FavouritesProvider><FavouriteButton productId={2} /></FavouritesProvider>)
    expect(heart().getAttribute('aria-pressed')).toBe('true') // still there after reopening
    fireEvent.click(heart())
    expect(JSON.parse(localStorage.getItem('favourite_products'))).toEqual([])
  })

  it('lists the saved products, newest first, and shows a message when there are none', () => {
    const page = () => render(<MemoryRouter><FavouritesProvider><Favourites /></FavouritesProvider></MemoryRouter>)
    page()
    expect(screen.getByText('No favourites yet')).toBeTruthy()
    cleanup()
    localStorage.setItem('favourite_products', JSON.stringify([3, 1, 999])) // 999 no longer exists
    page()
    expect(screen.getAllByTestId('card').map(c => c.textContent)).toEqual(['Paper Cup', 'SS Round Plate 3mm'])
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
