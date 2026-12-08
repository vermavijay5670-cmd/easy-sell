// Product options ("variants"): e.g. thickness or size, each with its own price and stock.
// A product with variants shows "From ₹min" in lists; the customer picks one option on the product page.
// products.price / products.stock are kept in step by the admin form (lowest price, total stock).

export const MAX_VARIANTS = 20
export const MAX_VARIANT_LABEL = 60

export const hasVariants = (p) => Array.isArray(p?.variants) && p.variants.length > 0

export const normalizeVariants = (raw) => {
  if (!Array.isArray(raw)) return []
  return raw
    .filter(v => v && v.id != null && String(v.label ?? '').trim())
    .map(v => ({
      id: String(v.id),
      label: String(v.label).trim(),
      price: Number(v.price) || 0,
      stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
    }))
}

export const newVariantId = () => `v${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`

export const findVariant = (product, variantId) =>
  hasVariants(product) && variantId ? product.variants.find(v => v.id === variantId) : undefined

// first option that can still be bought (so the page doesn't open on a sold-out one)
export const defaultVariant = (product) =>
  hasVariants(product) ? (product.variants.find(v => v.stock > 0) || product.variants[0]) : undefined

// What one cart line is identified by. Plain products keep their numeric id, so old saved carts still work.
export const cartKey = (productId, variantId) => (variantId ? `${productId}:${variantId}` : productId)
export const keyOf = (item) => cartKey(item.id, item.variantId)

export const priceRange = (product) => {
  if (!hasVariants(product)) return { min: Number(product.price), max: Number(product.price), varies: false }
  const prices = product.variants.map(v => v.price)
  const min = Math.min(...prices), max = Math.max(...prices)
  return { min, max, varies: min !== max }
}

export const totalStock = (variants) => variants.reduce((s, v) => s + v.stock, 0)

// Checks the rows typed in the admin form. Returns { error } or { variants } ready to save.
export function cleanVariantRows(rows) {
  const out = []
  const seen = new Set()
  for (const [i, r] of rows.entries()) {
    const label = String(r.label ?? '').trim()
    const n = i + 1
    if (!label && r.price === '' && r.stock === '') continue // an untouched empty row is ignored
    if (!label) return { error: `Option ${n}: enter a name, e.g. 2 mm` }
    if (label.length > MAX_VARIANT_LABEL) return { error: `Option ${n}: the name is too long` }
    if (seen.has(label.toLowerCase())) return { error: `Two options are both called "${label}"` }
    seen.add(label.toLowerCase())
    const price = Number(r.price)
    if (!(price > 0)) return { error: `Option "${label}": enter a valid price` }
    const stock = Number(r.stock === '' ? 0 : r.stock)
    if (!Number.isFinite(stock) || stock < 0) return { error: `Option "${label}": stock can't be negative` }
    out.push({ id: r.id || newVariantId(), label, price, stock: Math.floor(stock) })
  }
  if (out.length > MAX_VARIANTS) return { error: `You can add up to ${MAX_VARIANTS} options` }
  return { variants: out }
}
