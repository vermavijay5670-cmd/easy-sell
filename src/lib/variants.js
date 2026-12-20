// Product options ("variants"): e.g. a single piece, a bundle of 50, a bundle of 100.
// Each option has its own name, its own price and a "bundle of" number. A product has ONE stock
// (in single units) shared by all its options: ordering one of an option takes `bundle` units from it.
// A product with options shows "From ₹min" in lists; the customer picks one option on the product page.
// products.price is kept in step by the admin form (lowest option price).

import { validMrp } from './discount'

export const MAX_VARIANTS = 20
export const MAX_VARIANT_LABEL = 60
export const MAX_BUNDLE = 100000

// units one purchase of this option (or cart line) takes from the product's stock
export const bundleOf = (v) => Math.min(MAX_BUNDLE, Math.max(1, Math.floor(Number(v?.bundle) || 1)))

export const hasVariants = (p) => Array.isArray(p?.variants) && p.variants.length > 0

export const normalizeVariants = (raw) => {
  if (!Array.isArray(raw)) return []
  return raw
    .filter(v => v && v.id != null && String(v.label ?? '').trim())
    .map(v => {
      const price = Number(v.price) || 0
      const mrp = validMrp(price, v.mrp) // optional original price, shown struck through
      return { id: String(v.id), label: String(v.label).trim(), price, bundle: bundleOf(v), ...(mrp ? { mrp } : {}) }
    })
}

export const newVariantId = () => `v${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`

export const findVariant = (product, variantId) =>
  hasVariants(product) && variantId ? product.variants.find(v => v.id === variantId) : undefined

// how many of an option can still be bought, given the stock left (in units) and the units already in the cart
export const maxQty = (stockUnits, bundle, usedByOthers = 0) =>
  Math.max(0, Math.floor((Number(stockUnits) - usedByOthers) / bundle))

// how many of this option the shop could sell right now, ignoring the cart
export const optionAvailable = (product, variant) => maxQty(product.stock, variant ? bundleOf(variant) : 1)

// first option that can still be bought (so the page doesn't open on a sold-out one)
export const defaultVariant = (product) =>
  hasVariants(product) ? (product.variants.find(v => optionAvailable(product, v) > 0) || product.variants[0]) : undefined

// units of one product that the cart lines already hold (leave out one line to ask "what do the others hold?")
export const unitsUsed = (lines, productId, exceptKey) =>
  lines.reduce((sum, i) => (i.id === productId && keyOf(i) !== exceptKey ? sum + i.quantity * bundleOf(i) : sum), 0)

// What one cart line is identified by. Plain products keep their numeric id, so old saved carts still work.
export const cartKey = (productId, variantId) => (variantId ? `${productId}:${variantId}` : productId)
export const keyOf = (item) => cartKey(item.id, item.variantId)

export const priceRange = (product) => {
  if (!hasVariants(product)) return { min: Number(product.price), max: Number(product.price), varies: false }
  const prices = product.variants.map(v => v.price)
  const min = Math.min(...prices), max = Math.max(...prices)
  return { min, max, varies: min !== max }
}

// What a product list shows: the selling price (the lowest option's, for a product with options) and, when set, the
// original price that goes with it.
export const listPrice = (product) => {
  if (!hasVariants(product)) return { price: Number(product.price), mrp: validMrp(product.price, product.mrp) }
  const cheapest = product.variants.reduce((a, v) => (v.price < a.price ? v : a))
  return { price: cheapest.price, mrp: validMrp(cheapest.price, cheapest.mrp) }
}

// Checks the rows typed in the admin form. Returns { error } or { variants } ready to save.
export function cleanVariantRows(rows) {
  const out = []
  const seen = new Set()
  for (const [i, r] of rows.entries()) {
    const label = String(r.label ?? '').trim()
    const n = i + 1
    const mrpText = r.mrp === undefined || r.mrp === null ? '' : String(r.mrp).trim()
    if (!label && r.price === '' && r.bundle === '' && mrpText === '') continue // an untouched empty row is ignored
    if (!label) return { error: `Option ${n}: enter a name, e.g. 2 mm` }
    if (label.length > MAX_VARIANT_LABEL) return { error: `Option ${n}: the name is too long` }
    if (seen.has(label.toLowerCase())) return { error: `Two options are both called "${label}"` }
    seen.add(label.toLowerCase())
    const price = Number(r.price)
    if (!(price > 0)) return { error: `Option "${label}": enter a valid price` }
    // empty means a single unit
    const bundle = Number(r.bundle === '' ? 1 : r.bundle)
    if (!Number.isInteger(bundle) || bundle < 1 || bundle > MAX_BUNDLE) return { error: `Option "${label}": "Bundle of" must be a whole number, 1 or more` }
    // optional original price (shown struck through): must be higher than the selling price
    let mrp
    if (mrpText !== '') {
      mrp = Number(mrpText)
      if (!(mrp > price)) return { error: `Option "${label}": the original price must be higher than the selling price (or leave it empty)` }
    }
    out.push({ id: r.id || newVariantId(), label, price, bundle, ...(mrp ? { mrp } : {}) })
  }
  if (out.length > MAX_VARIANTS) return { error: `You can add up to ${MAX_VARIANTS} options` }
  return { variants: out }
}
