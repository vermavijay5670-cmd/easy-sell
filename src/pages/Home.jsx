import { Link } from 'react-router-dom'
import { ShoppingBag, Star, Sprout, Banknote, PartyPopper, Phone, ChevronRight } from 'lucide-react'
import { useProducts } from '../context/ProductsContext'
import { useSettings } from '../context/SettingsContext'
import ProductCard from '../components/ProductCard'
import ScrollRow from '../components/ScrollRow'
import { useLang } from '../context/LanguageContext'
import { useSeo } from '../lib/useSeo'
import { firstLine, organizationJsonLd } from '../lib/seoShared'
import { siteOrigin } from '../lib/siteOrigin'

// SVG dot pattern for the hero background
function DotPattern() {
  return (
    <svg
      className="absolute inset-0 w-full h-full opacity-10 pointer-events-none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern id="holes" x="0" y="0" width="30" height="30" patternUnits="userSpaceOnUse">
          <circle cx="15" cy="15" r="4" fill="currentColor" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#holes)" />
    </svg>
  )
}

// icons of the three "why choose us" cards, in card order (fresh, pay on delivery, bulk orders)
const whyIcons = [
  <Sprout key="fresh" className="w-7 h-7 text-amber-500" />,
  <Banknote key="cod" className="w-7 h-7 text-amber-500" />,
  <PartyPopper key="bulk" className="w-7 h-7 text-amber-500" />,
]

// soft tile colours for the category pictures, used in turn
const TILE_TINTS = ['bg-emerald-50', 'bg-amber-50', 'bg-sky-50', 'bg-teal-50', 'bg-orange-50', 'bg-rose-50', 'bg-lime-50', 'bg-violet-50']

// title (and a small line under it) on the left, "See all" on the right
function RowHeader({ title, subtitle, to }) {
  const { t } = useLang()
  return (
    <div className="flex items-end justify-between gap-4 mb-4">
      <div className="min-w-0">
        <h2 className="text-xl md:text-2xl font-bold text-slate-800 leading-tight">{title}</h2>
        {subtitle ? <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p> : null}
      </div>
      <Link to={to} className="shrink-0 inline-flex items-center gap-0.5 text-sm font-semibold text-amber-600 hover:text-amber-700">
        {t('See all')} <ChevronRight className="w-4 h-4" />
      </Link>
    </div>
  )
}

// the last item of a row: a way to see everything
function SeeAllTile({ to, className = '', children }) {
  const { t } = useLang()
  return (
    <Link to={to} className={`shrink-0 snap-start flex flex-col items-center justify-center gap-2 text-amber-700 font-semibold text-sm ${className}`}>
      <span className="w-12 h-12 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center"><ChevronRight className="w-6 h-6" /></span>
      {children || t('See all')}
    </Link>
  )
}

// a row of products (the shop's product cards, side by side)
function ProductRow({ products, to }) {
  return (
    <ScrollRow>
      {products.map(product => (
        <div key={product.id} className="shrink-0 snap-start flex w-[44vw] min-w-[10.5rem] max-w-[14rem] sm:w-52 lg:w-56">
          <div className="w-full"><ProductCard product={product} /></div>
        </div>
      ))}
      <SeeAllTile to={to} className="w-28 rounded-2xl border border-dashed border-slate-300 bg-white/60" />
    </ScrollRow>
  )
}

