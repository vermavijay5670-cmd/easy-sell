import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { CartProvider } from './context/CartContext'
import { LanguageProvider } from './context/LanguageContext'
import { FavouritesProvider } from './context/FavouritesContext'
import { AuthProvider, useAuth } from './context/AuthContext'
import { SettingsProvider } from './context/SettingsContext'
import { ProductsProvider } from './context/ProductsContext'
import { CustomerAuthProvider } from './context/CustomerAuthContext'
import { DeliveryAuthProvider } from './context/DeliveryAuthContext'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import CartSidebar from './components/CartSidebar'
import InstallPrompt from './components/InstallPrompt'
import CustomerTabBar from './components/CustomerTabBar'
import { showsTabBar } from './lib/customerTabs'
import AdminLayout from './components/AdminLayout'
import OfflineBanner from './components/OfflineBanner'
import Home from './pages/Home'
import Products from './pages/Products'
import ProductDetail from './pages/ProductDetail'
import Cart from './pages/Cart'
import Checkout from './pages/Checkout'
import OrderConfirmation from './pages/OrderConfirmation'
import CustomerLogin from './pages/CustomerLogin'
import CustomerOrders from './pages/CustomerOrders'
import TrackOrder from './pages/TrackOrder'
import ResetPassword from './pages/ResetPassword'
import NotFound from './pages/NotFound'
import Terms from './pages/Terms'
const Categories = lazy(() => import('./pages/Categories'))
const Favourites = lazy(() => import('./pages/Favourites'))
const Account = lazy(() => import('./pages/Account'))
const AdminLogin = lazy(() => import('./pages/Admin/AdminLogin'))
const AdminDashboard = lazy(() => import('./pages/Admin/AdminDashboard'))
const AdminProducts = lazy(() => import('./pages/Admin/AdminProducts'))
const AdminSettings = lazy(() => import('./pages/Admin/AdminSettings'))
const AdminOrders = lazy(() => import('./pages/Admin/AdminOrders'))
const AdminDelivery = lazy(() => import('./pages/Admin/AdminDelivery'))
const DeliveryLogin = lazy(() => import('./pages/Delivery/DeliveryLogin'))
const DeliveryHome = lazy(() => import('./pages/Delivery/DeliveryHome'))
import { useState, useEffect, lazy, Suspense } from 'react'

function ProtectedRoute({ children }) {
  const { admin, loading } = useAuth()
  if (loading) return <div className="flex items-center justify-center min-h-screen text-gray-400">Loading...</div>
  return admin ? children : <Navigate to="/admin" replace />
}

// True when the shop was opened from the home-screen icon (the installed app) instead of a browser tab
const isInstalledApp = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true)

function AppLayout() {
  const location = useLocation()
  const isAdmin = location.pathname.startsWith('/admin')
  const isStandalone = isAdmin || location.pathname.startsWith('/delivery') || ['/login', '/my-orders', '/reset-password'].includes(location.pathname)
  const [globalSearch, setGlobalSearch] = useState('')
  const tabBar = showsTabBar(location.pathname)

  // start each page at the top when navigating
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])

  return (
    <>
      <OfflineBanner />
      {!isStandalone && <Navbar onSearch={setGlobalSearch} />}
      <CartSidebar />
      <main className="min-h-screen bg-slate-50">
        <Suspense fallback={<div className="flex items-center justify-center min-h-[50vh] text-gray-400">Loading...</div>}>
        <Routes>
          {/* the installed app opens straight on the products; the website keeps its landing page */}
          <Route path="/" element={isInstalledApp() ? <Navigate to="/products" replace /> : <Home />} />
          <Route path="/products" element={<Products globalSearch={globalSearch} />} />
          <Route path="/products/:id" element={<ProductDetail />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/favourites" element={<Favourites />} />
          <Route path="/account" element={<Account />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/order-confirmation" element={<OrderConfirmation />} />
          <Route path="/login" element={<CustomerLogin />} />
          <Route path="/my-orders" element={<CustomerOrders />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/track" element={<TrackOrder />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/delivery" element={<DeliveryLogin />} />
          <Route path="/delivery/home" element={<DeliveryHome />} />
          <Route path="/admin" element={<AdminLogin />} />
          <Route element={<ProtectedRoute><AdminLayout /></ProtectedRoute>}>
            <Route path="/admin/dashboard" element={<AdminDashboard />} />
            <Route path="/admin/products" element={<AdminProducts />} />
            <Route path="/admin/settings" element={<AdminSettings />} />
            <Route path="/admin/orders" element={<AdminOrders />} />
            <Route path="/admin/delivery" element={<AdminDelivery />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </main>
      {!isStandalone && <Footer />}
      {tabBar && <div className="h-24 lg:hidden bg-slate-50" aria-hidden="true" />}
      <CustomerTabBar />
      <InstallPrompt />
    </>
  )
}

export default function App() {
  return (
    <LanguageProvider>
    <FavouritesProvider>
    <AuthProvider>
      <DeliveryAuthProvider>
      <CustomerAuthProvider>
      <SettingsProvider>
      <ProductsProvider>
      <CartProvider>
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3000,
            style: { borderRadius: '10px', fontSize: '14px', background: '#0c2d14', color: '#fff' },
          }}
        />
        <AppLayout />
      </CartProvider>
      </ProductsProvider>
      </SettingsProvider>
      </CustomerAuthProvider>
      </DeliveryAuthProvider>
    </AuthProvider>
    </FavouritesProvider>
    </LanguageProvider>
  )
}
