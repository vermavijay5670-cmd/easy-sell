import { useLang } from '../context/LanguageContext'
import { validMrp, discountPercent } from '../lib/discount'

// ₹1,994  ~~₹4,999~~  60% off
// The crossed-out original price and the green "% off" only appear when an original price above the selling
// price is set. `prefix` is for text like "From". size "detail" is the big version for the product page.
export default function PriceTag({ price, mrp, prefix = null, size = 'card' }) {
  const { t } = useLang()
  const original = validMrp(price, mrp)
  const off = original ? discountPercent(price, original) : 0
  const big = size === 'detail'
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      {prefix && <span className="text-xs font-medium text-slate-400">{prefix}</span>}
      <span className={`${big ? 'text-3xl' : 'text-base'} font-bold text-amber-600`}>₹{Number(price).toLocaleString()}</span>
      {original && off > 0 && (
        <>
          <span className={`${big ? 'text-lg' : 'text-xs'} text-slate-400 line-through`}>
            <span className="sr-only">{t('Original price')} </span>₹{original.toLocaleString()}
          </span>
          <span className={`${big ? 'text-base' : 'text-xs'} font-semibold text-green-600`}>{t('{n}% off', { n: off })}</span>
        </>
      )}
    </span>
  )
}
