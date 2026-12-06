import { Link, useLocation } from 'react-router-dom'
import { Home, LayoutGrid, Search, User } from 'lucide-react'
import { useLang } from '../context/LanguageContext'

// Bottom tab bar of the shop on phones and tablets (the top menu is used on computers).
// The current tab is a raised round button sitting in a cut-out of the bar.
export const CUSTOMER_TABS = [
  { to: '/products', label: 'Home', icon: Home, match: p => p === '/' || p.startsWith('/products') },
  { to: '/categories', label: 'Categories', icon: LayoutGrid, match: p => p === '/categories' },
  { to: '/search', label: 'Search', icon: Search, match: p => p === '/search' },
  { to: '/account', label: 'Account', icon: User, match: p => p === '/account' || p === '/my-orders' },
]

// screens that are a flow of their own: no bar there
const HIDDEN_ON = ['/checkout', '/login', '/reset-password']

export const showsTabBar = (pathname) => !pathname.startsWith('/admin') && !HIDDEN_ON.includes(pathname)

export default function CustomerTabBar() {
  const { pathname } = useLocation()
  const { t } = useLang()
  if (!showsTabBar(pathname)) return null

  const active = CUSTOMER_TABS.findIndex(tab => tab.match(pathname)) // -1 on pages that are not a tab (cart, track ...)
  const Active = CUSTOMER_TABS[active]?.icon
  const slot = active < 0 ? -60 : (active + 0.5) / CUSTOMER_TABS.length * 100

  return (
    <nav aria-label={t('Main menu')} className="lg:hidden fixed bottom-0 inset-x-0 z-30 pointer-events-none">
      <div className="relative pointer-events-auto" style={{ '--notch-x': `${slot}%` }}>
        <div className="tabbar-shape bg-slate-950 rounded-t-[28px] shadow-[0_-10px_30px_rgba(15,23,42,0.25)]" style={{ height: 'calc(68px + env(safe-area-inset-bottom))' }} />
        <div className="absolute inset-x-0 top-0 h-[68px] grid" style={{ gridTemplateColumns: `repeat(${CUSTOMER_TABS.length}, 1fr)` }}>
          {CUSTOMER_TABS.map(({ to, label, icon: Icon }, i) => (
            <Link key={to} to={to} aria-label={t(label)} aria-current={i === active ? 'page' : undefined} className="relative flex flex-col items-center">
              {i !== active && <Icon className="absolute top-[18px] w-6 h-6 text-slate-400" />}
              <span className={`absolute bottom-2 text-[10px] font-semibold ${i === active ? 'text-amber-400' : 'text-slate-400'}`}>{t(label)}</span>
            </Link>
          ))}
        </div>
        <div
          aria-hidden="true"
          className={`tabbar-bubble absolute -top-6 w-14 h-14 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/40 transition-opacity ${active < 0 ? 'opacity-0' : ''}`}
          style={{ left: `${slot}%` }}
        >
          {Active && <Active className="w-6 h-6" />}
        </div>
      </div>
    </nav>
  )
}