export default function Home() {
  const { t } = useLang()
  const { products } = useProducts()
  const { shopName, settings, categories } = useSettings()
  useSeo({
    absoluteTitle: `${shopName} - ${firstLine(t(settings.hero_title))}`,
    path: '/',
    jsonLd: organizationJsonLd({ site: siteOrigin(), settings, shopName }),
  })
  const [heroTop, ...heroRest] = t(settings.hero_title).split('\n')
  const testimonials = settings.testimonials || []
  const featuredProducts = products.slice(0, 12)
  const shopCategories = categories.slice(1) // the first one is "All"
  const categoryRows = shopCategories
    .map(cat => ({ cat, items: products.filter(p => p.category === cat.id).slice(0, 12) }))
    .filter(row => row.items.length > 0) // a category with no products shows no row
  const hc = settings.home_content

  return (
    <div className="bg-slate-50">

      {/* ── Hero ── */}
      <section className="relative bg-slate-900 text-white overflow-hidden min-h-[520px] flex items-center">
        <DotPattern />
        {/* Amber gradient glow */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-72 h-72 bg-amber-500/5 rounded-full blur-2xl" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 md:py-28 w-full">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 bg-amber-500/20 border border-amber-500/40 text-amber-300 text-sm px-4 py-1.5 rounded-full mb-6 backdrop-blur-sm">
              {t(settings.hero_badge)}
            </div>
            <h1 className="text-4xl md:text-6xl font-bold leading-tight mb-6">
              {heroTop}
              {heroRest.length > 0 && (
                <>
                  <br />
                  <span className="text-amber-400">{heroRest.join(' ')}</span>
                </>
              )}
            </h1>
            <p className="text-lg md:text-xl text-slate-300 max-w-2xl mb-10 leading-relaxed">
              {t(settings.hero_subtitle)}
            </p>
            <div className="flex flex-wrap gap-4">
              <Link
                to="/products"
                className="inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-900 font-bold px-8 py-3.5 rounded-lg text-lg transition-colors shadow-lg shadow-amber-500/25"
              >
                <ShoppingBag className="w-5 h-5" />
                {t(hc.hero_button)}
              </Link>
              {settings.phone && (
                <a
                  href={`tel:${String(settings.phone).replace(/[^\d+]/g, '')}`}
                  className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold px-8 py-3.5 rounded-lg text-lg transition-colors backdrop-blur-sm"
                >
                  <Phone className="w-5 h-5" />
                  {t(hc.hero_call_button)}
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── Shop by category, popular products, and one row for each category ── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-10 space-y-10">
        <section aria-labelledby="home-categories">
          <RowHeader title={<span id="home-categories">{t(hc.categories_title)}</span>} subtitle={t(hc.categories_subtitle)} to="/products" />
          <ScrollRow>
            {shopCategories.map((cat, i) => (
              <Link key={cat.id} to={`/products?category=${cat.id}`} className="group shrink-0 snap-start w-[26vw] min-w-[5.5rem] max-w-[8.5rem] sm:w-32 lg:w-36">
                <div className={`relative overflow-hidden aspect-square rounded-2xl ${TILE_TINTS[i % TILE_TINTS.length]} flex items-center justify-center text-5xl sm:text-6xl transition-transform group-hover:scale-[1.04]`}>
                  <span aria-hidden="true">{cat.icon}</span>
                  {/* the category picture covers the icon; if it cannot load, the icon shows instead */}
                  {cat.image && <img src={cat.image} alt="" loading="lazy" onError={e => { e.currentTarget.style.display = 'none' }} className="absolute inset-0 w-full h-full object-cover" />}
                </div>
                <p className="mt-2 text-center text-sm font-semibold text-slate-700 leading-tight">{t(cat.name)}</p>
              </Link>
            ))}
            <SeeAllTile to="/products" className="w-[26vw] min-w-[5.5rem] max-w-[8.5rem] sm:w-32 lg:w-36 aspect-square self-start rounded-2xl border border-dashed border-slate-300 bg-white/60" />
          </ScrollRow>
        </section>

        {featuredProducts.length > 0 && (
          <section aria-labelledby="home-popular">
            <RowHeader title={<span id="home-popular">{t(hc.featured_title)}</span>} subtitle={t(hc.featured_subtitle)} to="/products" />
            <ProductRow products={featuredProducts} to="/products" />
          </section>
        )}

        {categoryRows.map(({ cat, items }) => (
          <section key={cat.id} aria-label={t(cat.name)}>
            <RowHeader title={t(cat.name)} to={`/products?category=${cat.id}`} />
            <ProductRow products={items} to={`/products?category=${cat.id}`} />
          </section>
        ))}
      </div>

      {/* ── Why Choose Us ── */}
      <section className="bg-slate-800 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl md:text-3xl font-bold text-white mb-2 text-center">{t(hc.why_title, { shop: shopName })}</h2>
          <p className="text-slate-400 text-center mb-10">{t(hc.why_subtitle)}</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {hc.why_items.map((item, i) => (
              <div key={i} className="bg-slate-700/50 border border-slate-600 rounded-2xl p-6 hover:border-amber-500/40 transition-colors">
                <div className="inline-flex items-center justify-center w-14 h-14 bg-slate-800 rounded-xl border border-slate-600 mb-4">
                  {whyIcons[i]}
                </div>
                <h3 className="font-bold text-lg text-white mb-2">{t(item.title)}</h3>
                <p className="text-slate-400 text-sm leading-relaxed">{t(item.desc)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Testimonials ── */}
      {testimonials.length > 0 && (
        <section className="bg-white py-16 border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-2xl md:text-3xl font-bold text-slate-800 mb-2 text-center">{t(hc.reviews_title)}</h2>
            <div className="mb-10" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {testimonials.map((rev, i) => (
                <div key={i} className="bg-slate-50 border border-slate-100 rounded-2xl p-6 hover:shadow-md transition-shadow">
                  <div className="flex gap-0.5 mb-3">
                    {Array.from({ length: rev.stars }).map((_, si) => (
                      <Star key={si} className="w-4 h-4 text-amber-400 fill-amber-400" />
                    ))}
                  </div>
                  <p className="text-slate-600 text-sm leading-relaxed mb-4">"{rev.text}"</p>
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-full bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700 font-bold text-sm">
                      {rev.name[0]}
                    </div>
                    <div>
                      <p className="font-semibold text-sm text-slate-800">{rev.name}</p>
                      {rev.city && <p className="text-xs text-slate-400">{rev.city}</p>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
