import { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react'
import toast from 'react-hot-toast'
import { useProducts } from './ProductsContext'
import { useCustomerAuth } from './CustomerAuthContext'
import { useLang } from './LanguageContext'
import { hasVariants, findVariant, keyOf, cartKey, bundleOf, maxQty, unitsUsed } from '../lib/variants'

const CartContext = createContext()

// The key keeps its old name on purpose: renaming it would empty every customer's saved cart.
const CART_KEY = 'greenbasket-cart'

export function CartProvider({ children }) {
  const { products, live } = useProducts()
  const { customer } = useCustomerAuth()
  const { t } = useLang()
  const tRef = useRef(t) // the toasts below live inside callbacks, so always read the current language
  useEffect(() => { tRef.current = t })
  const [cart, setCart] = useState(() => {
    try {
      const saved = localStorage.getItem(CART_KEY)
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })
  const [isCartOpen, setIsCartOpen] = useState(false)
  const cartRef = useRef(cart)

  useEffect(() => {
    cartRef.current = cart
    localStorage.setItem(CART_KEY, JSON.stringify(cart))
  }, [cart])

  // Logging out empties the cart, so the next person on a shared phone doesn't see it
  const wasLoggedIn = useRef(false)
  useEffect(() => {
    if (customer) wasLoggedIn.current = true
    else if (wasLoggedIn.current) { wasLoggedIn.current = false; setCart([]) }
  }, [customer])

  // Keep the saved cart in line with the live shop: refresh prices, drop products that were
  // removed or sold out, and cap quantities at the available stock.
  useEffect(() => {
    if (!live) return
    const byId = new Map(products.map(p => [p.id, p]))
    const removed = []
    const adjusted = []
    let changed = false
    const next = []

    // all options of a product draw from the product's one stock, so count the units the earlier lines take
    const used = new Map()
    for (const item of cartRef.current) {
      const p = byId.get(item.id)
      const variant = findVariant(p, item.variantId)
      const gone = !p || (hasVariants(p) ? !variant : !!item.variantId)
      const bundle = variant ? bundleOf(variant) : 1
      const avail = gone ? 0 : maxQty(p.stock, bundle, used.get(p.id) || 0)
      if (gone || avail < 1) { removed.push(item.name); changed = true; continue }
      const quantity = Math.min(item.quantity, avail)
      if (quantity !== item.quantity) adjusted.push(p.name)
      used.set(p.id, (used.get(p.id) || 0) + quantity * bundle)
      const updated = {
        ...item, name: p.name, name_hi: p.name_hi, price: variant ? variant.price : p.price,
        unit: p.unit, image: p.image, stock: p.stock, quantity,
        ...(variant ? { variant: variant.label, bundle } : {}),
      }
      if (['name', 'name_hi', 'price', 'unit', 'image', 'stock', 'quantity', 'variant', 'bundle'].some(k => updated[k] !== item[k])) changed = true
      next.push(updated)
    }

    if (!changed) return
    // oxlint-disable-next-line react/set-state-in-effect -- syncs the saved cart with the live shop data and shows the toasts below
    setCart(next)
    if (removed.length) toast.error(tRef.current('No longer available, removed from cart: {list}', { list: removed.join(', ') }), { duration: 5000 })
    if (adjusted.length) toast(tRef.current('Quantity reduced to available stock: {list}', { list: adjusted.join(', ') }), { duration: 5000 })
  }, [products, live])

  // the product's stock in units, from the live shop (or from when the line was added)
  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products])
  const poolOf = (item) => byId.get(item.id)?.stock ?? item.stock ?? Infinity

  // A cart line is a product, or one option (variant) of a product. `stock` on a saved line is the
  // product's stock in units; the cart returned below replaces it with the most that line can hold.
  const lineFor = (product, variant, quantity) => {
    const { variants: _v, ...rest } = product
    return variant
      ? { ...rest, variantId: variant.id, variant: variant.label, bundle: bundleOf(variant), price: variant.price, quantity }
      : { ...rest, quantity }
  }

  const addToCart = (product, variant) => {
    if (hasVariants(product) && !variant) { toast.error(tRef.current('Please choose an option')); return }
    const key = cartKey(product.id, variant?.id)
    const existing = cart.find(item => keyOf(item) === key)
    const limit = maxQty(product.stock ?? Infinity, variant ? bundleOf(variant) : 1, unitsUsed(cart, product.id, key))
    if ((existing?.quantity ?? 0) + 1 > limit) {
      toast.error(limit > 0 ? tRef.current('Only {n} available', { n: limit }) : tRef.current('Not enough stock left for this option'))
      return
    }
    setCart(prev => {
      const found = prev.find(item => keyOf(item) === key)
      if (found) {
        return prev.map(item => keyOf(item) === key ? { ...item, quantity: item.quantity + 1 } : item)
      }
      return [...prev, lineFor(product, variant, 1)]
    })
  }

  // Add many products at once (used by "Order again"). Quantities are capped at stock; unavailable ones are skipped.
  const addItems = (lines) => {
    const skipped = []
    let next = [...cartRef.current]
    for (const { product, variant, quantity } of lines) {
      const label = product ? (variant ? `${product.name} (${variant.label})` : product.name) : tRef.current('an item')
      const key = product ? cartKey(product.id, variant?.id) : null
      const avail = product ? maxQty(product.stock, variant ? bundleOf(variant) : 1, unitsUsed(next, product.id, key)) : 0
      const idx = product ? next.findIndex(i => keyOf(i) === key) : -1
      const have = idx >= 0 ? next[idx].quantity : 0
      // `avail` already leaves out this line's own units, so it is the most this line can be
      if (!product || avail < 1) { skipped.push(label); continue }
      const qty = Math.min(have + quantity, avail)
      if (qty < have + quantity) skipped.push(tRef.current('{name} (only {n} available)', { name: label, n: avail }))
      next = idx >= 0
        ? next.map((i, n) => n === idx ? { ...i, quantity: qty } : i)
        : [...next, lineFor(product, variant, qty)]
    }
    setCart(next)
    return skipped
  }

  // removeFromCart / updateQuantity take the line's key: keyOf(item)
  const removeFromCart = (key) => {
    setCart(prev => prev.filter(item => keyOf(item) !== key))
  }

  const updateQuantity = (key, qty) => {
    if (qty < 1) {
      removeFromCart(key)
      return
    }
    const item = cart.find(i => keyOf(i) === key)
    if (item) {
      const limit = maxQty(poolOf(item), bundleOf(item), unitsUsed(cart, item.id, key))
      if (qty > limit) {
        toast.error(tRef.current('Only {n} available', { n: limit }))
        qty = limit
      }
    }
    setCart(prev => prev.map(i => keyOf(i) === key ? { ...i, quantity: qty } : i))
  }

  const clearCart = () => setCart([])

  // what the pages see: each line's `stock` is the most of that line the shop could supply right now
  const shownCart = useMemo(
    () => cart.map(item => ({ ...item, stock: maxQty(byId.get(item.id)?.stock ?? item.stock ?? Infinity, bundleOf(item), unitsUsed(cart, item.id, keyOf(item))) })),
    [cart, byId],
  )

  const cartTotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0)

  return (
    <CartContext.Provider value={{
      cart: shownCart,
      addToCart,
      addItems,
      removeFromCart,
      updateQuantity,
      clearCart,
      cartTotal,
      cartCount,
      isCartOpen,
      setIsCartOpen,
    }}>
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const context = useContext(CartContext)
  if (!context) throw new Error('useCart must be used within CartProvider')
  return context
}
