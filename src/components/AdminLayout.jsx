import { useEffect, useState } from 'react'
import { NavLink, Outlet, Link, useLocation, useNavigate } from 'react-router-dom'
import { LayoutDashboard, ShoppingBag, Package, Settings, ChevronLeft, ExternalLink, LogOut, Cog } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useSettings } from '../context/SettingsContext'
import { useSeo } from '../lib/useSeo'

// Admin screens: floating dark sidebar on desktop, bottom tab bar with a raised round
// button on phones and tablets.
export const ADMIN_NAV = [
  { to: '/admin/dashboard', label: 'Dashboard', short: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/orders', label: 'Manage Orders', short: 'Orders', icon: ShoppingBag },
  { to: '/admin/products', label: 'Manage Products', short: 'Products', icon: Package },
  { to: '/admin/settings', label: 'Shop Settings', short: 'Settings', icon: Settings },
]

const COLLAPSE_KEY = 'admin_sidebar_collapsed'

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
  const initial = (admin?.email || 'A')[0].toUpperCase()
  const who = (admin?.email || 'Admin').split('@')[0]

  const logout = async () => {
    await adminLogout()
    navigate('/admin')
  }

  // one sidebar row; the current section is drawn as the light pill between the two dark parts
  const renderItem = ({ to, label, icon: Icon }, isActive) => (
    <NavLink
      to={to}
      title={collapsed ? label : undefined}
      className={
        isActive
          ? `flex items-center gap-3 rounded-full py-1.5 pl-1.5 pr-4 ml-0.5 bg-slate-200/95 text-amber-600 font-semibold shadow-lg shadow-slate-900/20 ${collapsed ? 'mr-0.5' : 'mr-0'}`
          : 'flex items-center gap-3 rounded-full mx-3 pr-4 py-1.5 text-slate-200 hover:bg-white/10 font-medium transition-colors'
      }
    >
      <span className={`w-11 h-11 shrink-0 rounded-full flex items-center justify-center ${isActive ? 'bg-amber-500 text-slate-950' : ''}`}>
        <Icon className="w-5 h-5" />
      </span>
      {!collapsed && <span className="truncate">{label}</span>}
    </NavLink>
  )

  return (
    <div className="min-h-screen bg-slate-50">
      {/* ───────── Desktop: floating sidebar on the left ───────── */}
      <aside
        aria-label="Admin menu"
        className={`hidden lg:flex fixed left-3 top-3 bottom-3 z-30 flex-col transition-[width] duration-300 ${collapsed ? 'w-[84px]' : 'w-72'}`}
      >
        {/* dark top part: brand + the sections above the current one */}
        <div className="bg-slate-950 rounded-3xl shadow-xl shadow-slate-900/20">
          <div className="relative px-4 pt-5 pb-11">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-slate-100">
                <Cog className="w-6 h-6" />
              </div>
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
          {activeIndex > 0 && (
            <ul className="space-y-1 pb-4">
              {ADMIN_NAV.slice(0, activeIndex).map(item => <li key={item.to}>{renderItem(item, false)}</li>)}
            </ul>
          )}
        </div>

        {/* the current section sits between the two dark parts */}
        <div className="my-1.5 shrink-0">{renderItem(ADMIN_NAV[activeIndex], true)}</div>

        {/* dark bottom part: the sections below + website link, user, log out */}
        <div className="flex-1 flex flex-col bg-slate-950 rounded-3xl py-4 shadow-xl shadow-slate-900/20">
          <ul className="space-y-1">
            {ADMIN_NAV.slice(activeIndex + 1).map(item => <li key={item.to}>{renderItem(item, false)}</li>)}
          </ul>

          <div className="mt-auto space-y-1 mx-3">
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
        <Cog className="w-5 h-5 text-amber-400" />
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
      <nav aria-label="Admin menu" className="lg:hidden fixed bottom-0 inset-x-0 z-40 pointer-events-none">
        <div className="relative pointer-events-auto" style={{ '--notch-x': `${slot}%` }}>
          <div className="admin-tabbar-shape bg-slate-950 rounded-t-[28px] shadow-[0_-10px_30px_rgba(15,23,42,0.25)]" style={{ height: 'calc(68px + env(safe-area-inset-bottom))' }} />
          <div className="absolute inset-x-0 top-0 h-[68px] grid" style={{ gridTemplateColumns: `repeat(${ADMIN_NAV.length}, 1fr)` }}>
            {ADMIN_NAV.map(({ to, short, icon: Icon }, i) => (
              <NavLink key={to} to={to} aria-label={short} className="relative flex flex-col items-center">
                {i !== activeIndex && <Icon className="absolute top-[18px] w-6 h-6 text-slate-400" />}
                <span className={`absolute bottom-2 text-[10px] font-semibold ${i === activeIndex ? 'text-amber-400' : 'text-slate-400'}`}>{short}</span>
              </NavLink>
            ))}
          </div>
          <div
            aria-hidden="true"
            className="admin-tabbar-bubble absolute -top-6 w-14 h-14 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/40"
            style={{ left: `${slot}%` }}
          >
            <ActiveIcon className="w-6 h-6" />
          </div>
        </div>
      </nav>
    </div>
  )
}
