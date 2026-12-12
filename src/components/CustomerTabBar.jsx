import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Home, LayoutGrid, Heart, ShoppingCart, Settings } from 'lucide-react'
import { useLang } from '../context/LanguageContext'
import { useCart } from '../context/CartContext'
import SettingsSheet from './SettingsSheet'

// Bottom tab bar of the shop on phones and tablets (computers use the top menu).
// The current tab is a raised round button sitting in a cut-out of the bar.
// Settings is not a page: it opens a popup.
export const CUSTOMER_TABS = [
  { key: 'home', to: '/products', label: 'Home', icon: Home, match: p => p === '/' || p.startsWith('/products') },
  { key: 'categories', to: '/categories', label: 'Categories', icon: LayoutGrid, match: p => p === '/categories' },
  { key: 'favourites', to: '/favourites', label: 'Favourites', icon: Heart, match: p => p === '/favourites' },
  { key: 'cart', to: '/cart', label: 'Cart', icon: ShoppingCart, match: p => p === '/cart' },
  { key: 'settings', label: 'Settings', icon: Settings, match: p => p === '/account' || p === '/my-orders' },
]

// screens that are a flow of their own: no bar there
const HIDDEN_ON = ['/checkout', '/login', '/reset-password']

export const showsTabBar = (pathname) => !pathname.startsWith('/admin') && !pathname.startsWith('/delivery') && !HIDDEN_ON.includes(pathname)

export default function CustomerTabBar() {
  const { pathname } = useLocation()
  const { t } = useLang()
  const { cartCount } = useCart()
  const [sheetOpen, setSheetOpen] = useState(false)

  useEffect(() => { setSheetOpen(false) }, [pathname])

  if (!showsTabBar(pathname)) return null

  const settingsIndex = CUSTOMER_TABS.findIndex(tab => tab.key === 'settings')
  const routeActive = CUSTOMER_TABS.findIndex(tab => tab.match(pathname)) // -1 on pages that are not a tab (track, product list filters ...)
  const active = sheetOpen ? settingsIndex : routeActive
  const Active = CUSTOMER_TABS[active]?.icon
  const slot = active < 0 ? -60 : (active + 0.5) / CUSTOMER_TABS.length * 100
  const badge = (tab) => (tab.key === 'cart' && cartCount > 0 ? (cartCount > 99 ? '99+' : String(cartCount)) : '')

  return (
    <>
      <SettingsSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
      <nav aria-label={t('Main menu')} className="lg:hidden fixed bottom-0 inset-x-0 z-40 pointer-events-none">
        <div className="relative pointer-events-auto" style={{ '--notch-x': `${slot}%` }}>
          <div className="tabbar-shape bg-slate-950 rounded-t-[28px] shadow-[0_-10px_30px_rgba(15,23,42,0.25)]" style={{ height: 'calc(68px + env(safe-area-inset-bottom))' }} />
          <div className="absolute inset-x-0 top-0 h-[68px] grid" style={{ gridTemplateColumns: `repeat(${CUSTOMER_TABS.length}, 1fr)` }}>
            {CUSTOMER_TABS.map((tab, i) => {
              const Icon = tab.icon
              const label = t(tab.label)
              const count = badge(tab)
              const inner = (
                <>
                  {i !== active && (
                    <span className="absolute top-[16px]">
                      <Icon className="w-6 h-6 text-slate-400" />
                      {count && <span className="absolute -top-1.5 -right-2.5 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">{count}</span>}
                    </span>
                  )}
                  <span className={`absolute bottom-2 text-[10px] font-semibold ${i === active ? 'text-amber-400' : 'text-slate-400'}`}>{label}</span>
                </>
              )
              const common = { 'aria-label': count ? `${label} (${count})` : label, 'aria-current': i === active && !sheetOpen ? 'page' : undefined, className: 'relative flex flex-col items-center' }
              return tab.to
                ? <Link key={tab.key} to={tab.to} {...common}>{inner}</Link>
                : <button key={tab.key} type="button" onClick={() => setSheetOpen(o => !o)} aria-haspopup="dialog" aria-expanded={sheetOpen} {...common}>{inner}</button>
            })}
          </div>
          <div
            aria-hidden="true"
            className={`tabbar-bubble absolute -top-6 w-14 h-14 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/40 transition-opacity ${active < 0 ? 'opacity-0' : ''}`}
            style={{ left: `${slot}%` }}
          >
            {Active && <Active className="w-6 h-6" />}
            {CUSTOMER_TABS[active] && badge(CUSTOMER_TABS[active]) && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[1.25rem] h-5 px-1 rounded-full bg-red-500 text-white text-[11px] font-bold flex items-center justify-center border-2 border-slate-950">{badge(CUSTOMER_TABS[active])}</span>
            )}
          </div>
        </div>
      </nav>
    </>
  )
}
