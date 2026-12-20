import { useEffect, useState } from 'react'
import { NavLink, Outlet, Link, useLocation, useNavigate } from 'react-router-dom'
import { ChevronLeft, ExternalLink, LogOut } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useSettings } from '../context/SettingsContext'
import { useSeo } from '../lib/useSeo'
import BrandMark from './BrandMark'
import TabBubble from './TabBubble'
import { useTabMotion } from '../lib/useTabMotion'
import { ADMIN_NAV } from '../lib/adminNav'

const COLLAPSE_KEY = 'admin_sidebar_collapsed'

// Sidebar geometry (px). Every section has a fixed row, so the light "pill" and the two dark
// parts around it can be placed by arithmetic and glide with plain CSS transitions.
const HEADER_H = 108          // brand + collapse button
const ROW_H = 56              // one section row (and the pill)
const PITCH = 64              // distance from one row to the next
const LIST_Y = HEADER_H + 6   // top of the first row
const GAP = 6                 // dark parts stay this far from the pill

function useCollapsed() {
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(COLLAPSE_KEY) === '1' } catch { return false }
  })
  useEffect(() => {
    try { localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0') } catch { /* private mode */ }
  }, [collapsed])
  return [collapsed, setCollapsed]
}

export default function AdminLayout() {
  const { admin, adminLogout } = useAuth()
  const { shopName } = useSettings()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [collapsed, setCollapsed] = useCollapsed()
  useSeo({ title: 'Admin', noindex: true })

  const activeIndex = Math.max(0, ADMIN_NAV.findIndex(n => pathname.startsWith(n.to)))
  const ActiveIcon = ADMIN_NAV[activeIndex].icon
  const slot = (activeIndex + 0.5) / ADMIN_NAV.length * 100
  const { dir, dist, from, moved } = useTabMotion(activeIndex)
  const pillTop = LIST_Y + activeIndex * PITCH
  const initial = (admin?.email || 'A')[0].toUpperCase()
  const who = (admin?.email || 'Admin').split('@')[0]

  const logout = async () => {
    await adminLogout()
    navigate('/admin')
  }

  // one sidebar row. The current section's row stays in place (so it can still be tabbed to) but is
  // faded out once the pill has arrived on top of it.
  const renderRow = ({ to, label, icon: Icon }, i) => (
    <li key={to} className="h-14 mb-2">
      <NavLink
        to={to}
        title={collapsed ? label : undefined}
        className={`flex items-center gap-3 h-full rounded-full mx-3 pr-4 text-slate-200 font-medium transition-[opacity,background-color] ${
          i === activeIndex ? 'opacity-0 duration-100 delay-[180ms]' : 'opacity-100 duration-200 delay-100 hover:bg-white/10'
        }`}
      >
        <span className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center"><Icon className="w-5 h-5" /></span>
        {!collapsed && <span className="truncate">{label}</span>}
      </NavLink>
    </li>
  )

  return (
    <div className="min-h-screen bg-slate-50">
      {/* ───────── Desktop: floating sidebar on the left ───────── */}
      <aside
        aria-label="Admin menu"
        className={`hidden lg:block fixed left-3 top-3 bottom-3 z-30 transition-[width] duration-300 ${collapsed ? 'w-[84px]' : 'w-72'} ${moved ? 'nav-anim' : ''}`}
      >
        {/* the two dark parts: one above and one below the current section, following the pill */}
        <div aria-hidden="true" className="sidebar-block-top absolute inset-x-0 top-0 bg-slate-950 rounded-3xl shadow-xl shadow-slate-900/20" style={{ height: pillTop - GAP }} />
        <div aria-hidden="true" className="sidebar-block-bottom absolute inset-x-0 bottom-0 bg-slate-950 rounded-3xl shadow-xl shadow-slate-900/20" style={{ top: pillTop + ROW_H + GAP }} />

        {/* the light pill that marks the current section */}
        <div
          aria-hidden="true"
          className="sidebar-pill absolute z-20 left-0.5 pointer-events-none"
          style={{ top: pillTop, height: ROW_H, right: collapsed ? 2 : 0 }}
        >
          <div
            key={activeIndex}
            className="sidebar-pill-body h-full flex items-center gap-3 pl-1.5 pr-4 rounded-full bg-slate-200 text-amber-600 font-semibold shadow-lg shadow-slate-900/20"
            style={{ '--dir': dir, '--dist': dist }}
          >
            <span className="sidebar-pill-icon w-11 h-11 shrink-0 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center"><ActiveIcon className="w-5 h-5" /></span>
            {!collapsed && <span className="sidebar-pill-label block truncate">{ADMIN_NAV[activeIndex].label}</span>}
          </div>
        </div>

        <div className="relative z-10 h-full flex flex-col">
          <div className="relative px-4 pt-5 shrink-0" style={{ height: HEADER_H }}>
            <div className="flex items-center gap-3">
              <BrandMark size={44} />
              {!collapsed && (
                <div className="min-w-0">
                  <p className="text-white font-bold leading-tight truncate">{shopName}</p>
                  <p className="text-[10px] tracking-[0.2em] text-slate-400 font-semibold">ADMIN PANEL</p>
                </div>
              )}
            </div>
            <button
              onClick={() => setCollapsed(c => !c)}
              aria-label={collapsed ? 'Expand menu' : 'Collapse menu'}
              className="absolute bottom-3 left-4 w-14 h-7 rounded-full bg-lime-300 hover:bg-lime-200 text-slate-900 flex items-center justify-center shadow-[0_0_18px_rgba(190,242,100,0.45)] transition-colors"
            >
              <ChevronLeft className={`w-4 h-4 transition-transform duration-300 ${collapsed ? 'rotate-180' : ''}`} />
            </button>
          </div>

          <ul className="mt-1.5">{ADMIN_NAV.map(renderRow)}</ul>

          <div className="mt-auto space-y-1 mx-3 pb-4">
            <Link to="/" title={collapsed ? 'View website' : undefined} className="flex items-center gap-3 rounded-full pr-4 text-slate-200 hover:bg-white/10 font-medium">
              <span className="w-11 h-11 shrink-0 flex items-center justify-center"><ExternalLink className="w-5 h-5" /></span>
              {!collapsed && <span>View Website</span>}
            </Link>
            <div className="flex items-center gap-3 pr-2 py-1">
              <span className="w-11 h-11 shrink-0 rounded-full bg-white text-slate-900 font-bold flex items-center justify-center">{initial}</span>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{who}</p>
                  <p className="text-[10px] tracking-[0.2em] text-slate-400 font-semibold">ADMIN</p>
                </div>
              )}
            </div>
            <button onClick={logout} title={collapsed ? 'Log out' : undefined} className="w-full flex items-center gap-3 rounded-full pr-4 text-slate-200 hover:bg-white/10 font-medium">
              <span className="w-11 h-11 shrink-0 flex items-center justify-center"><LogOut className="w-5 h-5" /></span>
              {!collapsed && <span>Log out</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* ───────── Phone / tablet: slim top bar ───────── */}
      <header className="lg:hidden sticky top-0 z-30 bg-slate-950 text-white flex items-center gap-3 px-4 py-3">
        <BrandMark size={28} className="!rounded-lg" />
        <span className="font-bold truncate">{shopName}</span>
        <span className="text-[10px] tracking-[0.2em] text-slate-400 font-semibold">ADMIN</span>
        <Link to="/" aria-label="View website" className="ml-auto p-2 rounded-full hover:bg-white/10"><ExternalLink className="w-5 h-5" /></Link>
        <button onClick={logout} aria-label="Log out" className="p-2 -mr-2 rounded-full hover:bg-white/10"><LogOut className="w-5 h-5" /></button>
      </header>

      {/* ───────── Page content ───────── */}
      <div className={`transition-[padding] duration-300 pb-32 lg:pb-6 ${collapsed ? 'lg:pl-[108px]' : 'lg:pl-[312px]'}`}>
        <Outlet />
      </div>

      {/* ───────── Phone / tablet: bottom tab bar with a raised active button ───────── */}
      <nav aria-label="Admin menu" className={`lg:hidden fixed bottom-0 inset-x-0 z-40 pointer-events-none ${moved ? 'nav-anim' : ''}`}>
        <div className="relative pointer-events-auto" style={{ '--notch-x': `${slot}%` }}>
          <div className="tabbar-shape bg-slate-950 rounded-t-[28px] shadow-[0_-10px_30px_rgba(15,23,42,0.25)]" style={{ height: 'calc(68px + env(safe-area-inset-bottom))' }} />
          <div className="absolute inset-x-0 top-0 h-[68px] grid" style={{ gridTemplateColumns: `repeat(${ADMIN_NAV.length}, 1fr)` }}>
            {ADMIN_NAV.map(({ to, short, icon: Icon }, i) => (
              <NavLink key={to} to={to} aria-label={short} className="relative flex flex-col items-center transition-transform duration-150 active:scale-90">
                {i !== activeIndex && <Icon className={`absolute top-[18px] w-6 h-6 text-slate-400 ${i === from ? 'tabbar-icon-drop' : ''}`} />}
                <span className={`absolute bottom-2 text-[10px] font-semibold transition-colors duration-300 ${i === activeIndex ? 'text-amber-400 tabbar-label-active' : 'text-slate-400'}`}>{short}</span>
              </NavLink>
            ))}
          </div>
          <TabBubble slot={slot} motionKey={activeIndex} dir={dir} dist={dist}>
            <span className="tabbar-icon-pop flex"><ActiveIcon className="w-6 h-6" /></span>
          </TabBubble>
        </div>
      </nav>
    </div>
  )
}
