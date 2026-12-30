import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLang } from '../context/LanguageContext'

// A row of items that scrolls sideways: swipe on a phone, round arrow buttons on a computer.
// The arrows appear only on the side where there is more to see.
export default function ScrollRow({ children, className = '' }) {
  const { t } = useLang()
  const box = useRef(null)
  const [edges, setEdges] = useState({ left: false, right: false })

  const measure = useCallback(() => {
    const el = box.current
    if (!el) return
    const left = el.scrollLeft > 4
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
    setEdges(prev => (prev.left === left && prev.right === right ? prev : { left, right }))
  }, [])

  useEffect(() => {
    const el = box.current
    // oxlint-disable-next-line react/set-state-in-effect -- measures the row on the screen once it is drawn
    measure()
    el.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    const watcher = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null
    watcher?.observe(el)
    return () => { el.removeEventListener('scroll', measure); window.removeEventListener('resize', measure); watcher?.disconnect() }
  }, [measure])

  // the items arrive after the shop has loaded, so look again after every change
  useEffect(() => { measure() })

  const go = (direction) => {
    const el = box.current
    el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: 'smooth' })
  }
  const arrow = 'hidden sm:flex absolute top-1/2 -translate-y-1/2 z-10 w-10 h-10 items-center justify-center rounded-full bg-white shadow-lg border border-slate-100 text-slate-700 hover:bg-slate-50'

  return (
    <div className="relative">
      <div ref={box} className={`flex gap-3 overflow-x-auto scrollbar-hide snap-x snap-proximity scroll-px-4 sm:scroll-px-6 lg:scroll-px-8 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 pb-2 ${className}`}>
        {children}
      </div>
      {edges.left && <button type="button" onClick={() => go(-1)} aria-label={t('Scroll left')} className={`${arrow} left-1`}><ChevronLeft className="w-5 h-5" /></button>}
      {edges.right && <button type="button" onClick={() => go(1)} aria-label={t('Scroll right')} className={`${arrow} right-1`}><ChevronRight className="w-5 h-5" /></button>}
    </div>
  )
}
