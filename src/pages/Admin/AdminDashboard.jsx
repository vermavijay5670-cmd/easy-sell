import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { ShoppingBag, Package, DollarSign, Archive } from 'lucide-react'

export default function AdminDashboard() {
  const [stats, setStats] = useState({ total: 0, pending: 0, revenue: 0, products: 0 })

  const fetchStats = async () => {
    try {
      // preferred: computed in the database (needs supabase-migration-admin-orders.sql)
      const { data: s, error: rpcError } = await supabase.rpc('admin_stats')
      if (!rpcError && Array.isArray(s) && s[0]) {
        setStats({
          total: Number(s[0].total_orders),
          pending: Number(s[0].pending_orders),
          revenue: Number(s[0].revenue),
          products: Number(s[0].product_count),
        })
        return
      }

      // fallback (limited to the first 1000 orders)
      const { data: orders } = await supabase.from('orders').select('total, status')
      const { count: productCount } = await supabase.from('products').select('*', { count: 'exact', head: true })

      if (orders) {
        setStats({
          total: orders.length,
          pending: orders.filter(o => o.status === 'pending').length,
          revenue: orders.filter(o => o.status !== 'cancelled').reduce((sum, o) => sum + Number(o.total), 0),
          products: productCount || 0,
        })
      }
    } catch (err) {
      console.error('Stats error:', err)
    }
  }

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- loads the numbers from the server
    fetchStats()
  }, [])

  const statCards = [
    { label: 'Total Orders', value: stats.total, icon: <ShoppingBag className="w-6 h-6" />, color: 'text-blue-600 bg-blue-50' },
    { label: 'Pending Orders', value: stats.pending, icon: <Package className="w-6 h-6" />, color: 'text-orange-600 bg-orange-50' },
    { label: 'Revenue (excl. cancelled)', value: `₹${stats.revenue.toFixed(2)}`, icon: <DollarSign className="w-6 h-6" />, color: 'text-green-600 bg-green-50' },
    { label: 'Products', value: stats.products, icon: <Archive className="w-6 h-6" />, color: 'text-purple-600 bg-purple-50' },
  ]

  return (
    <div>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-2xl font-bold text-gray-800 mb-6">Dashboard</h1>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {statCards.map((card, i) => (
            <div key={i} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
              <div className={`inline-flex items-center justify-center w-10 h-10 rounded-xl mb-3 ${card.color}`}>
                {card.icon}
              </div>
              <p className="text-sm text-gray-500">{card.label}</p>
              <p className="text-xl font-bold text-gray-800 mt-0.5">{card.value}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
