// Supabase Edge Function: sends a Telegram message for every new order.
// Called by the database trigger in supabase-migration-telegram.sql.
// The bot token lives only here (as a secret), never in the website code.
//
// Secrets to set (Edge Functions -> Secrets):
//   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, WEBHOOK_SECRET

export const esc = (v: unknown) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// One line per ordered product. If the customer chose an option (for example "Bundle of 50"), it is shown in
// brackets, and for bundles the number of single pieces to pack is shown too.
export const formatItems = (items: unknown): string =>
  (Array.isArray(items) ? items : [])
    .map((i: any) => {
      const bundle = Number(i.bundle) > 1 ? Number(i.bundle) : 1
      const option = i.variant ? ` [${esc(i.variant)}]` : ''
      const pieces = bundle > 1 ? ` (${Number(i.quantity) * bundle} pcs)` : ''
      return `  • ${esc(i.name)}${option} x${esc(i.quantity)}${pieces} = ₹${(Number(i.price) * Number(i.quantity)).toFixed(2)}`
    })
    .join('\n')

export const buildMessage = (order: Record<string, any>, cancelled: boolean): string => {
  const items = formatItems(order.items)
  return cancelled
    ? `❌ <b>Order Cancelled by Customer #${esc(String(order.id).slice(0, 8).toUpperCase())}</b>\n\n` +
      `👤 <b>Customer:</b> ${esc(order.customer_name)}\n` +
      `📞 <b>Phone:</b> ${esc(order.phone)}\n\n` +
      `🧾 <b>Items:</b>\n${items}\n\n` +
      `💰 <b>Total: ₹${Number(order.total).toFixed(2)}</b>\n` +
      `ℹ️ Do not dispatch this order.`
    :
    `🛒 <b>New Order #${esc(String(order.id).slice(0, 8).toUpperCase())}</b>\n\n` +
    `👤 <b>Customer:</b> ${esc(order.customer_name)}\n` +
    `📞 <b>Phone:</b> ${esc(order.phone)}\n` +
    `📍 <b>Address:</b> ${esc(order.address)}, ${esc(order.city)} - ${esc(order.pincode)}` +
    (order.landmark ? ` (Near ${esc(order.landmark)})` : '') + `\n\n` +
    `🧾 <b>Items:</b>\n${items}\n\n` +
    `💰 <b>Total: ₹${Number(order.total).toFixed(2)}</b> (Cash on Delivery)\n` +
    `🕐 <b>Time:</b> ${new Date(order.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}\n` +
    `📝 <b>Notes:</b> ${esc(order.notes) || 'None'}`
}

async function handle(req: Request): Promise<Response> {
  // Only our database trigger knows this secret
  if (req.headers.get('x-webhook-secret') !== Deno.env.get('WEBHOOK_SECRET')) {
    return new Response('Unauthorized', { status: 401 })
  }

  const token = Deno.env.get('TELEGRAM_BOT_TOKEN')
  const chatId = Deno.env.get('TELEGRAM_CHAT_ID')
  if (!token || !chatId) return new Response('Telegram secrets missing', { status: 500 })

  let order: Record<string, any>
  let cancelled = false
  try {
    const body = await req.json()
    cancelled = body.type === 'cancelled'
    order = cancelled ? body.order : body.record
    if (!order?.id) throw new Error('no record')
  } catch {
    return new Response('Bad request', { status: 400 })
  }

  const text = buildMessage(order, cancelled)

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' }),
  })

  if (!res.ok) {
    console.error('Telegram error:', res.status, await res.text())
    return new Response('Telegram request failed', { status: 502 })
  }
  return new Response('ok')
}

// (not started when the file is loaded by the tests, which run without Deno)
if (typeof Deno !== 'undefined') Deno.serve(handle)
