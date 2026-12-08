import { useLocation, Link, Navigate } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { useLang } from '../context/LanguageContext'
import { useSeo } from '../lib/useSeo'

export default function OrderConfirmation() {
  const { t } = useLang()
  useSeo({ title: 'Order Placed Successfully!', noindex: true })
  const { state } = useLocation()

  // refreshed or opened directly: the order itself is safe, just send them to their orders
  if (!state) return <Navigate to="/my-orders" replace />

  const { orderId, customerName, phone, total, items } = state
  const shortId = String(orderId).slice(0, 8).toUpperCase()

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center">
        <CheckCircle2 className="w-20 h-20 text-amber-500 mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-gray-800 mb-2">{t('Order Placed Successfully!')}</h1>
        <p className="text-gray-500 text-sm mb-6">
          {t('Thank you,')} <span className="font-semibold text-gray-700">{customerName}</span>{t('! Your order has been received and will be delivered soon.')}
        </p>

        <div className="bg-amber-50 rounded-xl p-4 mb-6 text-left space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">{t('Order ID')}</span>
            <span className="font-mono font-semibold text-gray-700 text-xs break-all">#{shortId}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">{t('Phone')}</span>
            <span className="font-semibold text-gray-700">{phone}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">{t('Payment')}</span>
            <span className="font-semibold text-gray-700">{t('Cash on Delivery')}</span>
          </div>
          <div className="flex justify-between text-sm font-bold">
            <span className="text-gray-700">{t('Total')}</span>
            <span className="text-amber-700">₹{Number(total).toFixed(2)}</span>
          </div>
        </div>

        {/* Items */}
        <div className="text-left mb-6">
          <h3 className="text-sm font-semibold text-gray-700 mb-3">{t('Items Ordered')}</h3>
          <div className="space-y-2">
            {items?.map((item, i) => (
              <div key={`${item.id}-${item.variant_id ?? item.variantId ?? i}`} className="flex justify-between text-sm text-gray-600">
                <span>{item.name}{item.variant ? ` · ${item.variant}` : ''} <span className="text-gray-400">{t('x{quantity}', { quantity: item.quantity })}</span></span>
                <span>₹{(item.price * item.quantity).toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>

        <Link
          to="/my-orders"
          className="w-full inline-block border-2 border-amber-600 text-amber-700 hover:bg-amber-50 font-semibold py-3 rounded-xl transition-colors mb-3"
        >
          {t('Track This Order 🚚')}
        </Link>
        <Link
          to="/products"
          className="w-full inline-block bg-amber-600 hover:bg-amber-700 text-white font-semibold py-3 rounded-xl transition-colors"
        >
          {t('Continue Shopping 🛒')}
        </Link>
      </div>
    </div>
  )
}
