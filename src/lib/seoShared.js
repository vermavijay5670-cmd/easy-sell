// Small helpers shared by the website (src/) and the Vercel server routes (api/).
// Keep this file free of imports so both sides can use it.

export const DEFAULT_SHOP = 'Easy-Sell'

export function clip(text, max = 160) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (s.length <= max) return s
  const cut = s.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.\-–—]+$/, '') + '…'
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

export const escapeXml = escapeHtml

// JSON for a <script type="application/ld+json"> tag: "<" is escaped so a product name can never close the tag
export function jsonLdString(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

export function absoluteUrl(site, value) {
  const v = String(value || '').trim()
  if (!v) return ''
  if (/^https?:\/\//i.test(v)) return v
  if (v.startsWith('//')) return 'https:' + v
  return `${String(site || '').replace(/\/+$/, '')}/${v.replace(/^\/+/, '')}`
}

export function firstLine(text) {
  return String(text ?? '').split('\n')[0].trim()
}

export function formatInr(value) {
  return `₹${Number(value).toLocaleString('en-IN')}`
}

// Description for a product that has none of its own. Without it every such product would repeat the
// shop's general text, and search engines treat repeated descriptions as duplicates.
export function productFallbackDescription({ name, price, shopName }) {
  return `${name}. Price ${formatInr(price)}. Order online from ${shopName || DEFAULT_SHOP}.`
}

export function productJsonLd({ site, product, shopName }) {
  const images = (Array.isArray(product.images) && product.images.length ? product.images : [product.image])
    .filter(Boolean).map(u => absoluteUrl(site, u))
  const price = Number(product.price)
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    ...(product.description ? { description: clip(product.description, 300) } : {}),
    ...(images.length ? { image: images } : {}),
    sku: String(product.id),
    ...(product.category ? { category: product.category } : {}),
    brand: { '@type': 'Brand', name: shopName || DEFAULT_SHOP },
    offers: {
      '@type': 'Offer',
      url: `${site}/products/${product.id}`,
      priceCurrency: 'INR',
      price: Number.isFinite(price) ? price.toFixed(2) : '0.00',
      availability: Number(product.stock) > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
    },
  }
}

export function organizationJsonLd({ site, settings = {}, shopName }) {
  const sameAs = [settings.instagram, settings.facebook].filter(u => /^https?:\/\//i.test(u || ''))
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${site}/#organization`,
        name: shopName || DEFAULT_SHOP,
        url: `${site}/`,
        logo: `${site}/icons/icon-512.png`,
        ...(settings.phone ? { telephone: settings.phone } : {}),
        ...(settings.email ? { email: settings.email } : {}),
        ...(settings.address ? { address: { '@type': 'PostalAddress', streetAddress: String(settings.address).replace(/\s*\n\s*/g, ', '), addressCountry: 'IN' } } : {}),
        ...(sameAs.length ? { sameAs } : {}),
      },
      { '@type': 'WebSite', '@id': `${site}/#website`, url: `${site}/`, name: shopName || DEFAULT_SHOP, publisher: { '@id': `${site}/#organization` } },
    ],
  }
}
