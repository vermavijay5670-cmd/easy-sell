import { Home, LayoutGrid, Heart, ShoppingCart, Settings } from 'lucide-react'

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
