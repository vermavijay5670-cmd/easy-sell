export const STATUS_STEPS = ['pending', 'confirmed', 'dispatched', 'delivered']

export const STATUS_INFO = {
  pending:    { label: 'Order Placed',     icon: '📋', color: 'text-yellow-600', bg: 'bg-yellow-50 border-yellow-200' },
  confirmed:  { label: 'Confirmed',        icon: '✅', color: 'text-blue-600',   bg: 'bg-blue-50 border-blue-200' },
  dispatched: { label: 'Out for Delivery', icon: '🚚', color: 'text-purple-600', bg: 'bg-purple-50 border-purple-200' },
  delivered:  { label: 'Delivered',        icon: '🎉', color: 'text-green-600',  bg: 'bg-green-50 border-green-200' },
  cancelled:  { label: 'Cancelled',        icon: '❌', color: 'text-red-600',    bg: 'bg-red-50 border-red-200' },
}
