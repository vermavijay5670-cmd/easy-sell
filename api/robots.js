import { siteUrl } from './_shared.js'

// /robots.txt: keeps private pages out of search results and points to the sitemap
export default function handler(req, res) {
  const site = siteUrl(req)
  const lines = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /account',
    'Disallow: /admin',
    'Disallow: /cart',
    'Disallow: /favourites',
    'Disallow: /checkout',
    'Disallow: /login',
    'Disallow: /my-orders',
    'Disallow: /order-confirmation',
    'Disallow: /reset-password',
    ...(site ? ['', `Sitemap: ${site}/sitemap.xml`] : []),
  ]
  res.statusCode = 200
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400')
  res.end(lines.join('\n') + '\n')
}
