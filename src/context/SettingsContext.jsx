import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { supabase, supabaseConfigured } from '../lib/supabase'

const SettingsContext = createContext()

// Default shop categories (used until the admin saves their own in Admin -> Shop Settings).
// `id` is what products store, so it never changes once created; only name/icon can be edited.
export const DEFAULT_CATEGORIES = [
  { id: 'vegetables', name: 'Vegetables', icon: '🥦' },
  { id: 'fruits', name: 'Fruits', icon: '🍎' },
  { id: 'dairy', name: 'Dairy Products', icon: '🥛' },
  { id: 'bakery', name: 'Cakes & Bakery', icon: '🍞' },
  { id: 'dry-fruits', name: 'Dry Fruits', icon: '🥜' },
  { id: 'groceries', name: 'Groceries', icon: '🛒' },
  { id: 'paper-plates', name: 'Paper Plates', icon: '🍽️' },
  { id: 'household', name: 'Household', icon: '🏠' },
]

// Editable texts of the home page (Admin -> Shop Settings -> Home Page Text).
// A blank field falls back to these built-in texts. `{shop}` in the "Why choose" title becomes the shop name.
export const DEFAULT_HOME = {
  hero_button: 'Browse Products',
  hero_call_button: 'Call to Order',
  categories_title: 'Shop by Category',
  categories_subtitle: 'Browse vegetables, dairy, plates and more',
  featured_title: 'Popular Products',
  featured_subtitle: 'Customer favourites',
  why_title: 'Why Choose {shop}?',
  why_subtitle: 'Everyday needs, delivered to your door',
  why_items: [
    { title: 'Fresh Every Day', desc: 'Vegetables, milk and other fresh items, chosen with care and delivered to your door.' },
    { title: 'Pay on Delivery', desc: 'Order online and pay in cash when your order arrives. Track your order any time.' },
    { title: 'Bulk Orders for Parties', desc: 'Planning a function or an event? Paper plates and daily needs in bulk. Call us for the best rate.' },
  ],
  cta_title: 'Planning a Party or Bulk Order?',
  cta_text: 'Need plates, vegetables or daily needs in large quantity? Call us for the best rate.',
  cta_button: 'Browse Catalogue',
  reviews_title: 'What Our Clients Say',
}

// saved values win; blank or missing ones use the built-in text
export const mergeHome = (v) => {
  const out = { ...DEFAULT_HOME, why_items: DEFAULT_HOME.why_items.map(i => ({ ...i })) }
  if (!v || typeof v !== 'object') return out
  for (const key of Object.keys(DEFAULT_HOME)) {
    if (key === 'why_items') continue
    if (typeof v[key] === 'string' && v[key].trim() !== '') out[key] = v[key]
  }
  if (Array.isArray(v.why_items)) {
    out.why_items = out.why_items.map((d, i) => ({
      title: typeof v.why_items[i]?.title === 'string' && v.why_items[i].title.trim() ? v.why_items[i].title : d.title,
      desc: typeof v.why_items[i]?.desc === 'string' && v.why_items[i].desc.trim() ? v.why_items[i].desc : d.desc,
    }))
  }
  return out
}

export const DEFAULT_SETTINGS = {
  hero_badge: '🛒 Fresh every day · Pay on delivery',
  hero_title: 'Fresh Groceries & Daily Needs\nDelivered to Your Door',
  hero_subtitle: 'Vegetables, pure milk, mushrooms, paper plates for parties and more. Order online and pay when it arrives.',
  categories: DEFAULT_CATEGORIES,
  shop_name: 'Easy-Sell',
  phone: '',
  email: '',
  address: '',
  instagram: '',
  facebook: '',
  whatsapp: '',
  testimonials: [], // [{ name, city, text, stars }] - real reviews added by the admin
  home_content: DEFAULT_HOME,
  tagline: 'Fresh vegetables, pure milk and daily needs, delivered to your door.',
}
const FIELDS = Object.keys(DEFAULT_SETTINGS)
const CACHE_KEY = 'shop-settings'

// Fill anything missing/empty with the built-in default (so a fresh database still looks right)
const withDefaults = (data = {}) => {
  const out = { ...DEFAULT_SETTINGS }
  for (const key of FIELDS) {
    const v = data[key]
    if (key === 'categories') { if (Array.isArray(v) && v.length > 0) out[key] = v }
    else if (key === 'testimonials') { if (Array.isArray(v)) out[key] = v }
    else if (key === 'home_content') out[key] = mergeHome(v)
    else if (v !== null && v !== undefined && !(v === '' && ['hero_badge', 'hero_title', 'hero_subtitle', 'tagline'].includes(key))) out[key] = v
  }
  return out
}

const readCache = () => {
  try { return withDefaults(JSON.parse(localStorage.getItem(CACHE_KEY) || '{}')) } catch { return DEFAULT_SETTINGS }
}

export function SettingsProvider({ children }) {
  // start from the last known values so the page doesn't flash defaults while loading
  const [settings, setSettings] = useState(readCache)
  // 'loading' until the database answers; 'error' if it could not be read (e.g. migration not run)
  const [status, setStatus] = useState(supabaseConfigured ? 'loading' : 'ready')

  const apply = useCallback((next) => {
    setSettings(next)
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(next)) } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    if (!supabaseConfigured) return
    const read = (fields) => supabase.from('shop_settings').select(fields.join(',')).eq('id', 1).maybeSingle()
    // if the home_content column has not been added to the database yet, still load everything else
    read(FIELDS)
      .then((res) => (res.error ? read(FIELDS.filter(f => f !== 'home_content')) : res))
      .then(({ data, error }) => {
        if (error) { setStatus('error'); return }
        if (data) apply(withDefaults(data))
        setStatus('ready')
      })
      .catch(() => setStatus('error'))
  }, [apply])

  const updateSettings = async (values) => {
    const { data, error } = await supabase
      .from('shop_settings')
      .update({ ...values, updated_at: new Date().toISOString() })
      .eq('id', 1)
      .select()
    if (error) throw new Error(error.message + ' (did you run supabase-migration-settings.sql and supabase-migration-home-content.sql?)')
    if (supabaseConfigured && (!data || data.length === 0)) {
      throw new Error('Not saved. Run supabase-migration-settings.sql and make sure you are an admin.')
    }
    apply(withDefaults({ ...settings, ...values }))
  }

  // categories for filters: "All" first, then the shop's own
  const categories = [{ id: 'all', name: 'All', icon: '🍽️' }, ...settings.categories]

  return (
    <SettingsContext.Provider value={{ settings, shopName: settings.shop_name, categories, status, updateSettings }}>
      {children}
    </SettingsContext.Provider>
  )
}

export function useSettings() {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider')
  return ctx
}
