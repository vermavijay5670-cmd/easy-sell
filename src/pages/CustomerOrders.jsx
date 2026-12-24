import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCustomerAuth } from '../context/CustomerAuthContext'
import { useSettings } from '../context/SettingsContext'
import { supabase } from '../lib/supabase'
import toast from 'react-hot-toast'
import { useCart } from '../context/CartContext'
import { canDownloadSlip, downloadOrderSlip } from '../lib/orderSlip'
import { useProducts } from '../context/ProductsContext'
import OrderTimeline from '../components/OrderTimeline'
import { STATUS_INFO } from '../lib/orderStatus'
import { parseLandmark } from '../lib/landmark'
import { Package, LogOut, ShoppingBag, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react'
import { useLang } from '../context/LanguageContext'
import { useSeo } from '../lib/useSeo'
import { hasVariants, findVariant, optionAvailable } from '../lib/variants'
import BrandMark from '../components/BrandMark'

export default function CustomerOrders() {
  const { t, lang } = useLang()
  useSeo({ title: 'My Orders', noindex: true })
  const { customer, signOut, customerLoading } = useCustomerAuth()
  const { shopName, settings } = useSettings()
  const [cancelling, setCancelling] = useState(null)
  const [downloading, setDownloading] = useState(null)
  const { addItems, setIsCartOpen } = useCart()
  const { products } = useProducts()
  const navigate = useNavigate()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState(null)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    if (!customerLoading && !customer) navigate('/login')
  }, [customer, customerLoading, navigate])

  useEffect(() => {
    if (!customer) return
    fetchOrders()
    // live status updates when the shop changes an order
    const channel = supabase
      .channel(`orders-${customer.id}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `user_id=eq.${customer.id}` },
        () => fetchOrders(true))
      .subscribe()
    return () => { supabase.removeChannel(channel) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer])

  const fetchOrders = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*, order_status_history(status, created_at)')
        .eq('user_id', customer.id)
        .order('created_at', { ascending: false })
      if (error) throw error
      setOrders(data || [])
    } catch (err) {
      console.error('Orders fetch error:', err)
      setOrders([])
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const handleCancel = async (order) => {
    if (!window.confirm(t('Cancel this order? This cannot be undone.'))) return
    setCancelling(order.id)
    try {
      const { error } = await supabase.rpc('cancel_my_order', { p_order: order.id })
      if (error) throw error
      toast.success(t('Order cancelled'))
      await fetchOrders(true)
    } catch (err) {
      toast.error(err.message || t('Could not cancel the order'))
    } finally {
      setCancelling(null)
    }
  }

  // put the items of an old order back in the cart at today's prices / stock
  const handleReorder = (order) => {
    const lines = (Array.isArray(order.items) ? order.items : []).map(item => {
      const found = products.find(p => p.id === item.id)
      // a product that now has options needs the same option as before; if it is gone, the line counts as no longer sold
      const variant = found && item.variant_id ? findVariant(found, item.variant_id) : undefined
      const usable = found && (hasVariants(found) ? !!variant : !item.variant_id)
      return { product: usable ? found : undefined, variant, quantity: item.quantity }
    })
    const known = lines.filter(l => l.product)
    const notSold = lines.length - known.length
    if (!known.some(l => optionAvailable(l.product, l.variant) > 0)) { toast.error(t('These items are not available right now')); return }
    const skipped = addItems(known)
    const notes = [...(notSold ? [t('{n} no longer sold', { n: notSold })] : []), ...skipped]
    if (notes.length) toast(t('Added to cart. Not fully available: {list}', { list: notes.join(', ') }), { duration: 6000 })
    else toast.success(t('Items added to your cart'))
    setIsCartOpen(true)
  }

  // PDF slip, available once the shop has confirmed the order
  const handleSlip = async (order) => {
    setDownloading(order.id)
    try {
      await downloadOrderSlip(order, { shopName, address: settings.address, phone: settings.phone, email: settings.email })
    } catch (err) {
      toast.error(err.message || t('Could not create the slip'))
    } finally {
      setDownloading(null)
    }
  }

  const handleLogout = async () => {
    await signOut()
    navigate('/')
  }

  if (customerLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-green-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-gray-500 text-sm">{t('Loading your orders...')}</p>
        </div>
      </div>
    )
  }

  if (!customer) return null

  const displayName = customer.user_metadata?.full_name || customer.email?.split('@')[0] || t('Customer')

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <nav className="bg-white border-b border-gray-200 sticky top-0 z-40 shadow-sm">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 text-green-700 font-bold text-lg">
            <BrandMark size={28} />
            {shopName}
          </Link>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2">
              <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center text-green-700 font-bold text-sm">
                {displayName.charAt(0).toUpperCase()}
              </div>
              <span className="text-sm font-medium text-gray-700">{displayName}</span>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-red-500 transition-colors px-3 py-1.5 rounded-lg hover:bg-red-50"
            >
              <LogOut className="w-4 h-4" />
              {t('Logout')}
            </button>
          </div>
        </div>
      </nav>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        {/* Page Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">{t('My Orders')}</h1>
            <p className="text-sm text-gray-500 mt-0.5">{t(orders.length === 1 ? '{n} order placed' : '{n} orders placed', { n: orders.length })}</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => fetchOrders(true)}
              disabled={refreshing}
              className="flex items-center gap-1.5 text-sm text-green-600 hover:text-green-700 font-medium px-3 py-2 rounded-lg hover:bg-green-50 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              {t('Refresh')}
            </button>
            <Link
              to="/products"
              className="flex items-center gap-1.5 bg-green-600 hover:bg-green-700 text-white text-sm font-medium px-4 py-2 rounded-full transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              {t('Shop More')}
            </Link>
          </div>
        </div>

        {/* Orders List */}
        {orders.length === 0 ? (
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 py-20 text-center">
            <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-700 mb-2">{t('No orders yet')}</h3>
            <p className="text-gray-400 text-sm mb-6">{t('Your order history will appear here')}</p>
            <Link to="/products" className="inline-flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white font-semibold px-6 py-3 rounded-full transition-colors">
              <ShoppingBag className="w-4 h-4" />
              {t('Start Shopping')}
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map(order => {
              const info = STATUS_INFO[order.status] || STATUS_INFO.pending
              const isExpanded = expanded === order.id
              const items = Array.isArray(order.items) ? order.items : []
              const orderDate = new Date(order.created_at).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
              const orderTime = new Date(order.created_at).toLocaleTimeString(lang === 'hi' ? 'hi-IN' : 'en-IN', { hour: '2-digit', minute: '2-digit' })

              return (
                <div key={order.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                  {/* Order Header - always visible */}
                  <div
                    role="button" tabIndex={0} aria-expanded={isExpanded}
                    className="p-5 cursor-pointer hover:bg-gray-50 transition-colors"
                    onClick={() => setExpanded(isExpanded ? null : order.id)}
                    onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); setExpanded(isExpanded ? null : order.id) } }}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="font-mono text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded">
                            #{String(order.id).slice(0, 8).toUpperCase()}
                          </span>
                          <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${info.bg} ${info.color}`}>
                            {info.icon} {t(info.label)}
                          </span>
                        </div>
                        <p className="text-sm text-gray-500">{t('{orderDate} at {orderTime}', { orderDate, orderTime })}</p>
                        <p className="text-xs text-gray-400 mt-0.5">
                          {t(items.length === 1 ? '{n} item · {pay}' : '{n} items · {pay}', { n: items.length, pay: order.payment_method?.toUpperCase() || 'COD' })}
                        </p>
                      </div>
                      <div className="text-right flex flex-col items-end gap-2">
                        <p className="text-lg font-bold text-green-700">₹{Number(order.total).toFixed(2)}</p>
                        {isExpanded
                          ? <ChevronUp className="w-4 h-4 text-gray-400" />
                          : <ChevronDown className="w-4 h-4 text-gray-400" />
                        }
                      </div>
                    </div>
                  </div>

                  {/* Expanded Details */}
                  {isExpanded && (
                    <div className="border-t border-gray-100 bg-gray-50">
                      {/* Status Tracker */}
                      <div className="px-5 py-4 border-b border-gray-100 bg-white">
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">{t('Order Status')}</p>
                        <OrderTimeline
                          status={order.status}
                          history={(order.order_status_history || []).map(h => ({ status: h.status, at: h.created_at }))
                            .sort((a, b) => new Date(a.at) - new Date(b.at))}
                        />
                      </div>

                      <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-5">
                        {/* Items */}
                        <div>
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">{t('Items Ordered')}</p>
                          <div className="space-y-2">
                            {items.map((item, i) => (
                              <div key={i} className="flex items-center gap-3">
                                <img src={item.image} alt={item.name} className="w-10 h-10 rounded-lg object-cover" onError={e => { e.target.style.display='none' }} />
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium text-gray-800 line-clamp-1">{item.name}{item.variant ? ` · ${item.variant}` : ''}</p>
                                  <p className="text-xs text-gray-400">{item.unit} × {item.quantity}</p>
                                </div>
                                <span className="text-sm font-semibold text-gray-700">₹{(item.price * item.quantity).toFixed(2)}</span>
                              </div>
                            ))}
                          </div>
                          <div className="mt-3 pt-3 border-t border-gray-200 flex justify-between text-sm font-bold text-gray-800">
                            <span>{t('Total')}</span>
                            <span className="text-green-700">₹{Number(order.total).toFixed(2)}</span>
                          </div>
                        </div>

                        {/* Delivery Info */}
                        <div>
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">{t('Delivery Details')}</p>
                          <div className="space-y-2 text-sm text-gray-700">
                            <div className="flex gap-2">
                              <span className="text-gray-400">📍</span>
                              <div>
                                <p>{order.address}</p>
                                <p>{order.city} - {order.pincode}</p>
                                {order.landmark && (() => {
                                  const lm = parseLandmark(order.landmark)
                                  return (lm.text || lm.pin) ? <p className="text-xs text-gray-400">{lm.text ? t('Near: {landmark}', { landmark: lm.text }) : ''}{lm.pin ? `${lm.text ? ' · ' : ''}📍 ${t('Map pin saved')}` : ''}</p> : null
                                })()}
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <span className="text-gray-400">📞</span>
                              <p>{order.phone}</p>
                            </div>
                            {order.notes && (
                              <div className="flex gap-2">
                                <span className="text-gray-400">📝</span>
                                <p className="text-gray-500 italic">{order.notes}</p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="px-5 pb-4 flex flex-wrap items-center gap-2">
                        {canDownloadSlip(order) && (
                          <button onClick={() => handleSlip(order)} disabled={downloading === order.id}
                            className="text-sm font-medium text-white bg-green-600 hover:bg-green-700 disabled:opacity-60 px-4 py-2 rounded-xl transition-colors">
                            {downloading === order.id ? t('Preparing...') : t('⬇ Download Slip')}
                          </button>
                        )}
                        <button onClick={() => handleReorder(order)}
                          className="text-sm font-medium text-green-700 border border-green-200 hover:bg-green-50 px-4 py-2 rounded-xl transition-colors">
                          {t('🔁 Order Again')}
                        </button>
                        {order.status === 'pending' && (
                          <span className="text-xs text-gray-400">{t('Your slip can be downloaded once the shop confirms the order.')}</span>
                        )}
                      </div>
                      {order.status === 'pending' && (
                        <div className="px-5 pb-5 flex flex-wrap items-center gap-3">
                          <button
                            onClick={() => handleCancel(order)}
                            disabled={cancelling === order.id}
                            className="text-sm font-medium text-red-600 border border-red-200 hover:bg-red-50 disabled:opacity-50 px-4 py-2 rounded-xl transition-colors"
                          >
                            {cancelling === order.id ? t('Cancelling...') : t('Cancel Order')}
                          </button>
                          <span className="text-xs text-gray-400">{t('You can cancel until the shop confirms your order.')}</span>
                        </div>
                      )}
                      {order.status !== 'pending' && order.status !== 'cancelled' && order.status !== 'delivered' && settings.phone && (
                        <p className="px-5 pb-5 text-xs text-gray-500">
                          {t('Need to change this order? Call')} <a href={`tel:${settings.phone.replace(/[^\d+]/g, '')}`} className="text-green-700 font-medium hover:underline">{settings.phone}</a>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
