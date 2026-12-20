import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useLang } from '../context/LanguageContext'
import { useCart } from '../context/CartContext'
import SettingsSheet from './SettingsSheet'
import TabBubble from './TabBubble'
import { useTabMotion } from '../lib/useTabMotion'
import { CUSTOMER_TABS, showsTabBar } from '../lib/customerTabs'

// Bottom tab bar of the shop on phones and tablets (computers use the top menu).
// The current tab is a raised round button sitting in a cut-out of the bar.
// Settings is not a page: it opens a popup.

export default function CustomerTabBar() {
  const { pathname } = useLocation()
  const { t } = useLang()
  const { cartCount } = useCart()
  const [sheetOpen, setSheetOpen] = useState(false)

  // close the popup when the page changes (state adjusted while rendering, no effect needed)
  const [seenPath, setSeenPath] = useState(pathname)
  if (seenPath !== pathname) { setSeenPath(pathname); setSheetOpen(false) }

  const settingsIndex = CUSTOMER_TABS.findIndex(tab => tab.key === 'settings')
  const routeActive = CUSTOMER_TABS.findIndex(tab => tab.match(pathname)) // -1 on pages that are not a tab (track, product list filters ...)
  const active = sheetOpen ? settingsIndex : routeActive
  const { dir, dist, from, moved } = useTabMotion(active)

  if (!showsTabBar(pathname)) return null

  const Active = CUSTOMER_TABS[active]?.icon
  const slot = active < 0 ? -60 : (active + 0.5) / CUSTOMER_TABS.length * 100
  const badge = (tab) => (tab.key === 'cart' && cartCount > 0 ? (cartCount > 99 ? '99+' : String(cartCount)) : '')

  return (
    <>
      <SettingsSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
      <nav aria-label={t('Main menu')} className={`lg:hidden fixed bottom-0 inset-x-0 z-40 pointer-events-none ${moved ? 'nav-anim' : ''}`}>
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
                    <span className={`absolute top-[16px] ${i === from ? 'tabbar-icon-drop' : ''}`}>
                      <Icon className="w-6 h-6 text-slate-400" />
                      {count && <span className="absolute -top-1.5 -right-2.5 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">{count}</span>}
                    </span>
                  )}
                  <span className={`absolute bottom-2 text-[10px] font-semibold transition-colors duration-300 ${i === active ? 'text-amber-400 tabbar-label-active' : 'text-slate-400'}`}>{label}</span>
                </>
              )
              const common = { 'aria-label': count ? `${label} (${count})` : label, 'aria-current': i === active && !sheetOpen ? 'page' : undefined, className: 'relative flex flex-col items-center transition-transform duration-150 active:scale-90' }
              return tab.to
                ? <Link key={tab.key} to={tab.to} {...common}>{inner}</Link>
                : <button key={tab.key} type="button" onClick={() => setSheetOpen(o => !o)} aria-haspopup="dialog" aria-expanded={sheetOpen} {...common}>{inner}</button>
            })}
          </div>
          <TabBubble slot={slot} motionKey={active} dir={dir} dist={dist} hidden={active < 0}>
            {Active && <span className="tabbar-icon-pop flex"><Active className="w-6 h-6" /></span>}
            {CUSTOMER_TABS[active] && badge(CUSTOMER_TABS[active]) && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[1.25rem] h-5 px-1 rounded-full bg-red-500 text-white text-[11px] font-bold flex items-center justify-center border-2 border-slate-950">{badge(CUSTOMER_TABS[active])}</span>
            )}
          </TabBubble>
        </div>
      </nav>
    </>
  )
}
