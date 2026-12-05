// Helpers for the server routes in this folder (files starting with "_" are not published as routes).
import { DEFAULT_SHOP } from '../src/lib/seoShared.js'

export function siteUrl(req) {
  const fixed = process.env.VITE_SITE_URL || process.env.SITE_URL
  if (fixed) return fixed.replace(/\/+$/, '')
  const host = req.headers['x-forwarded-host'] || req.headers.host || ''
  return host ? `https://${host}` : ''
}

// read-only calls to the public Supabase REST API with the same public key the website uses
export async function supabaseGet(path) {
  const base = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/+$/, '')
  const key = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || ''
  if (!base || !key) return null
  try {
    const res = await fetch(`${base}/rest/v1/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

export async function shopInfo() {
  const rows = await supabaseGet('shop_settings?select=shop_name,hero_subtitle&id=eq.1&limit=1')
  const row = Array.isArray(rows) ? rows[0] : null
  return { shopName: row?.shop_name || DEFAULT_SHOP, subtitle: row?.hero_subtitle || '' }
}
