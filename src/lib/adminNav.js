import { LayoutDashboard, ShoppingBag, Package, Truck, Settings } from 'lucide-react'

// Admin screens: floating dark sidebar on desktop, bottom tab bar with a raised round
// button on phones and tablets.
export const ADMIN_NAV = [
  { to: '/admin/dashboard', label: 'Dashboard', short: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/orders', label: 'Manage Orders', short: 'Orders', icon: ShoppingBag },
  { to: '/admin/products', label: 'Manage Products', short: 'Products', icon: Package },
  { to: '/admin/delivery', label: 'Delivery Agents', short: 'Delivery', icon: Truck },
  { to: '/admin/settings', label: 'Shop Settings', short: 'Settings', icon: Settings },
]
