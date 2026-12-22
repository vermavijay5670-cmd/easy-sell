import { escapeXml } from '../src/lib/seoShared.js'
import { siteUrl, supabaseGet } from './_shared.js'

// /sitemap.xml: the public pages, every active product and every category that has products
export default async function handler(req, res) {
  const site = siteUrl(req)
  const rows = await supabaseGet('products?select=id,category,updated_at&active=not.is.false&order=id.asc&limit=1000')
  const products = Array.isArray(rows) ? rows : []

  const urls = [
    { loc: `${site}/`, priority: '1.0' },
    { loc: `${site}/products`, priority: '0.9' },
    { loc: `${site}/terms`, priority: '0.3' },
    ...[...new Set(products.map(p => p.category).filter(Boolean))].map(c => ({ loc: `${site}/products?category=${encodeURIComponent(c)}`, priority: '0.7' })),
    ...products.map(p => ({ loc: `${site}/products/${p.id}`, lastmod: p.updated_at ? String(p.updated_at).slice(0, 10) : '', priority: '0.8' })),
  ]

  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(u => `  <url><loc>${escapeXml(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}<priority>${u.priority}</priority></url>`).join('\n') +
    '\n</urlset>\n'

  res.statusCode = 200
  res.setHeader('Content-Type', 'application/xml; charset=utf-8')
  // when the database could not be read the list has no products: do not keep that short list for an hour
  res.setHeader('Cache-Control', Array.isArray(rows) ? 'public, s-maxage=3600, stale-while-revalidate=86400' : 'no-store')
  res.end(xml)
}
