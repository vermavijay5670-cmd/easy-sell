import { Link } from 'react-router-dom'
import { ShoppingBag, Plus, Minus, Trash2, Layers } from 'lucide-react'
import { useCart } from '../context/CartContext'
import { useLang } from '../context/LanguageContext'
import { useSeo } from '../lib/useSeo'
import { keyOf } from '../lib/variants'

const NO_PHOTO = "data:image/svg+xml;utf8," + encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96">
  <rect width="96" height="96" fill="#0c2d14"/>
  <pattern id="p" x="0" y="0" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="2" fill="#1a3f22"/></pattern>
  <rect width="96" height="96" fill="url(#p)"/>
</svg>
`)

// The full cart: the items with quantity controls, the totals and the way to check out.
export default function Cart() {
  const { t, localize } = useLang()
  const { cart, removeFromCart, updateQuantity, cartTotal } = useCart()
  useSeo({ title: 'Cart', noindex: true })

  if (cart.length === 0) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <div className="mx-auto w-20 h-20 rounded-2xl bg-slate-100 flex items-center justify-center"><ShoppingBag className="w-9 h-9 text-slate-300" /></div>
        <h1 className="text-xl font-bold text-slate-800 mt-5">{t('Your cart is empty!')}</h1>
        <p className="text-slate-500 mt-1">{t('Browse our catalogue to add plates')}</p>
        <Link to="/products" className="inline-block mt-6 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold px-8 py-3 rounded-xl">{t('Start Shopping')}</Link>
      </div>
    )
  }

  const total = `₹${cartTotal.toLocaleString()}`

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 pb-48 lg:pb-10">
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-slate-800">{t('Your Cart')}</h1>
        <p className="text-sm text-slate-500">{t('You have {n} item(s) in your cart.', { n: cart.length })}</p>
      </div>

      <div className="lg:grid lg:grid-cols-[1fr_20rem] lg:gap-6 lg:items-start">
        <ul className="space-y-3">
          {cart.map(item => {
            const name = localize(item, 'name')
            const lineName = item.variant ? `${name} (${item.variant})` : name
            return (
              <li key={keyOf(item)} className="flex gap-3 sm:gap-4 bg-white border border-slate-100 rounded-2xl p-3 sm:p-4 shadow-sm">
                <Link to={`/products/${item.id}`} className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-slate-800 shrink-0">
                  <img
                    src={item.image || NO_PHOTO}
                    alt={name}
                    className="w-full h-full object-cover"
                    onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = NO_PHOTO }}
                  />
                </Link>
                <div className="flex-1 min-w-0 flex flex-col">
                  <div className="flex items-start gap-2">
                    <Link to={`/products/${item.id}`} className="flex-1 font-semibold text-slate-800 leading-snug line-clamp-2 hover:text-amber-700">{name}</Link>
                    <button
                      type="button"
                      onClick={() => removeFromCart(keyOf(item))}
                      aria-label={t('Remove {name}', { name: lineName })}
                      className="p-1.5 -mr-1.5 -mt-1 text-slate-300 hover:text-red-500 transition-colors"
                    >
                      <Trash2 className="w-[18px] h-[18px]" />
                    </button>
                  </div>
                  {item.variant && <p className="text-xs font-semibold text-slate-600 mt-0.5 truncate">{item.variant}</p>}
                  <p className="flex items-center gap-1 text-xs text-slate-400 mt-0.5 truncate"><Layers className="w-3 h-3 shrink-0" /> {item.unit}</p>
                  {item.stock > 0 && item.stock <= 5 && <p className="text-xs font-semibold text-red-500 mt-0.5">{t('Only {stock} left!', { stock: item.stock })}</p>}
                  <div className="flex items-end justify-between gap-2 mt-auto pt-2">
                    <div>
                      <p className="text-amber-700 font-bold text-lg leading-none">₹{(item.price * item.quantity).toLocaleString()}</p>
                      {item.quantity > 1 && <p className="text-xs text-slate-400 mt-1">{t('₹{price} each', { price: item.price.toLocaleString() })}</p>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQuantity(keyOf(item), item.quantity - 1)}
                        aria-label={t('Decrease quantity of {name}', { name: lineName })}
                        className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-7 text-center font-bold text-slate-800" aria-live="polite">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(keyOf(item), item.quantity + 1)}
                        aria-label={t('Increase quantity of {name}', { name: lineName })}
                        className="w-8 h-8 rounded-lg bg-amber-500 hover:bg-amber-600 flex items-center justify-center text-slate-900 transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>

        {/* Summary: on computers a card beside the items */}
        <aside className="hidden lg:block bg-white border border-slate-100 rounded-2xl shadow-sm p-5 sticky top-24" aria-label={t('Order Summary')}>
          <h2 className="font-bold text-slate-800 mb-4">{t('Order Summary')}</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">{t('Subtotal')}</dt><dd className="font-semibold text-slate-800">{total}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">{t('Delivery')}</dt><dd className="font-semibold text-green-600">{t('FREE')}</dd></div>
            <div className="flex justify-between border-t border-slate-100 pt-3 mt-3 text-base"><dt className="font-bold text-slate-800">{t('Total')}</dt><dd className="font-bold text-amber-700 text-lg">{total}</dd></div>
          </dl>
          <Link to="/checkout" className="block w-full mt-5 bg-slate-900 hover:bg-amber-500 hover:text-slate-900 text-white text-center font-bold py-3 rounded-xl transition-colors">{t('Proceed to Checkout →')}</Link>
          <Link to="/products" className="block w-full mt-2 text-center text-sm text-slate-500 hover:text-slate-700 py-2">{t('Continue Shopping')}</Link>
        </aside>
      </div>

      <Link to="/products" className="lg:hidden block text-center text-sm font-medium text-amber-700 mt-5">{t('Continue Shopping')}</Link>

      {/* Summary on phones and tablets: stays above the bottom bar so checking out is always one tap away */}
      <div
        className="lg:hidden fixed inset-x-0 z-30 px-3 pointer-events-none"
        style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
      >
        <div className="pointer-events-auto max-w-lg mx-auto bg-white border border-slate-200 rounded-2xl shadow-[0_8px_30px_rgba(12,45,20,0.18)] p-3">
          <div className="flex items-center justify-between px-1 pb-2.5">
            <span className="text-sm text-slate-500">{t('Subtotal')} <span className="text-green-600 font-semibold">· {t('Delivery')} {t('FREE')}</span></span>
            <span className="text-xl font-bold text-amber-700">{total}</span>
          </div>
          <Link to="/checkout" className="block w-full bg-amber-500 hover:bg-amber-600 text-slate-900 text-center font-bold py-3 rounded-xl transition-colors">{t('Proceed to Checkout →')}</Link>
        </div>
      </div>
    </div>
  )
}
