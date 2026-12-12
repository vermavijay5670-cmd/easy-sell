import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import fs from 'node:fs'
import path from 'node:path'
import { useSeo } from '../lib/useSeo'
import { siteOrigin } from '../lib/siteOrigin'
import { clip, escapeHtml, jsonLdString, absoluteUrl, productJsonLd, organizationJsonLd, firstLine, productFallbackDescription } from '../lib/seoShared'
import sitemap from '../../api/sitemap.js'
import robots from '../../api/robots.js'
import productMeta from '../../api/product-meta.js'
import ProductDetail from '../pages/ProductDetail'
import Products from '../pages/Products'

let productsState
vi.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    shopName: 'Test Shop',
    settings: { shop_name: 'Test Shop', hero_subtitle: 'Metal plates for every job.' },
    categories: [{ id: 'all', name: 'All', icon: '' }, { id: 'mild-steel', name: 'Mild Steel', icon: '' }],
  }),
}))
vi.mock('../context/ProductsContext', () => ({ useProducts: () => productsState }))
vi.mock('../context/CartContext', () => ({ useCart: () => ({ cart: [], addToCart: () => {}, updateQuantity: () => {} }) }))
vi.mock('../components/ProductGallery', () => ({ default: () => null }))
vi.mock('../components/FavouriteButton', () => ({ default: () => null }))

const meta = (sel) => document.head.querySelector(sel)?.getAttribute('content') ?? null
const canonical = () => document.head.querySelector('link[rel=canonical]')?.getAttribute('href') ?? null

function Page(props) { useSeo(props); return null }

const SAMPLE = { id: 5, name: 'Sample Plate', description: '', category: 'mild-steel', unit: '1 pc', price: 1850, stock: 3, image: null, images: [], variants: [] }
const at = (url) => (
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/products" element={<Products />} />
      <Route path="/products/:id" element={<ProductDetail />} />
    </Routes>
  </MemoryRouter>
)

beforeEach(() => { productsState = { products: [SAMPLE], loading: false } })
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  document.head.querySelectorAll('meta[name=robots],meta[name=description],link[rel=canonical],#seo-jsonld').forEach(n => n.remove())
})

describe('page tags (useSeo)', () => {
  it('sets title, description, canonical, link-preview tags and structured data', () => {
    render(<Page title="Products" path="/products?category=mild-steel" jsonLd={{ '@type': 'Thing', name: 'a</script><b>' }} />)
    expect(document.title).toBe('Products | Test Shop')
    expect(meta('meta[name=description]')).toBe('Metal plates for every job.')
    expect(document.head.querySelector('link[rel=canonical]').href).toBe(`${window.location.origin}/products?category=mild-steel`)
    expect(meta('meta[property="og:title"]')).toBe('Products | Test Shop')
    expect(meta('meta[property="og:image"]')).toBe(`${window.location.origin}/og-image.png`)
    expect(meta('meta[name="twitter:card"]')).toBe('summary_large_image')
    expect(meta('meta[name=robots]')).toBeNull()
    const ld = document.getElementById('seo-jsonld')
    expect(ld.textContent).not.toContain('</script>')
    expect(JSON.parse(ld.textContent).name).toBe('a</script><b>')
  })

  it('marks private pages noindex and has no canonical for them', () => {
    render(<Page title="Cart" noindex />)
    expect(meta('meta[name=robots]')).toBe('noindex, nofollow')
    expect(document.head.querySelector('link[rel=canonical]')).toBeNull()
  })

  it('clears robots and structured data when the page goes away', () => {
    const { unmount } = render(<Page title="Cart" noindex jsonLd={{ a: 1 }} />)
    unmount()
    expect(meta('meta[name=robots]')).toBeNull()
    expect(document.getElementById('seo-jsonld')).toBeNull()
  })

  it('uses a full title when asked to (home page)', () => {
    render(<Page absoluteTitle="Test Shop - Precision Plates" />)
    expect(document.title).toBe('Test Shop - Precision Plates')
  })

  it('points canonical and link-preview addresses to VITE_SITE_URL when it is set', () => {
    expect(siteOrigin()).toBe(window.location.origin)
    vi.stubEnv('VITE_SITE_URL', 'https://www.myshop.in/')
    expect(siteOrigin()).toBe('https://www.myshop.in')
    render(<Page title="Products" path="/products" />)
    expect(canonical()).toBe('https://www.myshop.in/products')
    expect(meta('meta[property="og:url"]')).toBe('https://www.myshop.in/products')
    expect(meta('meta[property="og:image"]')).toBe('https://www.myshop.in/og-image.png')
  })

  it('ignores a VITE_SITE_URL that is not a web address', () => {
    vi.stubEnv('VITE_SITE_URL', 'myshop.in')
    expect(siteOrigin()).toBe(window.location.origin)
  })
})

