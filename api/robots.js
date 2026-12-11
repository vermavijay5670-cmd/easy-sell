import { siteUrl } from './_shared.js'

// /robots.txt: lets search engines read every page and points them to the sitemap.
//
// Private pages (cart, checkout, login, account, admin ...) are NOT listed here on purpose. They are kept
// out of search results by "noindex" (the X-Robots-Tag header in vercel.json and the tag set by useSeo).
// A page blocked here can never be read, so its "noindex" would never be seen and the bare address could
// still show up in Google as "Indexed, though blocked by robots.txt".
export default function handler(req, res) {
  const site = siteUrl(req)
  const lines = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    ...(site ? ['', `Sitemap: ${site}/sitemap.xml`] : []),
  ]
  res.statusCode = 200
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400')
  res.end(lines.join('\n') + '\n')
}
