import { Link } from 'react-router-dom'
import { useSettings } from '../context/SettingsContext'
import { useProducts } from '../context/ProductsContext'
import { useLang } from '../context/LanguageContext'
import { useSeo } from '../lib/useSeo'

export default function Categories() {
  const { categories, shopName } = useSettings()
  const { products } = useProducts()
  const { t } = useLang()
  useSeo({ title: 'Categories', path: '/categories', description: `Browse every product category from ${shopName} and find the plate you need.` })

  const count = (id) => products.filter(p => p.category === id).length
  // the shop's own "All" filter is replaced by the All Products card, and empty categories would only be dead ends
  const shown = categories.filter(c => c.id !== 'all' && count(c.id) > 0)
  const card = 'flex flex-col items-center justify-center gap-2 bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md hover:border-amber-300 transition p-5 text-center min-h-[8.5rem]'

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-slate-800">{t('Shop by category')}</h1>
      <p className="text-slate-500 mt-1 mb-6">{t('Pick a category to see its products')}</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
        <Link to="/products" className={card}>
          <span className="text-4xl" aria-hidden="true">🗂️</span>
          <span className="font-semibold text-slate-800">{t('All Products')}</span>
          <span className="text-xs text-slate-400">{t('{n} products', { n: products.length })}</span>
        </Link>
        {shown.map(cat => (
          <Link key={cat.id} to={`/products?category=${encodeURIComponent(cat.id)}`} className={card}>
            <span className="text-4xl" aria-hidden="true">{cat.icon}</span>
            <span className="font-semibold text-slate-800">{t(cat.name)}</span>
            <span className="text-xs text-slate-400">{t(count(cat.id) === 1 ? '{n} product' : '{n} products', { n: count(cat.id) })}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