describe('product page', () => {
  it('says nothing about the product while the database is still loading', () => {
    productsState = { products: [SAMPLE], loading: true }
    render(at('/products/5'))
    expect(meta('meta[name=robots]')).toBeNull()
    expect(document.title).not.toContain('Product not found')
    expect(document.title).not.toContain('Sample Plate')
    expect(document.getElementById('seo-jsonld')).toBeNull()
  })

  it('is noindex only once the product is known to be missing', () => {
    productsState = { products: [], loading: false }
    render(at('/products/5'))
    expect(meta('meta[name=robots]')).toBe('noindex, nofollow')
    expect(canonical()).toBeNull()
  })

  it('has its own tags, and its own description when the admin wrote none', () => {
    render(at('/products/5'))
    expect(document.title).toBe('Sample Plate | Test Shop')
    expect(canonical()).toBe(`${window.location.origin}/products/5`)
    expect(meta('meta[name=description]')).toBe('Sample Plate. Price ₹1,850. Order online from Test Shop.')
    expect(JSON.parse(document.getElementById('seo-jsonld').textContent)['@type']).toBe('Product')
  })
})

describe('product list', () => {
  it('gives a real category its own address, title and heading', () => {
    render(at('/products?category=mild-steel'))
    expect(canonical()).toBe(`${window.location.origin}/products?category=mild-steel`)
    expect(document.title).toBe('Mild Steel | Test Shop')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Mild Steel')
  })

  it('treats an unknown category as the full list', () => {
    render(at('/products?category=does-not-exist'))
    expect(canonical()).toBe(`${window.location.origin}/products`)
    expect(document.title).toBe('Products | Test Shop')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Punched Plate Catalogue')
  })
})

