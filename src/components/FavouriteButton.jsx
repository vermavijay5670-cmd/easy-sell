import { Heart } from 'lucide-react'
import { useFavourites } from '../context/FavouritesContext'
import { useLang } from '../context/LanguageContext'

// Heart on a product: tap to save it to My Favourites, tap again to remove it.
export default function FavouriteButton({ productId, className = '' }) {
  const { isFavourite, toggle } = useFavourites()
  const { t } = useLang()
  const on = isFavourite(productId)
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? t('Remove from favourites') : t('Add to favourites')}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(productId) }}
      className={`w-9 h-9 rounded-full flex items-center justify-center bg-white/90 hover:bg-white shadow border border-slate-100 transition-transform active:scale-90 ${className}`}
    >
      <Heart className={`w-[18px] h-[18px] transition-colors ${on ? 'fill-red-500 text-red-500' : 'text-slate-400'}`} />
    </button>
  )
}
