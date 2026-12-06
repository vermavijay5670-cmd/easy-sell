import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { useProducts } from '../context/ProductsContext'
import { useFavourites } from '../context/FavouritesContext'
import { useLang } from '../context/LanguageContext'
import { useSeo } from '../lib/useSeo'
import ProductCard from '../components/ProductCard'

export default function Favourites() {
  const { products } = useProducts()
  const { ids } = useFavourites()
  const { t } = useLang()
  useSeo({ title: 'My Favourites', noindex: true })

  // newest favourite first; products that no longer exist are skipped
  const saved = ids.map(id => products.find(p => p.id === id)).filter(Boolean)

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <h1 className="text-2xl font-bold text-slate-800 mb-5">{t('My Favourites')}</h1>
      {saved.length === 0 ? (
        <div className="text-center py-16">
          <span className="mx-auto w-16 h-16 rounded-full bg-red-50 text-red-400 flex items-center justify-center"><Heart className="w-8 h-8" /></span>
          <p className="text-lg font-semibold text-slate-700 mt-4">{t('No favourites yet')}</p>
          <p className="text-slate-500 text-sm mt-1">{t('Tap the heart on a product to save it here.')}</p>
          <Link to="/products" className="inline-block mt-6 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold px-6 py-3 rounded-xl">{t('Browse Products')}</Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-5">
          {saved.map(p => <ProductCard key={p.id} product={p} />)}
        </div>
      )}
    </div>
  )
}
