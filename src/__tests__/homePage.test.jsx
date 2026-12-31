import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { DEFAULT_HOME, DEFAULT_CATEGORIES } from '../context/SettingsContext'
import ScrollRow from '../components/ScrollRow'

const mk = (id, name, category) => ({ id, name, category, price: 10, unit: '1 kg', stock: 5, active: true, variants: [] })
const settingsState = {
  shopName: 'FreshSell',
  categories: [{ id: 'all', name: 'All', icon: '🛍️' }, ...DEFAULT_CATEGORIES], // the first one is "All", like the real shop
  settings: { phone: '+91 98765 43210', hero_badge: 'Fresh', hero_title: 'Fresh Groceries\nDelivered', hero_subtitle: 'Order online', tagline: 'Fresh daily', home_content: DEFAULT_HOME, testimonials: [] },
}
const productsState = { products: [] }
vi.mock('../context/SettingsContext', async (orig) => ({ ...(await orig()), useSettings: () => settingsState }))
vi.mock('../context/ProductsContext', () => ({ useProducts: () => productsState }))
const lang = { t: (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? `{${k}}`), lang: 'en' }
vi.mock('../context/LanguageContext', () => ({ useLang: () => lang }))
vi.mock('../lib/useSeo', () => ({ useSeo: vi.fn() }))
vi.mock('../components/ProductCard', () => ({ default: ({ product }) => <div data-testid="card">{product.name}</div> }))
import Home from '../pages/Home'

const show = (products = []) => { productsState.products = products; return render(<MemoryRouter><Home /></MemoryRouter>) }
afterEach(() => cleanup())

