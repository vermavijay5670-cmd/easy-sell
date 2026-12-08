import { createContext, useContext, useState, useEffect, useRef } from 'react'
import toast from 'react-hot-toast'
import { useProducts } from './ProductsContext'
import { useCustomerAuth } from './CustomerAuthContext'
import { useLang } from './LanguageContext'
import { hasVariants, findVariant, keyOf, cartKey } from '../lib/variants'

const CartContext = createContext()

export function CartProvider({ children }) {
  const { products, live } = useProducts()
  const { customer } = useCustomerAuth()
  const { t } = useLang()
  const tRef = useRef(t) // the toasts below live inside callbacks, so always read the current language
  tRef.current = t
  const [cart, setCart] = useState(() => {
    try {
      const saved = localStorage.getItem('greenbasket-cart')
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })
  const [isCartOpen, setIsCartOpen] = useState(false)
  const cartRef = useRef(cart)

  useEffect(() => {
    cartRef.current = cart
    localStorage.setItem('greenbasket-cart', JSON.stringify(cart))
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

    for (const item of cartRef.current) {
      const p = byId.get(item.id)
      // what can be bought for this line: the chosen option's stock, or the product's
      const variant = findVariant(p, item.variantId)
      const gone = !p || (hasVariants(p) ? !variant : !!item.variantId)
      const avail = variant ? variant.stock : p?.stock
      if (gone || avail < 1) { removed.push(item.name); changed = true; continue }
      const quantity = Math.min(item.quantity, avail)
      if (quantity !== item.quantity) adjusted.push(p.name)
      const updated = {
        ...item, name: p.name, name_hi: p.name_hi, price: variant ? variant.price : p.price,
        unit: p.unit, image: p.image, stock: avail, quantity,
        ...(variant ? { variant: variant.label } : {}),
      }
      if (['name', 'name_hi', 'price', 'unit', 'image', 'stock', 'quantity', 'variant'].some(k => updated[k] !== item[k])) changed = true
      next.push(updated)
    }

    if (!changed) return
    setCart(next)
    if (removed.length) toast.error(tRef.current('No longer available, removed from cart: {list}', { list: removed.join(', ') }), { duration: 5000 })
    if (adjusted.length) toast(tRef.current('Quantity reduced to available stock: {list}', { list: adjusted.join(', ') }), { duration: 5000 })
  }, [products, live])

  // A cart line is a product, or one option (variant) of a product.
  const lineFor = (product, variant, quantity) => {
    const { variants: _v, ...rest } = product
    return variant
      ? { ...rest, variantId: variant.id, variant: variant.label, price: variant.price, stock: variant.stock, quantity }
      : { ...rest, quantity }
  }

  const addToCart = (product, variant) => {
    if (hasVariants(product) && !variant) { toast.error(tRef.current('Please choose an option')); return }
    const key = cartKey(product.id, variant?.id)
    const existing = cart.find(item => keyOf(item) === key)
    const limit = (variant ? variant.stock : product.stock) ?? Infinity
    if ((existing?.quantity ?? 0) + 1 > limit) {
      toast.error(tRef.current('Only {n} available', { n: limit }))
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
      const avail = variant ? variant.stock : product?.stock
      const label = product ? (variant ? `${product.name} (${variant.label})` : product.name) : tRef.current('an item')
      if (!product || avail < 1) { skipped.push(label); continue }
      const key = cartKey(product.id, variant?.id)
      const idx = next.findIndex(i => keyOf(i) === key)
      const have = idx >= 0 ? next[idx].quantity : 0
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
    if (item?.stock != null && qty > item.stock) {
      toast.error(tRef.current('Only {n} available', { n: item.stock }))
      qty = item.stock
    }
    setCart(prev => prev.map(i => keyOf(i) === key ? { ...i, quantity: qty } : i))
  }

  const clearCart = () => setCart([])

  const cartTotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0)

  return (
    <CartContext.Provider value={{
      cart,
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
