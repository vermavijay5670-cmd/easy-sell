import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useProducts } from '../context/ProductsContext'
import { useCart } from '../context/CartContext'
import { Plus, Minus, ShoppingCart, ArrowLeft, Ruler, Shield, Layers, CheckCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import ProductGallery from '../components/ProductGallery'
import FavouriteButton from '../components/FavouriteButton'
import { useLang } from '../context/LanguageContext'
import { useSettings } from '../context/SettingsContext'
import { useSeo } from '../lib/useSeo'
import { productJsonLd, absoluteUrl, productFallbackDescription } from '../lib/seoShared'
import { siteOrigin } from '../lib/siteOrigin'
import { photosOf } from '../lib/media'
import { hasVariants, defaultVariant, cartKey, keyOf, priceRange, bundleOf, optionAvailable } from '../lib/variants'
import PriceTag from '../components/PriceTag'

const highlights = [
  { icon: <Ruler className="w-4 h-4" />, text: 'CNC precision-punched' },
  { icon: <Shield className="w-4 h-4" />, text: 'IS-certified material' },
  { icon: <Layers className="w-4 h-4" />, text: 'Cut-to-size available' },
]

export default function ProductDetail() {
  const { t, localize } = useLang()
  const { id } = useParams()
  const { products, loading } = useProducts()
  const product = products.find(p => p.id === Number(id))
  const { shopName } = useSettings()
  const site = siteOrigin()
  // Until the database has answered, the list still holds the built-in sample products, so nothing can be
  // said about this product yet. Saying "not found" + noindex here would tell a search engine that reads
  // the page at that moment to drop a product that does exist.
  useSeo(loading ? {} : product ? {
    title: localize(product, 'name'),
    description: localize(product, 'description')
      || productFallbackDescription({ name: localize(product, 'name'), price: product.price, shopName }),
    image: absoluteUrl(site, photosOf(product)[0]) || undefined,
    path: `/products/${product.id}`,
    type: 'product',
    jsonLd: productJsonLd({ site, product, shopName }),
  } : { title: 'Product not found', noindex: true })
  const { cart, addToCart, updateQuantity } = useCart()
  const [pickedId, setPickedId] = useState(null)
  const withOptions = hasVariants(product)
  // the chosen option (first one that is in stock until the customer picks)
  const variant = withOptions ? (product.variants.find(v => v.id === pickedId) || defaultVariant(product)) : undefined
  const price = variant ? variant.price : product?.price
  // how many of the chosen option the shop can supply (all options draw from the product's one stock)
  const stock = product ? optionAvailable(product, variant) : 0
  const cartItem = product ? cart.find(item => keyOf(item) === cartKey(product.id, variant?.id)) : undefined

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] text-slate-400">
        {t('Loading…')}
      </div>
    )
  }

  if (!product) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 text-center">
        <span className="text-6xl">😕</span>
        <h1 className="text-xl font-semibold text-slate-700 mt-4">{t('Product not found')}</h1>
        <Link to="/products" className="mt-4 inline-block text-amber-600 hover:underline">{t('← Back to Products')}</Link>
      </div>
    )
  }

  const handleAdd = () => {
    addToCart(product, variant)
    toast.success(t('{name} added to cart!', { name: localize(product, 'name') }), { icon: '🛒' })
  }

  return (
    <div className="bg-slate-50 min-h-screen">
      {/* Back bar */}
      <div className="bg-slate-900 border-b border-slate-700 px-4 py-3">
        <div className="max-w-5xl mx-auto">
          <Link to="/products" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-amber-400 transition-colors">
            <ArrowLeft className="w-4 h-4" /> {t('Back to Catalogue')}
          </Link>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden border border-slate-100 md:flex gap-0">

          {/* Photos / video */}
          <ProductGallery key={product.id} product={product} />

          {/* Details */}
          <div className="md:w-1/2 p-7 flex flex-col">
            {product.badge && (
              <span className="inline-block text-xs font-bold px-3 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200 mb-3 w-fit">
                {t(product.badge)}
              </span>
            )}

            <div className="flex items-start justify-between gap-3">
              <h1 className="text-xl md:text-2xl font-bold text-slate-800 mb-1 leading-snug">{localize(product, 'name')}</h1>
              <FavouriteButton productId={product.id} className="shrink-0 !bg-slate-50" />
            </div>
            <p className="text-sm text-slate-400 mb-4 font-medium">{product.unit}</p>

            <p className="text-slate-600 text-sm leading-relaxed mb-5">{localize(product, 'description')}</p>

            {/* Highlights */}
            <div className="flex flex-col gap-1.5 mb-6">
              {highlights.map((h, i) => (
                <div key={i} className="flex items-center gap-2 text-sm text-slate-500">
                  <span className="text-amber-500">{h.icon}</span>
                  {t(h.text)}
                </div>
              ))}
            </div>

            {/* Price */}
            <div className="flex items-center gap-3 mb-6">
              <PriceTag size="detail" price={price} mrp={variant ? variant.mrp : product.mrp} />
              {stock > 0 && stock < 10 && (
                <span className="text-xs text-red-600 bg-red-50 border border-red-100 px-2 py-0.5 rounded-full font-semibold">
                  {t('Only {stock} left!', { stock })}
                </span>
              )}
            </div>

            {/* Options chosen by the admin (thickness, size, ...) */}
            {withOptions && (
              <div className="mb-6" role="radiogroup" aria-label={t('Options')}>
                <p className="text-sm font-medium text-slate-700 mb-2">
                  {t('Choose an option')}
                  {priceRange(product).varies && <span className="text-slate-400 font-normal"> · ₹{priceRange(product).min.toLocaleString()} – ₹{priceRange(product).max.toLocaleString()}</span>}
                </p>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map(v => {
                    const selected = v.id === variant.id
                    const sold = optionAvailable(product, v) < 1
                    return (
                      <button
                        key={v.id} type="button" role="radio" aria-checked={selected} disabled={sold}
                        onClick={() => setPickedId(v.id)}
                        className={`px-3.5 py-2 rounded-xl border text-sm text-left transition-colors ${
                          selected ? 'border-amber-500 bg-amber-50 text-slate-900 ring-2 ring-amber-400'
                          : sold ? 'border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed line-through'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-amber-400'}`}
                      >
                        <span className="font-semibold">{v.label}</span>
                        <span className={`block text-xs ${sold ? 'text-slate-300' : 'text-slate-500'}`}>
                          {sold ? t('Sold out') : `₹${v.price.toLocaleString()}`}
                        </span>
                        {!sold && bundleOf(v) > 1 && (
                          <span className="block text-[11px] text-slate-400">{t('Bundle of {n}', { n: bundleOf(v) })}</span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Stock indicator */}
            {stock > 0 && (
              <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-5">
                <CheckCircle className="w-3.5 h-3.5" />
                {t('In stock — ready to ship')}
              </div>
            )}

            {/* Add to Cart */}
            {stock === 0 ? (
              <button disabled className="w-full bg-slate-100 text-slate-400 py-3.5 rounded-xl font-semibold cursor-not-allowed">
                {t('Out of Stock')}
              </button>
            ) : cartItem ? (
              <div className="flex items-center gap-4">
                <button
                  aria-label={t('Decrease quantity of {name}', { name: localize(product, 'name') })}
                  onClick={() => updateQuantity(keyOf(cartItem), cartItem.quantity - 1)}
                  className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-2xl font-bold w-8 text-center text-slate-800">{cartItem.quantity}</span>
                <button
                  aria-label={t('Increase quantity of {name}', { name: localize(product, 'name') })}
                  onClick={() => updateQuantity(keyOf(cartItem), cartItem.quantity + 1)}
                  className="w-11 h-11 rounded-xl bg-amber-500 hover:bg-amber-400 flex items-center justify-center text-slate-900 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <span className="text-sm text-amber-600 font-semibold ml-1">{t('In Cart')}</span>
              </div>
            ) : (
              <button
                onClick={handleAdd}
                className="flex items-center justify-center gap-2.5 bg-slate-900 hover:bg-amber-500 hover:text-slate-900 text-white font-bold py-3.5 px-6 rounded-xl transition-colors w-full text-base shadow-md"
              >
                <ShoppingCart className="w-5 h-5" />
                {t('Add to Cart')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