describe('home page', () => {
  it('has the "why choose us" cards, and no bottom "Planning a Party" banner', () => {
    show()
    expect(screen.getByText('Fresh Every Day')).toBeTruthy()
    expect(screen.queryByText(/Planning a Party or Bulk Order/)).toBeNull()
    expect(screen.queryByRole('link', { name: /Browse Catalogue/ })).toBeNull()
    const sections = document.querySelectorAll('section')
    expect(sections[sections.length - 1].textContent).toMatch(/Bulk Orders for Parties/)
  })

  it('shows "Shop by Category": one tile for every category (not "All"), each opening that category, and See all', () => {
    show()
    const section = screen.getByRole('region', { name: /Shop by Category/ })
    for (const c of DEFAULT_CATEGORIES) {
      const tile = within(section).getByRole('link', { name: c.name }) // the exact name, so "Fruits" is not mixed up with "Dry Fruits"
      expect(tile.getAttribute('href')).toBe(`/products?category=${c.id}`)
    }
    expect(within(section).queryByRole('link', { name: /^All$/ })).toBeNull()
    const seeAll = within(section).getAllByRole('link', { name: /See all/ })
    expect(seeAll).toHaveLength(2) // the one beside the heading and the last tile of the row
    expect(seeAll.every(a => a.getAttribute('href') === '/products')).toBe(true)
  })

  it('shows the picture of a category on its tile, and the icon when it has none', () => {
    const saved = settingsState.categories
    settingsState.categories = [{ id: 'all', name: 'All', icon: '🛍️' }, { id: 'veg', name: 'Vegetables', icon: '🥦', image: 'https://files.test/veg.jpg' }, { id: 'fruit', name: 'Fruits', icon: '🍎' }]
    try {
      show()
      const section = screen.getByRole('region', { name: /Shop by Category/ })
      const veg = within(section).getByRole('link', { name: 'Vegetables' })
      expect(veg.querySelector('img').getAttribute('src')).toBe('https://files.test/veg.jpg')
      expect(veg.querySelector('img').getAttribute('alt')).toBe('') // the name under the tile already says what it is
      const fruit = within(section).getByRole('link', { name: 'Fruits' })
      expect(fruit.querySelector('img')).toBeNull()
      expect(fruit.textContent).toContain('🍎')
    } finally { settingsState.categories = saved }
  })

  it('shows Popular Products, then one row for each category that has products', () => {
    show([mk(1, 'Fresh Tomatoes', 'vegetables'), mk(2, 'Onion', 'vegetables'), mk(3, 'Bananas', 'fruits'), mk(4, 'Pure Milk', 'dairy')])
    const popular = screen.getByRole('region', { name: /Popular Products/ })
    expect(within(popular).getAllByTestId('card').map(c => c.textContent)).toEqual(['Fresh Tomatoes', 'Onion', 'Bananas', 'Pure Milk'])
    const popularSeeAll = within(popular).getAllByRole('link', { name: /See all/ }) // beside the heading, and the last card of the row
    expect(popularSeeAll).toHaveLength(2)
    expect(popularSeeAll.every(a => a.getAttribute('href') === '/products')).toBe(true)

    const veg = screen.getByRole('region', { name: 'Vegetables' })
    expect(within(veg).getAllByTestId('card').map(c => c.textContent)).toEqual(['Fresh Tomatoes', 'Onion'])
    expect(within(veg).getAllByRole('link', { name: /See all/ }).every(a => a.getAttribute('href') === '/products?category=vegetables')).toBe(true)
    expect(within(screen.getByRole('region', { name: 'Fruits' })).getAllByTestId('card').map(c => c.textContent)).toEqual(['Bananas'])
    expect(within(screen.getByRole('region', { name: 'Dairy Products' })).getAllByTestId('card')).toHaveLength(1)
    // categories without products get no row
    for (const name of ['Cakes & Bakery', 'Dry Fruits', 'Groceries', 'Paper Plates', 'Household']) expect(screen.queryByRole('region', { name })).toBeNull()
  })

  it('shows no rows of products at all when the shop has none yet', () => {
    show([])
    expect(screen.queryByRole('region', { name: /Popular Products/ })).toBeNull()
    expect(screen.queryAllByTestId('card')).toHaveLength(0)
    expect(screen.getByRole('region', { name: /Shop by Category/ })).toBeTruthy() // the category tiles are always there
  })

  it('keeps the rows short: at most 12 products in each', () => {
    show(Array.from({ length: 30 }, (_, i) => mk(i + 1, `Veg ${i + 1}`, 'vegetables')))
    expect(within(screen.getByRole('region', { name: /Popular Products/ })).getAllByTestId('card')).toHaveLength(12)
    expect(within(screen.getByRole('region', { name: 'Vegetables' })).getAllByTestId('card')).toHaveLength(12)
  })

  it('leaves out a product whose category is not in the shop\'s list from the category rows, but still shows it as popular', () => {
    show([mk(1, 'Mystery Item', 'long-gone-category')])
    expect(within(screen.getByRole('region', { name: /Popular Products/ })).getByText('Mystery Item')).toBeTruthy()
    expect(document.querySelectorAll('section[aria-label]')).toHaveLength(0)
  })
})

describe('scrolling row', () => {
  const dims = (scrollWidth, clientWidth) => {
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { value: scrollWidth, configurable: true })
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { value: clientWidth, configurable: true })
  }
  it('shows an arrow only on the side where there is more to see, and scrolls by most of a screen', async () => {
    dims(1000, 300)
    Element.prototype.scrollBy = vi.fn()
    const user = userEvent.setup()
    const { container } = render(<ScrollRow><div>one</div><div>two</div></ScrollRow>)
    expect(screen.getByRole('button', { name: 'Scroll right' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Scroll left' })).toBeNull() // at the start
    await user.click(screen.getByRole('button', { name: 'Scroll right' }))
    expect(Element.prototype.scrollBy).toHaveBeenCalledWith({ left: 240, behavior: 'smooth' })
    // after scrolling to the end
    const box = container.querySelector('.overflow-x-auto')
    await act(async () => { Object.defineProperty(box, 'scrollLeft', { value: 700, configurable: true }); fireEvent.scroll(box) })
    expect(screen.queryByRole('button', { name: 'Scroll right' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Scroll left' }))
    expect(Element.prototype.scrollBy).toHaveBeenLastCalledWith({ left: -240, behavior: 'smooth' })
  })

  it('shows no arrows when everything fits', () => {
    dims(300, 300)
    render(<ScrollRow><div>one</div></ScrollRow>)
    expect(screen.queryByRole('button', { name: /Scroll/ })).toBeNull()
  })
})
