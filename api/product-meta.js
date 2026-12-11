import { clip, escapeHtml, jsonLdString, productJsonLd, absoluteUrl, formatInr, productFallbackDescription } from '../src/lib/seoShared.js'
import { siteUrl, supabaseGet, shopInfo } from './_shared.js'

// Link previews (WhatsApp, Facebook, Telegram, X ...) do not run the website's JavaScript, so a shared
// product link would show the shop's generic text. vercel.json sends those apps here instead: it
// returns a small page with the product's own title, description, picture and price.
export default async function handler(req, res) {
  const id = String(req.query?.id ?? new URL(req.url, 'http://x').searchParams.get('id') ?? '')
  const site = siteUrl(req)
  res.setHeader('Content-Type', 'text/html; charset=utf-8')

  const rows = /^\d{1,9}$/.test(id)
    ? await supabaseGet(`products?select=id,name,description,price,image,images,stock,category&id=eq.${id}&active=not.is.false&limit=1`)
    : null
  const product = Array.isArray(rows) ? rows[0] : null

  if (!product) {
    res.statusCode = 404
    res.end('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Product not found</title></head><body><h1>Product not found</h1></body></html>')
    return
  }

  const { shopName } = await shopInfo()
  const url = `${site}/products/${product.id}`
  const title = `${product.name} | ${shopName}`
  const price = formatInr(product.price)
  const description = clip(product.description || productFallbackDescription({ name: product.name, price: product.price, shopName }), 160)
  const image = absoluteUrl(site, (Array.isArray(product.images) && product.images[0]) || product.image) || `${site}/og-image.png`

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${escapeHtml(url)}">
<meta property="og:type" content="product">
<meta property="og:site_name" content="${escapeHtml(shopName)}">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(url)}">
<meta property="og:image" content="${escapeHtml(image)}">
<meta property="product:price:amount" content="${escapeHtml(Number(product.price).toFixed(2))}">
<meta property="product:price:currency" content="INR">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta name="twitter:image" content="${escapeHtml(image)}">
<script type="application/ld+json">${jsonLdString(productJsonLd({ site, product, shopName }))}</script>
</head>
<body>
<h1>${escapeHtml(product.name)}</h1>
<p>${escapeHtml(price)}</p>
<p>${escapeHtml(product.description || '')}</p>
<p><a href="${escapeHtml(url)}">${escapeHtml(shopName)}</a></p>
</body>
</html>`
  res.statusCode = 200
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600')
  res.end(html)
}
