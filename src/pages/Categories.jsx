import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Package } from 'lucide-react'
import { useSettings } from '../context/SettingsContext'
import { useProducts } from '../context/ProductsContext'
import { useLang } from '../context/LanguageContext'
import { useSeo } from '../lib/useSeo'
import ProductCard from '../components/ProductCard'

// Categories on the left, the products of the chosen category on the right.
export default function Categories() {
  const [params, setParams] = useSearchParams()
  const { categories } = useSettings()
  const { products } = useProducts()
  const { t } = useLang()
  // this screen shows the same products as the product list, so only that list is offered to search engines
  useSeo({ title: 'Categories', noindex: true })

  const list = [{ id: 'all', name: 'All Products', icon: '🗂️' }, ...categories.filter(c => c.id !== 'all')]
  const selected = list.find(c => c.id === params.get('category')) || list[0]
  const items = selected.id === 'all' ? products : products.filter(p => p.category === selected.id)
  const activeRef = useRef(null)
  useEffect(() => { activeRef.current?.scrollIntoView?.({ block: 'nearest' }) }, [selected.id])
  const choose = (id) => setParams(id === 'all' ? {} : { category: id }, { replace: true })

  return (
    <div className="max-w-7xl mx-auto px-2 sm:px-4 py-4 flex gap-2 sm:gap-4 items-start">
      <h1 className="sr-only">{t('Shop by category')}</h1>

      <nav aria-label={t('Categories')} className="w-[5.5rem] sm:w-36 md:w-48 shrink-0 sticky top-[4.75rem] max-h-[calc(100dvh-10rem)] overflow-y-auto rounded-2xl bg-slate-100 py-1.5 [scrollbar-width:thin]">
        {list.map(cat => {
          const on = cat.id === selected.id
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => choose(cat.id)}
              ref={on ? activeRef : undefined}
              aria-current={on ? 'true' : undefined}
              className={`relative w-full flex flex-col md:flex-row items-center md:gap-3 gap-1 px-1.5 md:px-3 py-3 text-center md:text-left transition-colors ${on ? 'bg-white text-amber-700 font-semibold' : 'text-slate-600 hover:bg-slate-200/70'}`}
            >
              {on && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-amber-500" aria-hidden="true" />}
              <span className="text-2xl md:text-xl shrink-0" aria-hidden="true">{cat.icon}</span>
              <span className="text-[11px] sm:text-xs md:text-sm leading-tight break-words min-w-0">{t(cat.name)}</span>
            </button>
          )
        })}
      </nav>

      <section className="flex-1 min-w-0" aria-live="polite">
        <div className="flex items-baseline justify-between gap-2 mb-3 px-1">
          <h2 className="font-bold text-slate-800 truncate">{t(selected.name)}</h2>
          <span className="text-xs text-slate-400 shrink-0">{t(items.length === 1 ? '{n} product found' : '{n} products found', { n: items.length })}</span>
        </div>
        {items.length === 0 ? (
          <div className="text-center py-14">
            <Package className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-slate-500 mt-3">{t('No products in this category yet')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-4">
            {items.map(p => <ProductCard key={p.id} product={p} />)}
          </div>
        )}
      </section>
    </div>
  )
}
