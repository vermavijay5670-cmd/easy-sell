import { useEffect, useRef, useState } from 'react'
import { supabase, supabaseConfigured } from '../../lib/supabase'
import { resizeImage } from '../../lib/image'
import { MAX_PHOTOS, MAX_MEDIA_URL, isValidMediaUrl, parseMedia, photosOf, storagePathOf } from '../../lib/media'
import { cleanVariantRows, hasVariants, normalizeVariants, priceRange, listPrice, MAX_VARIANTS, MAX_VARIANT_LABEL } from '../../lib/variants'
import { validMrp } from '../../lib/discount'
import PriceTag from '../../components/PriceTag'
import { products as localProducts } from '../../data/products'
import { useSettings } from '../../context/SettingsContext'
import { useProducts } from '../../context/ProductsContext'
import toast from 'react-hot-toast'
import {
  Save, ToggleLeft, ToggleRight,
  Plus, Trash2, Pencil, Camera, Upload, X, Loader2, ImageIcon,
} from 'lucide-react'

const BUCKET = 'product-images'
const EMPTY = { name: '', category: '', price: '', mrp: '', unit: '', stock: '', badge: '', description: '', media_url: '', name_hi: '', description_hi: '' }

// Defined outside AdminProducts so inputs never lose focus while typing
function ProductModal({ product, onClose, onSaved, nextId, categories }) {
  const isEdit = !!product
  const [form, setForm] = useState(product
    ? { ...EMPTY, ...product, mrp: product.mrp ? String(product.mrp) : '', badge: product.badge || '', description: product.description || '', media_url: product.media_url || '', name_hi: product.name_hi || '', description_hi: product.description_hi || '' }
    : { ...EMPTY, category: categories[0]?.id || '' })
  // options (variants): each row has its own name, price and "bundle of"; the id stays the same when editing
  const [variantRows, setVariantRows] = useState(() => normalizeVariants(product?.variants).map(v => ({ id: v.id, label: v.label, price: String(v.price), mrp: v.mrp ? String(v.mrp) : '', bundle: String(v.bundle) })))
  const setRow = (i, field, value) => setVariantRows(rows => rows.map((r, n) => n === i ? { ...r, [field]: value } : r))
  const addRow = () => setVariantRows(rows => rows.length >= MAX_VARIANTS ? rows : [...rows, { id: '', label: '', price: '', mrp: '', bundle: '' }])
  const removeRow = (i) => setVariantRows(rows => rows.filter((_, n) => n !== i))
  // photos: saved ones { key, url, preview } and newly picked ones { key, file, preview }
  const [photos, setPhotos] = useState(() => photosOf(product).map(url => ({ key: url, url, preview: url })))
  const [saving, setSaving] = useState(false)
  const cameraRef = useRef(null)
  const galleryRef = useRef(null)
  const photosRef = useRef(photos)
  useEffect(() => { photosRef.current = photos })

  // free the temporary previews when the form closes
  useEffect(() => () => { photosRef.current.forEach(p => { if (p.file) URL.revokeObjectURL(p.preview) }) }, [])

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const set = (e) => setForm(prev => ({ ...prev, [e.target.name]: e.target.value }))

  const pick = (e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (!files.length) return
    const images = files.filter(f => f.type.startsWith('image/'))
    if (images.length < files.length) toast.error('Only image files can be added')
    const room = MAX_PHOTOS - photos.length
    if (images.length > room) toast.error(`You can add up to ${MAX_PHOTOS} photos`)
    const added = images.slice(0, Math.max(0, room)).map(file => ({
      key: `new-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, file, preview: URL.createObjectURL(file),
    }))
    if (added.length) setPhotos(prev => [...prev, ...added])
  }

  const removePhoto = (key) => setPhotos(prev => {
    const gone = prev.find(p => p.key === key)
    if (gone?.file) URL.revokeObjectURL(gone.preview)
    return prev.filter(p => p.key !== key)
  })
  const makeMain = (key) => setPhotos(prev => {
    const item = prev.find(p => p.key === key)
    return item ? [item, ...prev.filter(p => p.key !== key)] : prev
  })

  const uploadImage = async (file) => {
    const blob = await resizeImage(file)
    const path = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
    if (error) throw new Error('Photo upload failed: ' + error.message + ' (did you run supabase-migration-products.sql?)')
    return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) return toast.error('Product name is required')
    const cleaned = cleanVariantRows(variantRows)
    if (cleaned.error) return toast.error(cleaned.error)
    const variants = cleaned.variants
    if (!variants.length && !(Number(form.price) > 0)) return toast.error('Enter a valid price (or add options with their own prices)')
    // original price (shown crossed out): optional, but if given it must be higher than the selling price
    if (!variants.length && form.mrp !== '' && !(Number(form.mrp) > Number(form.price))) return toast.error('The original price must be higher than the selling price (or leave it empty)')
    const shownMrp = variants.length
      ? (variants.reduce((a, v) => (v.price < a.price ? v : a)).mrp ?? null)
      : (form.mrp !== '' ? Number(form.mrp) : null)
    if (!form.unit.trim()) return toast.error('Enter a unit, e.g. 1 sheet')
    if (!isEdit && photos.length === 0) return toast.error('Add at least one photo (take one or upload)')
    const link = form.media_url.trim()
    if (link && !isValidMediaUrl(link)) return toast.error('The video / photo link must start with http:// or https://')

    setSaving(true)
    const uploaded = [] // new files, so they can be removed again if saving fails
    try {
      const urls = await Promise.all(photos.map(async (p) => {
        if (!p.file) return p.url
        const url = await uploadImage(p.file)
        uploaded.push(url)
        return url
      }))
      const row = {
        name: form.name.trim(),
        category: form.category,
        // with options, the product shows the lowest option price; the stock is one number for all options
        price: variants.length ? Math.min(...variants.map(v => v.price)) : Number(form.price),
        // only sent when there is something to save or clear, so saving still works before supabase-migration-mrp.sql is run
        ...(shownMrp != null || product?.mrp != null ? { mrp: shownMrp } : {}),
        unit: form.unit.trim(),
        stock: Math.max(0, Math.floor(Number(form.stock) || 0)),
        variants,
        badge: form.badge.trim() || null,
        description: form.description.trim(),
        images: urls,
        image: urls[0] || null,
        media_url: link || null,
        name_hi: form.name_hi.trim() || null,
        description_hi: form.description_hi.trim() || null,
      }
      const q = isEdit
        ? supabase.from('products').update(row).eq('id', product.id)
        : supabase.from('products').insert([{ ...row, id: nextId, active: true }])
      const { error } = await q
      if (error) throw error
      // best effort: delete the files of photos that were taken out
      const gone = photosOf(product).filter(u => !urls.includes(u)).map(u => storagePathOf(u, BUCKET)).filter(Boolean)
      if (gone.length) supabase.storage.from(BUCKET).remove(gone).catch(() => {})
      toast.success(isEdit ? 'Product updated!' : 'Product added!')
      onSaved()
    } catch (err) {
      const orphan = uploaded.map(u => storagePathOf(u, BUCKET)).filter(Boolean)
      if (orphan.length) supabase.storage.from(BUCKET).remove(orphan).catch(() => {})
      const msg = err.message || 'Save failed'
      toast.error(/column .*variants/i.test(msg)
        ? msg + ' (run supabase-migration-variants.sql in Supabase first)'
        : /column .*mrp|products_mrp_valid/i.test(msg)
        ? msg + ' (run supabase-migration-mrp.sql in Supabase first)'
        : /column .*(images|media_url|name_hi|description_hi)|schema cache/i.test(msg)
        ? msg + ' (run supabase-migration-product-media.sql in Supabase first)' : msg)
    } finally {
      setSaving(false)
    }
  }

  const input = 'w-full border border-gray-300 rounded-xl px-3 py-2 text-sm bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-400'
  const label = 'block text-sm font-medium text-gray-700 mb-1'
  const full = photos.length >= MAX_PHOTOS
  const usingOptions = variantRows.length > 0
  const livePrices = variantRows.map(r => Number(r.price)).filter(n => n > 0)
  const livePrice = livePrices.length ? Math.min(...livePrices) : null
  // what the customer will see: the single price, or the cheapest option's price
  const previewRow = usingOptions ? variantRows.find(r => Number(r.price) > 0 && Number(r.price) === livePrice) : null
  const previewPrice = usingOptions ? livePrice : Number(form.price)
  const previewMrpText = usingOptions ? (previewRow?.mrp ?? '') : form.mrp
  const mrpTooLow = previewMrpText !== '' && previewPrice > 0 && !validMrp(previewPrice, previewMrpText)
  const linkKind = form.media_url.trim() ? parseMedia(form.media_url)?.kind : null
  const kindText = { youtube: 'YouTube video', vimeo: 'Vimeo video', video: 'Video file', image: 'Photo', link: 'Link (shown as a button)' }

  return (
    <div role="presentation" className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <form role="dialog" aria-modal="true" aria-label={isEdit ? 'Edit product' : 'Add product'} onSubmit={handleSubmit}
        className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-6 max-h-[92vh] overflow-y-auto space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-800">{isEdit ? 'Edit Product' : 'Add Product'}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
        </div>

        {/* Photos */}
        <div>
          <label className={label}>Photos {!isEdit && <span className="text-red-500">*</span>} <span className="text-gray-400 font-normal">({photos.length}/{MAX_PHOTOS}, the first one is the main photo)</span></label>
          <div className="grid grid-cols-4 gap-2">
            {photos.map((p, i) => (
              <div key={p.key} className="relative aspect-square rounded-xl overflow-hidden border border-gray-200 bg-gray-100">
                <img src={p.preview} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                <button type="button" onClick={() => removePhoto(p.key)} aria-label={`Remove photo ${i + 1}`}
                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center"><X className="w-3.5 h-3.5" /></button>
                {i === 0
                  ? <span className="absolute bottom-0 inset-x-0 bg-amber-500 text-slate-900 text-[10px] font-bold text-center py-0.5">MAIN</span>
                  : <button type="button" onClick={() => makeMain(p.key)} className="absolute bottom-0 inset-x-0 bg-black/60 hover:bg-black/80 text-white text-[10px] font-semibold text-center py-0.5">Make main</button>}
              </div>
            ))}
            {Array.from({ length: Math.max(0, MAX_PHOTOS - photos.length) }).map((_, i) => (
              <button key={`empty-${i}`} type="button" onClick={() => galleryRef.current?.click()} aria-label="Add a photo"
                className="aspect-square rounded-xl border-2 border-dashed border-gray-300 hover:border-amber-400 hover:bg-amber-50 text-gray-300 hover:text-amber-500 flex items-center justify-center transition-colors">
                {i === 0 ? <Plus className="w-6 h-6" /> : <ImageIcon className="w-6 h-6" />}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 mt-3">
            <button type="button" disabled={full} onClick={() => cameraRef.current?.click()}
              className="flex items-center gap-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-xl">
              <Camera className="w-4 h-4" /> Take Photo
            </button>
            <button type="button" disabled={full} onClick={() => galleryRef.current?.click()}
              className="flex items-center gap-2 border border-gray-300 hover:bg-gray-50 disabled:opacity-50 text-gray-700 text-sm font-medium px-4 py-2 rounded-xl">
              <Upload className="w-4 h-4" /> Upload from Device
            </button>
          </div>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={pick} className="hidden" />
          <input ref={galleryRef} type="file" accept="image/*" multiple onChange={pick} className="hidden" />
        </div>

        <div><label htmlFor="prod-1" className={label}>Name <span className="text-red-500">*</span></label>
          <input id="prod-1" name="name" value={form.name} onChange={set} placeholder="e.g. Round Hole Punched Plate 2 mm SS304" className={input} /></div>

        <div className="grid grid-cols-2 gap-3">
          <div><label htmlFor="prod-2" className={label}>Category</label>
            <select id="prod-2" name="category" value={form.category} onChange={set} className={input}>
              {categories.map(c => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
              {form.category && !categories.some(c => c.id === form.category) && <option value={form.category}>{form.category} (removed category)</option>}
            </select></div>
          <div><label htmlFor="prod-3" className={label}>Unit <span className="text-red-500">*</span></label>
            <input id="prod-3" name="unit" value={form.unit} onChange={set} placeholder="1 sheet / 1 kg / 1 pc" className={input} /></div>
          <div><label htmlFor="prod-4" className={label}>Price (₹) <span className="text-red-500">*</span></label>
            <input id="prod-4" name="price" type="number" min="0" step="0.5" value={usingOptions ? (livePrice ?? '') : form.price} onChange={set} disabled={usingOptions} className={`${input} disabled:bg-gray-100 disabled:text-gray-500`} />
            {usingOptions && <p className="text-[11px] text-gray-400 mt-1">Lowest option price</p>}</div>
          <div><label htmlFor="prod-5" className={label}>Stock</label>
            <input id="prod-5" name="stock" type="number" min="0" value={form.stock} onChange={set} className={input} />
            {usingOptions && <p className="text-[11px] text-gray-400 mt-1">Total units. Options take their bundle from this</p>}</div>
          <div><label htmlFor="prod-mrp" className={label}>Original price (₹) <span className="text-gray-400 font-normal">optional</span></label>
            <input id="prod-mrp" name="mrp" type="number" min="0" step="0.5" value={usingOptions ? '' : form.mrp} onChange={set} disabled={usingOptions} placeholder="e.g. 4999" className={`${input} disabled:bg-gray-100 disabled:text-gray-500`} />
            <p className="text-[11px] text-gray-400 mt-1">{usingOptions ? 'Set it for each option below' : 'The higher price, shown crossed out'}</p></div>
          <div className="flex flex-col justify-center">
            <p className={label}>Customers will see</p>
            {previewPrice > 0 && validMrp(previewPrice, previewMrpText)
              ? <PriceTag price={previewPrice} mrp={previewMrpText} />
              : previewPrice > 0 ? <span className="text-base font-bold text-amber-600">₹{previewPrice.toLocaleString()}</span> : <span className="text-sm text-gray-400">Enter a price</span>}
            {mrpTooLow && <p role="alert" className="text-[11px] text-red-600 mt-1">The original price must be higher than the selling price</p>}</div>
        </div>

        {/* Options (variants) */}
        <div className="rounded-xl border border-gray-200 p-3 space-y-3">
          <div>
            <p className="text-sm font-medium text-gray-700">Options (optional)</p>
            <p className="text-xs text-gray-400">For a single piece, a bundle of 50, a bundle of 100 and so on. Each option has its own price. "Bundle of" is how many units one order of that option takes from the total stock above (a bundle of 50 takes 50). Leave empty for a single-price product.</p>
          </div>
          {variantRows.length > 0 && (
            <div className="space-y-2">
              <div className="hidden sm:grid grid-cols-[1fr_5.5rem_5.5rem_5.5rem_2rem] gap-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400 px-0.5">
                <span>Name</span><span>Price (₹)</span><span>Original (₹)</span><span>Bundle of</span><span />
              </div>
              {variantRows.map((r, i) => (
                <div key={r.id || `row-${i}`} className="grid grid-cols-[1fr_1fr_1fr_2rem] sm:grid-cols-[1fr_5.5rem_5.5rem_5.5rem_2rem] gap-2 items-center">
                  <input value={r.label} onChange={e => setRow(i, 'label', e.target.value)} maxLength={MAX_VARIANT_LABEL}
                    aria-label={`Option ${i + 1} name`} placeholder="e.g. 2 mm" className={`${input} col-span-3 sm:col-span-1`} />
                  <button type="button" onClick={() => removeRow(i)} aria-label={`Remove option ${i + 1}`}
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 justify-self-center sm:order-last"><Trash2 className="w-4 h-4" /></button>
                  <input type="number" min="0" step="0.5" value={r.price} onChange={e => setRow(i, 'price', e.target.value)}
                    aria-label={`Option ${i + 1} price`} placeholder="Price ₹" className={input} />
                  <input type="number" min="0" step="0.5" value={r.mrp ?? ''} onChange={e => setRow(i, 'mrp', e.target.value)}
                    aria-label={`Option ${i + 1} original price`} placeholder="Original ₹" className={input} />
                  <input type="number" min="1" step="1" placeholder="Bundle 1" value={r.bundle} onChange={e => setRow(i, 'bundle', e.target.value)}
                    aria-label={`Option ${i + 1} bundle of`} className={input} />
                </div>
              ))}
            </div>
          )}
          <button type="button" onClick={addRow} disabled={variantRows.length >= MAX_VARIANTS}
            className="flex items-center gap-1.5 border border-dashed border-gray-300 hover:border-amber-400 hover:bg-amber-50 disabled:opacity-50 text-gray-600 text-sm font-medium px-3 py-2 rounded-xl">
            <Plus className="w-4 h-4" /> Add option
          </button>
        </div>

        <div><label htmlFor="prod-6" className={label}>Badge (optional)</label>
          <input id="prod-6" name="badge" value={form.badge} onChange={set} placeholder="Bestseller, Premium, Heavy Duty..." className={input} /></div>
        <div><label htmlFor="prod-7" className={label}>Description</label>
          <textarea id="prod-7" name="description" rows={3} value={form.description} onChange={set} className={input} /></div>

        <div>
          <label htmlFor="prod-8" className={label}>Video or photo link (optional)</label>
          <input id="prod-8" name="media_url" type="url" inputMode="url" maxLength={MAX_MEDIA_URL} value={form.media_url} onChange={set}
            placeholder="https://youtube.com/watch?v=..." className={input} />
          <p className="text-xs text-gray-400 mt-1">
            YouTube, Vimeo, a direct video file (.mp4) or an image link. It appears with the photos on the product page.
            {linkKind && <span className="text-green-700 font-medium"> Detected: {kindText[linkKind]}.</span>}
            {form.media_url.trim() && !linkKind && <span className="text-red-600 font-medium"> This is not a valid link.</span>}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 p-3 space-y-3">
          <p className="text-sm font-medium text-gray-700">Hindi version (optional) <span className="block text-xs font-normal text-gray-400">Shown when a customer switches the website to Hindi. Leave empty to show the English text.</span></p>
          <input name="name_hi" value={form.name_hi} onChange={set} maxLength={200} aria-label="Hindi name" placeholder="हिंदी नाम" className={input} />
          <textarea name="description_hi" rows={2} value={form.description_hi} onChange={set} maxLength={2000} aria-label="Hindi description" placeholder="हिंदी विवरण" className={input} />
        </div>

        <button type="submit" disabled={saving}
          className="w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2">
          {saving ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</> : isEdit ? 'Save Changes' : 'Add Product'}
        </button>
      </form>
    </div>
  )
}

export default function AdminProducts() {
  const { refresh: refreshShop } = useProducts()
  const { settings } = useSettings()
  const [productList, setProductList] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState({})
  const [modal, setModal] = useState(null) // null | 'new' | product
  const [query, setQuery] = useState('')
  const [catFilter, setCatFilter] = useState('all')

  const fetchProducts = async () => {
    setLoading(true)
    const { data, error } = await supabase.from('products').select('*').order('id')
    if (error) toast.error('Could not load products: ' + error.message)
    setProductList(data || [])
    setLoading(false)
  }

  // oxlint-disable-next-line react/set-state-in-effect -- loads the product list from the server
  useEffect(() => { fetchProducts() }, [])

  const afterChange = async () => {
    setModal(null)
    await fetchProducts()
    refreshShop() // update the customer-facing shop too
  }

  const visibleProducts = productList.filter(p =>
    (catFilter === 'all' || p.category === catFilter) &&
    (!query.trim() || p.name.toLowerCase().includes(query.trim().toLowerCase())))

  const nextId = Math.max(0, ...productList.map(p => Number(p.id))) + 1

  const handleStockChange = (id, value) =>
    setProductList(prev => prev.map(p => p.id === id ? { ...p, stock: Number(value) } : p))

  const handleToggleActive = (id) =>
    setProductList(prev => prev.map(p => p.id === id ? { ...p, active: !p.active } : p))

  const handleSave = async (product) => {
    setSaving(prev => ({ ...prev, [product.id]: true }))
    try {
      const { error } = await supabase.from('products')
        .update({ stock: product.stock, active: product.active }).eq('id', product.id)
      if (error) throw error
      toast.success(`${product.name} updated!`)
      refreshShop()
    } catch (err) {
      toast.error('Save failed: ' + err.message)
    } finally {
      setSaving(prev => ({ ...prev, [product.id]: false }))
    }
  }

  const handleDelete = async (product) => {
    if (!window.confirm(`Remove "${product.name}" permanently? Past orders keep their details.`)) return
    try {
      const { error } = await supabase.from('products').delete().eq('id', product.id)
      if (error) throw error
      // best-effort cleanup of the uploaded photos
      const paths = photosOf(product).map(u => storagePathOf(u, BUCKET)).filter(Boolean)
      if (paths.length) await supabase.storage.from(BUCKET).remove(paths)
      toast.success(`${product.name} removed`)
      await fetchProducts()
      refreshShop()
    } catch (err) {
      toast.error('Delete failed: ' + err.message)
    }
  }

  const importDefaults = async () => {
    const rows = localProducts.map(p => ({ ...p, active: true }))
    const { error } = await supabase.from('products').insert(rows)
    if (error) return toast.error('Import failed: ' + error.message)
    toast.success('Default products imported')
    afterChange()
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Manage Products</h1>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={() => setModal('new')}
            className="flex items-center gap-1.5 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-4 py-1.5 rounded-full transition-colors">
            <Plus className="w-4 h-4" /> Add Product
          </button>
        </div>
      </div>

      {!supabaseConfigured && (
        <p className="bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-xl px-4 py-3 mb-4">
          Supabase isn't configured, so changes can't be saved.
        </p>
      )}

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading products...</div>
      ) : productList.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 py-14 text-center">
          <p className="text-gray-600 font-medium mb-1">No products in the database yet</p>
          <p className="text-gray-400 text-sm mb-5">Until you add some, the shop shows its built-in list.</p>
          <div className="flex justify-center gap-3">
            <button onClick={importDefaults} className="border border-amber-600 text-amber-700 hover:bg-amber-50 text-sm font-semibold px-4 py-2 rounded-xl">
              Import {localProducts.length} sample products
            </button>
            <button onClick={() => setModal('new')} className="bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-4 py-2 rounded-xl">
              Add my first product
            </button>
          </div>
        </div>
      ) : (
        <>
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <input
            value={query} onChange={e => setQuery(e.target.value)}
            placeholder="Search products by name" aria-label="Search products"
            className="flex-1 border border-gray-300 rounded-xl px-3 py-2.5 text-sm bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
          <select
            value={catFilter} onChange={e => setCatFilter(e.target.value)} aria-label="Filter by category"
            className="border border-gray-300 rounded-xl px-3 py-2.5 text-sm bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
          >
            <option value="all">All categories</option>
            {settings.categories.map(c => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
          </select>
        </div>
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead>
              <tr className="border-b bg-gray-50 text-gray-500 text-xs font-semibold uppercase tracking-wide">
                <th className="px-4 py-3 text-left">Product</th>
                <th className="px-4 py-3 text-left">Category</th>
                <th className="px-4 py-3 text-left">Price</th>
                <th className="px-4 py-3 text-left">Stock</th>
                <th className="px-4 py-3 text-left">Active</th>
                <th className="px-4 py-3 text-left">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visibleProducts.map(product => (
                <tr key={product.id} className={`hover:bg-gray-50 transition-colors ${!product.active ? 'opacity-50' : ''}`}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <img src={product.image} alt={product.name} className="w-9 h-9 rounded-lg object-cover shrink-0 bg-gray-100" />
                      <span className="font-medium text-gray-800">{product.name}</span>
                      {product.image?.includes('unsplash.com') && (
                        <span title="Placeholder stock photo. Click the pencil to replace it with your own." className="text-[10px] font-semibold text-orange-600 bg-orange-50 border border-orange-200 px-1.5 py-0.5 rounded-full">stock photo</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-500">{settings.categories.find(c => c.id === product.category)?.name || product.category}</td>
                  <td className="px-4 py-3 text-amber-700 font-semibold">
                    {hasVariants(product) && priceRange(product).varies && <span className="text-[10px] font-medium text-gray-400 mr-1">From</span>}
                    ₹{listPrice(product).price}
                    {listPrice(product).mrp && <span className="ml-1.5 text-[11px] font-normal text-gray-400 line-through">₹{listPrice(product).mrp}</span>}
                  </td>
                  <td className="px-4 py-3">
                    {product.stock === 0
                      ? <span className="block text-[10px] font-semibold text-red-600 mb-0.5">Out of stock</span>
                      : product.stock <= 5 && <span className="block text-[10px] font-semibold text-orange-600 mb-0.5">Low stock</span>}
                    <input type="number" min="0" value={product.stock} aria-label={`Stock for ${product.name}`}
                      onChange={e => handleStockChange(product.id, e.target.value)}
                      className="w-20 border border-gray-200 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400" />
                    {hasVariants(product) && <p className="text-[11px] text-gray-400 mt-0.5">{product.variants.length} options</p>}
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => handleToggleActive(product.id)} aria-pressed={!!product.active}
                      aria-label={`${product.name}: ${product.active ? 'shown in shop, click to hide' : 'hidden, click to show'}`} className="transition-colors">
                      {product.active
                        ? <ToggleRight className="w-6 h-6 text-amber-600" />
                        : <ToggleLeft className="w-6 h-6 text-gray-400" />}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <button onClick={() => handleSave(product)} disabled={saving[product.id]}
                        className="flex items-center gap-1 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs px-3 py-1.5 rounded-lg transition-colors">
                        <Save className="w-3.5 h-3.5" /> {saving[product.id] ? 'Saving...' : 'Save'}
                      </button>
                      <button onClick={() => setModal(product)} title="Edit"
                        className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100"><Pencil className="w-4 h-4" /></button>
                      <button onClick={() => handleDelete(product)} title="Remove"
                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visibleProducts.length === 0 && <p className="text-center text-gray-400 text-sm py-8">No products match your search.</p>}
        </div>
        </>
      )}

      {modal && (
        <ProductModal
          product={modal === 'new' ? null : modal}
          nextId={nextId}
          categories={settings.categories}
          onClose={() => setModal(null)}
          onSaved={afterChange}
        />
      )}
    </div>
  )
}
