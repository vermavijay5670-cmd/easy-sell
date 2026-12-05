import { useState } from 'react'
import { Play, ExternalLink } from 'lucide-react'
import { parseMedia, photosOf } from '../lib/media'
import { useLang } from '../context/LanguageContext'

const NO_PHOTO = "data:image/svg+xml;utf8," + encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400">
  <rect width="600" height="400" fill="#1e293b"/>
  <pattern id="p" x="0" y="0" width="30" height="30" patternUnits="userSpaceOnUse">
    <circle cx="15" cy="15" r="6" fill="#334155"/>
  </pattern>
  <rect width="600" height="400" fill="url(#p)"/>
  <text x="300" y="210" font-size="28" text-anchor="middle" fill="#f59e0b" font-family="sans-serif" font-weight="bold">PUNCHED PLATE</text>
  <text x="300" y="240" font-size="14" text-anchor="middle" fill="#94a3b8" font-family="sans-serif">No image available</text>
</svg>
`)

// Everything the product page can show: the photos, then the optional video / photo link.
export function galleryItems(product) {
  const items = photosOf(product).map(url => ({ type: 'photo', url }))
  const media = parseMedia(product?.media_url)
  if (!media) return items
  if (media.kind === 'image') {
    if (!items.some(i => i.url === media.url)) items.push({ type: 'photo', url: media.url })
  } else {
    items.push({ type: media.kind, ...media })
  }
  return items
}

function Thumb({ item, index, total, active, onClick, name }) {
  const { t } = useLang()
  const isVideo = item.type !== 'photo'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={isVideo ? t(item.type === 'link' ? 'Show the link' : 'Show the video') : t('Show photo {n} of {total}', { n: index + 1, total })}
      aria-current={active ? 'true' : undefined}
      className={`relative shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 bg-slate-700 flex items-center justify-center transition-colors ${active ? 'border-amber-400' : 'border-transparent hover:border-slate-500'}`}
    >
      {item.type === 'photo' && (
        <img src={item.url} alt="" loading="lazy" className="w-full h-full object-cover" onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = NO_PHOTO }} />
      )}
      {item.type === 'youtube' && <img src={item.thumb} alt="" loading="lazy" className="w-full h-full object-cover opacity-80" />}
      {isVideo && (
        <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white" aria-hidden="true">
          {item.type === 'link' ? <ExternalLink className="w-5 h-5" /> : <Play className="w-6 h-6 fill-white" />}
        </span>
      )}
      <span className="sr-only">{name}</span>
    </button>
  )
}

export default function ProductGallery({ product }) {
  const { t } = useLang()
  const items = galleryItems(product)
  const [index, setIndex] = useState(0)
  const current = items[Math.min(index, items.length - 1)]

  return (
    <div className="md:w-1/2 bg-slate-800 flex flex-col">
      <div className="relative flex-1 min-h-[18rem] md:min-h-[26rem] overflow-hidden bg-slate-800">
        {(!current || current.type === 'photo') && (
          <>
            <img
              src={current?.url || NO_PHOTO}
              alt={product.name}
              className="absolute inset-0 w-full h-full object-cover"
              onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = NO_PHOTO }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/50 via-transparent to-transparent pointer-events-none" />
          </>
        )}
        {(current?.type === 'youtube' || current?.type === 'vimeo') && (
          <iframe
            src={current.embed}
            title={t('{name} video', { name: product.name })}
            loading="lazy"
            allow="accelerometer; clipboard-write; encrypted-media; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 w-full h-full border-0 bg-black"
          />
        )}
        {current?.type === 'video' && (
          <video src={current.url} controls playsInline preload="metadata" className="absolute inset-0 w-full h-full bg-black object-contain" />
        )}
        {current?.type === 'link' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center p-6">
            <ExternalLink className="w-10 h-10 text-amber-400" />
            <a href={current.url} target="_blank" rel="noopener noreferrer"
              className="bg-amber-500 hover:bg-amber-400 text-slate-900 font-bold px-5 py-2.5 rounded-xl">{t('Open video / photo link')}</a>
          </div>
        )}
      </div>
      {items.length > 1 && (
        <div className="flex gap-2 p-3 bg-slate-900 overflow-x-auto" role="group" aria-label={t('Product media')}>
          {items.map((item, i) => (
            <Thumb key={`${item.type}-${i}`} item={item} index={i} total={items.filter(x => x.type === 'photo').length}
              active={i === Math.min(index, items.length - 1)} onClick={() => setIndex(i)} name={product.name} />
          ))}
        </div>
      )}
    </div>
  )
}
