import { useCallback, useEffect, useRef, useState } from 'react'

// Opening animation: the animated logo (public/logo-intro.svg) plays full screen on a white background
// while the shop loads behind it, then fades away. It shows once per browser session (so the installed
// app plays it on every launch, but moving between pages does not).
// Tap anywhere, press Escape or use "Skip" to close it early.

const SEEN_KEY = 'easy-sell-intro-seen'
export const INTRO_MS = 3700    // the logo animation takes about 3.4 s; this starts when the picture has loaded
export const REDUCED_MS = 1200  // people who asked their phone for less motion get the finished logo, briefly
export const FADE_MS = 400
const GIVE_UP_MS = 8000         // never trap anyone behind it, whatever happens to the picture

const alreadySeen = () => {
  try { return sessionStorage.getItem(SEEN_KEY) === '1' } catch { return false }
}
const markSeen = () => {
  try { sessionStorage.setItem(SEEN_KEY, '1') } catch { /* private mode: it just plays again next time */ }
}
const wantsLessMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function IntroSplash() {
  const [phase, setPhase] = useState(() => (alreadySeen() ? 'done' : 'show')) // show -> out (fading) -> done
  const timer = useRef(null)

  const finish = useCallback(() => {
    markSeen()
    setPhase(p => (p === 'show' ? 'out' : p))
  }, [])

  // while it is on screen: Escape closes it, the page behind does not scroll, and a safety timer closes it regardless
  useEffect(() => {
    if (phase !== 'show') return
    const onKey = (e) => { if (e.key === 'Escape') finish() }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const giveUp = setTimeout(finish, GIVE_UP_MS)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
      clearTimeout(giveUp)
    }
  }, [phase, finish])

  useEffect(() => {
    if (phase !== 'out') return
    const t = setTimeout(() => setPhase('done'), FADE_MS)
    return () => clearTimeout(t)
  }, [phase])

  useEffect(() => () => clearTimeout(timer.current), [])

  if (phase === 'done') return null

  return (
    <div
      role="dialog" aria-modal="true" aria-label="Easy-Sell"
      onClick={finish}
      className={`fixed inset-0 z-[9999] flex items-center justify-center bg-white transition-opacity ${phase === 'out' ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
      style={{ transitionDuration: `${FADE_MS}ms` }}
    >
      {/* the animation starts when the picture appears, so the timer starts then too */}
      <img
        src="/logo-intro.svg" alt="" draggable="false"
        width="480" height="480"
        onLoad={() => { clearTimeout(timer.current); timer.current = setTimeout(finish, wantsLessMotion() ? REDUCED_MS : INTRO_MS) }}
        onError={finish}
        className="select-none"
        style={{ width: 'min(80vw, 80vh, 480px)', height: 'auto' }}
      />
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); finish() }}
        className="absolute right-4 rounded-full px-3 py-2 text-sm font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
      >
        Skip · छोड़ें
      </button>
    </div>
  )
}
