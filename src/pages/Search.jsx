import { Link, useSearchParams } from 'react-router-dom'
import { Search as SearchIcon, X, Package } from 'lucide-react'
import { useSettings } from '../context/SettingsContext'
import { useProducts } from '../context/ProductsContext'
import { useLang } from '../context/LanguageContext'
import { useSeo } from '../lib/useSeo'
import { searchProducts } from '../lib/searchProducts'
import ProductCard from '../components/ProductCard'

export default function Search() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const { categories } = useSettings()
  const { products } = useProducts()
  const { t } = useLang()
  useSeo({ title: 'Search', noindex: true })

  const results = searchProducts(products, q, categories)
  const shortcuts = categories.filter(c => c.id !== 'all' && products.some(p => p.category === c.id))
  const setQ = (value) => setParams(value ? { q: value } : {}, { replace: true })

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <h1 className="sr-only">{t('Search products')}</h1>
      <div className="relative max-w-2xl mx-auto">
        <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" aria-hidden="true" />
        <input
          type="search"
          value={q}
          onChange={e => setQ(e.target.value)}
          autoFocus
          enterKeyHint="search"
          aria-label={t('Search products')}
          placeholder={t('Type a name, size or material')}
          className="w-full rounded-2xl border border-slate-200 bg-white pl-12 pr-11 py-3.5 text-base text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
        />
        {q && (
          <button type="button" onClick={() => setQ('')} aria-label={t('Clear search')} className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {!q.trim() && (
        <div className="max-w-2xl mx-auto mt-8">
          <p className="text-sm font-semibold text-slate-500 mb-3">{t('Or browse a category')}</p>
          <div className="flex flex-wrap gap-2">
            <Link to="/products" className="px-4 py-2 rounded-full bg-white border border-slate-200 text-sm font-medium text-slate-700 hover:border-amber-400">{t('All Products')}</Link>
            {shortcuts.map(cat => (
              <Link key={cat.id} to={`/products?category=${encodeURIComponent(cat.id)}`} className="px-4 py-2 rounded-full bg-white border border-slate-200 text-sm font-medium text-slate-700 hover:border-amber-400">
                {cat.icon} {t(cat.name)}
              </Link>
            ))}
          </div>
        </div>
      )}

      {q.trim() && results.length > 0 && (
        <div className="mt-6">
          <p className="text-sm text-slate-500 mb-4">{t(results.length === 1 ? '{n} product found' : '{n} products found', { n: results.length })}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-5">
            {results.map(p => <ProductCard key={p.id} product={p} />)}
          </div>
        </div>
      )}

      {q.trim() && results.length === 0 && (
        <div className="text-center py-16">
          <Package className="w-12 h-12 text-slate-300 mx-auto" />
          <p className="text-lg font-semibold text-slate-700 mt-3">{t('No plates found')}</p>
          <p className="text-slate-500 text-sm mt-1">{t('Try a different search term or category')}</p>
        </div>
      )}
    </div>
  )
}
