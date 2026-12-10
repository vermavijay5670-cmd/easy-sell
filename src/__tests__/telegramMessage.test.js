import { describe, it, expect } from 'vitest'
import { esc, formatItems, buildMessage } from '../../supabase/functions/notify-order/index.ts'

const order = {
  id: 'abcdef12-3456-7890-abcd-ef1234567890', customer_name: 'Ramesh <b>', phone: '9876543210',
  address: '12 MG Road', city: 'Patna', pincode: '800001', landmark: '', notes: '', total: 9120,
  created_at: '2026-12-05T10:00:00Z',
  items: [
    { id: 1, name: 'SS Round Plate', quantity: 2, price: 4500, variant: 'Bundle of 50', bundle: 50 },
    { id: 2, name: 'Paper Cup <3', quantity: 1, price: 120 },
    { id: 3, name: 'Wooden Spoon', quantity: 3, price: 40, variant: 'Single piece', bundle: 1 },
  ],
}

describe('Telegram order message', () => {
  it('shows the chosen option and how many single pieces to pack for bundles', () => {
    const lines = formatItems(order.items).split('\n')
    expect(lines[0]).toBe('  • SS Round Plate [Bundle of 50] x2 (100 pcs) = ₹9000.00')
    expect(lines[1]).toBe('  • Paper Cup &lt;3 x1 = ₹120.00')               // no option: as before
    expect(lines[2]).toBe('  • Wooden Spoon [Single piece] x3 = ₹120.00')  // option of one piece: no pieces note
  })

  it('escapes text typed by customers', () => {
    expect(esc('<b>&')).toBe('&lt;b&gt;&amp;')
    expect(buildMessage(order, false)).toContain('Ramesh &lt;b&gt;')
  })

  it('has the same parts for a new order and a cancelled one', () => {
    const fresh = buildMessage(order, false)
    expect(fresh).toContain('New Order #ABCDEF12')
    expect(fresh).toContain('[Bundle of 50] x2 (100 pcs)')
    expect(fresh).toContain('Cash on Delivery')
    const cancelled = buildMessage(order, true)
    expect(cancelled).toContain('Order Cancelled by Customer #ABCDEF12')
    expect(cancelled).toContain('[Bundle of 50] x2 (100 pcs)')
    expect(cancelled).toContain('Do not dispatch')
  })

  it('copes with an order without items', () => {
    expect(formatItems(undefined)).toBe('')
    expect(buildMessage({ ...order, items: null }, true)).toContain('Items')
  })
})