describe('helpers', () => {
  it('cuts long text on a word, escapes html and keeps json-ld safe', () => {
    expect(clip('a '.repeat(200), 160).length).toBeLessThanOrEqual(160)
    expect(clip('short')).toBe('short')
    expect(escapeHtml('<a href="x">&\'</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;')
    expect(jsonLdString({ n: '</script>' })).not.toContain('<')
    expect(absoluteUrl('https://s.in', '/a.png')).toBe('https://s.in/a.png')
    expect(absoluteUrl('https://s.in', 'https://x.com/a.png')).toBe('https://x.com/a.png')
    expect(firstLine('One\nTwo')).toBe('One')
  })

  it('builds product and organisation data', () => {
    const p = productJsonLd({ site: 'https://s.in', shopName: 'S', product: { id: 7, name: 'Plate', price: 1850, stock: 0, images: ['https://x/1.jpg'], category: 'mild-steel' } })
    expect(p.offers.price).toBe('1850.00')
    expect(p.offers.availability).toBe('https://schema.org/OutOfStock')
    expect(p.offers.url).toBe('https://s.in/products/7')
    const o = organizationJsonLd({ site: 'https://s.in', shopName: 'S', settings: { phone: '+91 99', instagram: 'myshop', facebook: 'https://facebook.com/myshop', address: 'Line 1\nPatna' } })
    const org = o['@graph'][0]
    expect(org.sameAs).toEqual(['https://facebook.com/myshop'])
    expect(org.address.streetAddress).toBe('Line 1, Patna')
    expect(productFallbackDescription({ name: 'Plate', price: 125000, shopName: 'S' })).toBe('Plate. Price ₹1,25,000. Order online from S.')
  })
})

function fakeRes() {
  const r = { statusCode: 0, headers: {}, body: '', setHeader(k, v) { this.headers[k] = v }, end(b) { this.body = b } }
  return r
}
const req = (extra = {}) => ({ headers: { host: 'shop.example.in' }, url: '/x', query: {}, ...extra })

describe('server routes', () => {
  beforeEach(() => {
    process.env.VITE_SUPABASE_URL = 'https://db.example'
    process.env.VITE_SUPABASE_ANON_KEY = 'anon'
    delete process.env.VITE_SITE_URL
  })
  afterEach(() => { vi.unstubAllGlobals() })

  const stubDb = (map) => vi.stubGlobal('fetch', vi.fn(async (url) => {
    const key = Object.keys(map).find(k => String(url).includes(k))
    return { ok: key !== undefined, json: async () => (key !== undefined ? map[key] : null) }
  }))

  it('sitemap lists pages, products and categories, and escapes the &', async () => {
    stubDb({ 'rest/v1/products': [{ id: 1, category: 'mild-steel', updated_at: '2026-11-02T10:00:00Z' }, { id: 2, category: 'a&b', updated_at: null }] })
    const res = fakeRes(); await sitemap(req(), res)
    expect(res.headers['Content-Type']).toContain('xml')
    expect(res.body).toContain('<loc>https://shop.example.in/</loc>')
    expect(res.body).toContain('<loc>https://shop.example.in/products/1</loc><lastmod>2026-11-02</lastmod>')
    expect(res.body).toContain('products?category=a%26b')
    expect(res.body).not.toMatch(/&(?!amp;|lt;|gt;|quot;|#39;)/)
  })

  it('sitemap still works when the database cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('down') }))
    const res = fakeRes(); await sitemap(req(), res)
    expect(res.statusCode).toBe(200)
    expect(res.body).toContain('https://shop.example.in/products</loc>')
    expect(res.headers['Cache-Control']).toBe('no-store')
  })

  it('sitemap is kept for a while only when the database answered', async () => {
    stubDb({ 'rest/v1/products': [] })
    const res = fakeRes(); await sitemap(req(), res)
    expect(res.headers['Cache-Control']).toContain('s-maxage=3600')
  })

  it('robots lets search engines read the pages and points to the sitemap', () => {
    const res = fakeRes(); robots(req(), res)
    expect(res.body).toContain('Allow: /')
    expect(res.body).toContain('Disallow: /api/')
    // a blocked page cannot show its noindex, so the private pages must not be blocked here
    for (const p of ['/admin', '/cart', '/checkout', '/login', '/account']) expect(res.body).not.toContain(`Disallow: ${p}`)
    expect(res.body).toContain('Sitemap: https://shop.example.in/sitemap.xml')
    process.env.VITE_SITE_URL = 'https://myshop.in/'
    const r2 = fakeRes(); robots(req(), r2)
    expect(r2.body).toContain('Sitemap: https://myshop.in/sitemap.xml')
  })

  it('every private page is sent with a noindex header', () => {
    const { headers } = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../vercel.json'), 'utf8'))
    const noindex = headers.filter(h => h.headers.some(x => x.key === 'X-Robots-Tag' && x.value.includes('noindex'))).map(h => h.source)
    const customer = noindex.find(s => s.startsWith('/:page('))
    const listed = customer.slice('/:page('.length, -1).split('|')
    for (const p of ['account', 'cart', 'categories', 'checkout', 'favourites', 'login', 'my-orders', 'order-confirmation', 'reset-password', 'track', 'delivery']) {
      expect(listed).toContain(p)
    }
    expect(noindex).toContain('/admin')
    expect(noindex).toContain('/admin/(.*)')
    expect(noindex).toContain('/delivery/(.*)')
    // the pages meant for Google must never be in that list
    expect(listed).not.toContain('products')
  })

  it('product preview page has the product title, price, picture and safe text', async () => {
    stubDb({
      'rest/v1/products': [{ id: 5, name: 'Plate <script>alert(1)</script>', description: 'Strong & light', price: 1850, stock: 3, image: 'https://x/p.jpg', images: ['https://x/p.jpg'], category: 'mild-steel' }],
      'rest/v1/shop_settings': [{ shop_name: 'Test Shop' }],
    })
    const res = fakeRes(); await productMeta(req({ query: { id: '5' } }), res)
    expect(res.statusCode).toBe(200)
    expect(res.body).toContain('<title>Plate &lt;script&gt;alert(1)&lt;/script&gt; | Test Shop</title>')
    expect(res.body).toContain('og:image" content="https://x/p.jpg"')
    expect(res.body).toContain('₹1,850')
    expect(res.body).toContain('rel="canonical" href="https://shop.example.in/products/5"')
    expect(res.body).not.toContain('<script>alert(1)')
  })

  it('product preview answers 404 for an unknown or malformed id', async () => {
    stubDb({ 'rest/v1/products': [] })
    for (const id of ['999', 'abc', "1;drop table", '']) {
      const res = fakeRes(); await productMeta(req({ query: { id } }), res)
      expect(res.statusCode).toBe(404)
      expect(res.body).toContain('noindex')
    }
  })
})
