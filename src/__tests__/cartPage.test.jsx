import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const cart = { cart: [], cartTotal: 0, removeFromCart: vi.fn(), updateQuantity: vi.fn() }
vi.mock('../context/CartContext', () => ({ useCart: () => cart }))
vi.mock('../context/SettingsContext', () => ({ useSettings: () => ({ shopName: 'Test Shop', settings: {} }) }))
import Cart from '../pages/Cart'

const items = [
  { id: 1, name: 'SS Round Plate', unit: '1 sheet', price: 1850, quantity: 2, stock: 10, image: null },
  { id: 2, name: 'Paper Cup', unit: '50 pcs', price: 50, quantity: 1, stock: 3, image: null },
]
const open = () => render(<MemoryRouter><Cart /></MemoryRouter>)

beforeEach(() => { cart.cart = items; cart.cartTotal = 3750; cart.removeFromCart.mockReset(); cart.updateQuantity.mockReset() })
afterEach(cleanup)

describe('cart page', () => {
  it('shows every item with its unit, line price and quantity', () => {
    open()
    expect(screen.getByText('SS Round Plate')).toBeTruthy()
    expect(screen.getByText('Paper Cup')).toBeTruthy()
    expect(screen.getByText('₹3,700')).toBeTruthy()      // 2 x 1850
    expect(screen.getByText('₹1,850 each')).toBeTruthy()
    expect(screen.getByText('Only 3 left!')).toBeTruthy()  // low stock warning
    expect(screen.getByText('You have 2 item(s) in your cart.')).toBeTruthy()
  })

  it('changes the quantity and removes items', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity of SS Round Plate' }))
    expect(cart.updateQuantity).toHaveBeenCalledWith(1, 3)
    fireEvent.click(screen.getByRole('button', { name: 'Decrease quantity of SS Round Plate' }))
    expect(cart.updateQuantity).toHaveBeenCalledWith(1, 1)
    fireEvent.click(screen.getByRole('button', { name: 'Remove Paper Cup' }))
    expect(cart.removeFromCart).toHaveBeenCalledWith(2)
  })

  it('shows the total and a way to proceed to checkout', () => {
    open()
    const links = screen.getAllByRole('link', { name: 'Proceed to Checkout →' })
    expect(links.length).toBeGreaterThan(0)
    for (const a of links) expect(a.getAttribute('href')).toBe('/checkout')
    expect(screen.getAllByText('₹3,750').length).toBeGreaterThan(0)
    expect(screen.getAllByText('FREE').length).toBeGreaterThan(0)
  })

  it('links the items to their product pages and offers to keep shopping', () => {
    open()
    expect(screen.getAllByRole('link', { name: 'SS Round Plate' })[0].getAttribute('href')).toBe('/products/1')
    expect(screen.getAllByRole('link', { name: 'Continue Shopping' })[0].getAttribute('href')).toBe('/products')
  })

  it('shows a friendly empty cart', () => {
    cart.cart = []; cart.cartTotal = 0
    open()
    expect(screen.getByText('Your cart is empty!')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Start Shopping' }).getAttribute('href')).toBe('/products')
    expect(screen.queryByRole('link', { name: 'Proceed to Checkout →' })).toBeNull()
  })
})
