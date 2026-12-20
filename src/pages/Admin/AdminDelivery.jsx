import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Plus, Copy, MessageCircle, Phone, MapPin, Truck, KeyRound, Power, Trash2, ChevronDown, ChevronUp, RefreshCw, Loader2, X, Wand2, UserCheck, ShieldCheck, Eye, EyeOff, Download, Lock } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useSettings } from '../../context/SettingsContext'
import { generatePassword, formatDateTime, shortId, maskAadhaar, kycPhotoUrls, kycDownloadUrl, removeKycFiles, removeAgentKycFiles, moveLegacyKycPhotos } from '../../lib/delivery'

const inputClass = 'w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-400'
const STATUS_COLORS = {
  confirmed: 'bg-blue-100 text-blue-700',
  dispatched: 'bg-purple-100 text-purple-700',
  delivered: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
}
const agentLabel = (a) => a?.name || a?.login_id || ''

// one place for "call the database function and show a toast if it fails"
async function rpc(fn, args) {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw error
  return data
}

/* ───────────────────────── the "give these to the agent" card ───────────────────────── */
function CredentialsCard({ creds, shopName, onClose }) {
  const link = `${window.location.origin}/delivery`
  const text = `${shopName} delivery login\nLink: ${link}\nUser ID: ${creds.loginId}\nPassword: ${creds.password}`
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast.success('Copied') } catch { toast.error('Could not copy. Please select and copy it by hand.') }
  }
  return (
    <div role="status" className="mb-6 bg-green-50 border border-green-200 rounded-2xl p-4">
      <div className="flex items-start gap-2">
        <p className="font-semibold text-green-900 flex-1">
          {creds.reset ? 'New password saved' : 'Delivery agent created'}. Give these to the delivery person:
        </p>
        <button onClick={onClose} aria-label="Close" className="text-green-700 hover:text-green-900"><X className="w-4 h-4" /></button>
      </div>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-green-800">Website</dt><dd className="font-mono break-all">{link}</dd>
        <dt className="text-green-800">User ID</dt><dd className="font-mono font-semibold">{creds.loginId}</dd>
        <dt className="text-green-800">Password</dt><dd className="font-mono font-semibold">{creds.password}</dd>
      </dl>
      <p className="text-xs text-green-800 mt-2">This password is shown only now. If it gets lost, use “Reset password” on the agent.</p>
      <div className="flex flex-wrap gap-2 mt-3">
        <button onClick={copy} className="inline-flex items-center gap-1.5 bg-white border border-green-300 text-green-800 text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-green-100">
          <Copy className="w-3.5 h-3.5" /> Copy
        </button>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 bg-green-600 hover:bg-green-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg">
          <MessageCircle className="w-3.5 h-3.5" /> Send on WhatsApp
        </a>
      </div>
    </div>
  )
}

/* ───────────────────────── one delivery agent ───────────────────────── */
function AgentCard({ agent, refreshKey, onChanged, onCredentials }) {
  const [open, setOpen] = useState(false)
  const [orders, setOrders] = useState(null)
  const [resetting, setResetting] = useState(false)
  const [newPw, setNewPw] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [kycShown, setKycShown] = useState(false)
  const [kyc, setKyc] = useState(null)          // the Aadhaar details, only held in memory while the panel is open
  const [photoUrls, setPhotoUrls] = useState({ front: '', back: '' }) // short-lived links to the photos in private storage
  const [kycLoading, setKycLoading] = useState(false)
  const [confirmErase, setConfirmErase] = useState(false)

  useEffect(() => {
    if (!open) return
    let active = true
    ;(async () => {
      try {
        const { data, error } = await supabase.from('orders')
          .select('id, status, customer_name, city, total, assigned_at, delivered_at')
          .eq('delivery_agent_id', agent.id)
          .order('assigned_at', { ascending: false, nullsFirst: false })
          .limit(30)
        if (error) throw error
        if (active) setOrders(data || [])
      } catch { if (active) setOrders([]) }
    })()
    return () => { active = false }
  }, [open, agent.id, refreshKey])

  const run = async (fn) => {
    setBusy(true)
    try { await fn() } catch (err) { toast.error(err.message || 'Something went wrong') } finally { setBusy(false) }
  }

  const toggleActive = () => run(async () => {
    await rpc('admin_set_delivery_active', { p_agent: agent.id, p_active: !agent.active })
    toast.success(agent.active ? 'Account switched off' : 'Account switched on')
    onChanged()
  })

  const savePassword = (e) => {
    e.preventDefault()
    return run(async () => {
      await rpc('admin_set_delivery_password', { p_agent: agent.id, p_password: newPw })
      onCredentials({ loginId: agent.login_id, password: newPw, reset: true })
      setResetting(false)
      setNewPw('')
      onChanged()
    })
  }

  // loads the Aadhaar record and the short-lived photo links (they stop working after about a minute)
  const loadKyc = async () => {
    const data = await rpc('admin_get_delivery_kyc', { p_agent: agent.id })
    setKyc(data)
    setPhotoUrls(data ? await kycPhotoUrls(data) : { front: '', back: '' })
    // an older photo that was replaced is still in the agent's folder: remove it now
    if (data?.extra_files?.length) removeKycFiles(data.extra_files).catch(() => { /* tried again next time */ })
  }

  const toggleKyc = async () => {
    if (kycShown) { setKycShown(false); setKyc(null); setPhotoUrls({ front: '', back: '' }); setConfirmErase(false); return }
    setKycShown(true)
    setKycLoading(true)
    try {
      await loadKyc()
    } catch (err) {
      toast.error(err.message || 'Could not open the Aadhaar details')
      setKycShown(false)
    } finally {
      setKycLoading(false)
    }
  }

  const downloadPhoto = async (key) => {
    try {
      window.location.assign(await kycDownloadUrl(kyc[`${key}_path`], `aadhaar-${agent.login_id}-${key}.jpg`))
    } catch (err) {
      toast.error(err.message || 'Could not download the photo')
    }
  }

  // photos saved by an older version are still inside the database: move them to the private bucket
  const moveLegacy = () => run(async () => {
    const moved = await moveLegacyKycPhotos(agent.id, kyc)
    await rpc('admin_set_delivery_kyc_paths', { p_agent: agent.id, p_front: moved.front, p_back: moved.back })
    await loadKyc()
    toast.success('Photos moved to private storage')
  })

  // the photo files are deleted first: if that fails nothing is erased and you can simply try again
  const eraseKyc = () => run(async () => {
    await removeAgentKycFiles(agent.id)
    await rpc('admin_delete_delivery_kyc', { p_agent: agent.id })
    toast.success('Aadhaar details erased')
    setKycShown(false); setKyc(null); setPhotoUrls({ front: '', back: '' }); setConfirmErase(false)
    onChanged()
  })

  const remove = () => run(async () => {
    await rpc('admin_delete_delivery_agent', { p_agent: agent.id })
    await removeAgentKycFiles(agent.id).catch(() => { /* nothing else points at them; they can be deleted in Storage */ })
    toast.success('Agent deleted')
    onChanged()
  })

  return (
    <div className={`bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden ${agent.active ? '' : 'opacity-80'}`}>
      <div className="p-4">
        <div className="flex items-start gap-3 flex-wrap">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-bold text-gray-800">{agent.profile_done ? agent.name : 'Profile not filled yet'}</p>
              <span className="font-mono text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">ID: {agent.login_id}</span>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${agent.active ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'}`}>{agent.active ? 'Active' : 'Switched off'}</span>
            </div>
            {agent.profile_done ? (
              <div className="mt-1.5 space-y-0.5 text-sm text-gray-600">
                <a href={`tel:${agent.phone}`} className="inline-flex items-center gap-1.5 text-green-700 font-medium hover:underline"><Phone className="w-3.5 h-3.5" />{agent.phone}</a>
                <p className="flex gap-1.5"><MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-gray-400" />{agent.address}</p>
                {agent.vehicle && <p className="flex gap-1.5"><Truck className="w-3.5 h-3.5 mt-0.5 shrink-0 text-gray-400" />{agent.vehicle}</p>}
                <p className="flex gap-1.5 items-center">
                  <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${agent.aadhaar_last4 ? 'text-green-600' : 'text-amber-500'}`} />
                  {agent.aadhaar_last4 ? <>Aadhaar {maskAadhaar(agent.aadhaar_last4)} <span className="text-xs text-green-700">· photos on file</span></> : <span className="text-amber-700">Aadhaar not added</span>}
                </p>
              </div>
            ) : (
              <p className="text-xs text-gray-400 mt-1.5">The agent has not logged in and filled in his details yet.</p>
            )}
            <p className="text-xs text-gray-400 mt-1.5">
              Added {new Date(agent.created_at).toLocaleDateString('en-IN')}
              {agent.last_login_at ? ` · Last login ${formatDateTime(agent.last_login_at)}` : ' · Never logged in'}
            </p>
          </div>
          <div className="flex gap-3 text-center">
            <div className="bg-green-50 rounded-xl px-4 py-2">
              <p className="text-2xl font-bold text-green-700" aria-label={`${agent.login_id} deliveries done`}>{agent.delivered_count}</p>
              <p className="text-[10px] uppercase tracking-wide text-green-800">Delivered</p>
            </div>
            <div className="bg-amber-50 rounded-xl px-4 py-2">
              <p className="text-2xl font-bold text-amber-600" aria-label={`${agent.login_id} orders to deliver`}>{agent.active_count}</p>
              <p className="text-[10px] uppercase tracking-wide text-amber-800">To deliver</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mt-3">
          <button onClick={() => setOpen(o => !o)} className="inline-flex items-center gap-1.5 border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-semibold px-3 py-1.5 rounded-lg">
            {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />} Orders
          </button>
          {agent.aadhaar_last4 && (
            <button onClick={toggleKyc} className="inline-flex items-center gap-1.5 border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-semibold px-3 py-1.5 rounded-lg">
              {kycShown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />} {kycShown ? 'Hide Aadhaar' : 'View Aadhaar'}
            </button>
          )}
          <button onClick={() => setResetting(r => !r)} className="inline-flex items-center gap-1.5 border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-semibold px-3 py-1.5 rounded-lg">
            <KeyRound className="w-3.5 h-3.5" /> Reset password
          </button>
          <button onClick={toggleActive} disabled={busy} className="inline-flex items-center gap-1.5 border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-semibold px-3 py-1.5 rounded-lg disabled:opacity-60">
            <Power className="w-3.5 h-3.5" /> {agent.active ? 'Switch off' : 'Switch on'}
          </button>
          {confirmDelete ? (
            <span className="inline-flex items-center gap-2 text-xs">
              <span className="text-red-700 font-medium">Delete this agent?</span>
              <button onClick={remove} disabled={busy} className="bg-red-600 hover:bg-red-700 text-white font-semibold px-3 py-1.5 rounded-lg disabled:opacity-60">Yes, delete</button>
              <button onClick={() => setConfirmDelete(false)} className="border border-gray-300 text-gray-700 font-semibold px-3 py-1.5 rounded-lg">No</button>
            </span>
          ) : (
            <button onClick={() => setConfirmDelete(true)} className="inline-flex items-center gap-1.5 border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold px-3 py-1.5 rounded-lg">
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          )}
        </div>

        {kycShown && (
          <div className="mt-3 bg-slate-50 border border-slate-200 rounded-xl p-3" aria-label={`Aadhaar details of ${agent.login_id}`}>
            {kycLoading ? <p className="text-sm text-gray-400">Opening...</p> : !kyc ? <p className="text-sm text-gray-500">No Aadhaar details on file.</p> : (
              <>
                <p className="text-sm text-gray-700">Aadhaar number: <span className="font-mono font-bold tracking-wider">{maskAadhaar(kyc.aadhaar_last4)}</span></p>
                <p className="text-xs text-gray-400 mb-2 flex items-center gap-1"><Lock className="w-3 h-3 shrink-0" /> Only the last 4 digits are kept; the full number is not stored anywhere. Saved {formatDateTime(kyc.updated_at)}. Please keep the photos private.</p>
                {(kyc.front_image || kyc.back_image) && (
                  <div className="mb-3 bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-xs text-amber-900 flex flex-wrap items-center gap-2">
                    <span className="flex-1 min-w-[12rem]">These photos are still saved inside the database (older version). Move them to private storage.</span>
                    <button onClick={moveLegacy} disabled={busy} className="bg-amber-600 hover:bg-amber-700 text-white font-semibold px-3 py-1.5 rounded-lg disabled:opacity-60">Move photos to private storage</button>
                  </div>
                )}
                <div className="grid sm:grid-cols-2 gap-3">
                  {[['front', 'Front'], ['back', 'Back']].map(([key, label]) => {
                    const legacy = kyc[`${key}_image`]
                    const src = legacy || photoUrls[key]
                    return (
                      <figure key={key}>
                        {src
                          ? <img src={src} alt={`Aadhaar ${label.toLowerCase()} of ${agent.login_id}`} className="w-full max-h-72 object-contain rounded-lg border border-gray-200 bg-white" />
                          : <div className="w-full h-24 grid place-items-center text-xs text-gray-400 rounded-lg border border-dashed border-gray-300 bg-white">No {label.toLowerCase()} photo</div>}
                        <figcaption className="flex items-center gap-2 text-xs text-gray-500 mt-1">
                          {label}
                          {src && (legacy
                            ? <a href={legacy} download={`aadhaar-${agent.login_id}-${key}.jpg`} className="ml-auto inline-flex items-center gap-1 font-semibold text-amber-700 hover:underline"><Download className="w-3 h-3" /> Download</a>
                            : <button type="button" onClick={() => downloadPhoto(key)} className="ml-auto inline-flex items-center gap-1 font-semibold text-amber-700 hover:underline"><Download className="w-3 h-3" /> Download</button>)}
                        </figcaption>
                      </figure>
                    )
                  })}
                </div>
                <div className="mt-3">
                  {confirmErase ? (
                    <span className="inline-flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-red-700 font-medium">Erase the Aadhaar details and both photos for good?</span>
                      <button onClick={eraseKyc} disabled={busy} className="bg-red-600 hover:bg-red-700 text-white font-semibold px-3 py-1.5 rounded-lg disabled:opacity-60">Yes, erase</button>
                      <button onClick={() => setConfirmErase(false)} className="border border-gray-300 text-gray-700 font-semibold px-3 py-1.5 rounded-lg">No</button>
                    </span>
                  ) : (
                    <button onClick={() => setConfirmErase(true)} className="text-xs font-semibold text-red-600 hover:underline">Erase Aadhaar details</button>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {resetting && (
          <form onSubmit={savePassword} className="mt-3 flex flex-wrap items-end gap-2 bg-gray-50 border border-gray-200 rounded-xl p-3">
            <div className="flex-1 min-w-[10rem]">
              <label htmlFor={`pw-${agent.id}`} className="block text-xs font-medium text-gray-600 mb-1">New password for {agent.login_id}</label>
              <input id={`pw-${agent.id}`} value={newPw} onChange={e => setNewPw(e.target.value)} required minLength={6} maxLength={72}
                autoComplete="off" placeholder="At least 6 characters" className={inputClass} />
            </div>
            <button type="button" onClick={() => setNewPw(generatePassword())} className="inline-flex items-center gap-1.5 border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold px-3 py-2.5 rounded-xl">
              <Wand2 className="w-3.5 h-3.5" /> Generate
            </button>
            <button type="submit" disabled={busy} className="bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-sm font-semibold px-4 py-2.5 rounded-xl">Save password</button>
            <p className="w-full text-xs text-gray-400">The agent is logged out everywhere and must use the new password.</p>
          </form>
        )}
      </div>

      {open && (
        <div className="border-t bg-gray-50 p-4">
          <p className="text-xs text-gray-400 font-medium uppercase mb-2">Assigned orders (latest 30)</p>
          {orders === null ? <p className="text-sm text-gray-400">Loading...</p>
            : orders.length === 0 ? <p className="text-sm text-gray-500">No orders assigned yet.</p>
            : (
              <ul className="divide-y divide-gray-200">
                {orders.map(o => (
                  <li key={o.id} className="py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="font-mono text-xs text-gray-400">#{shortId(o.id)}</span>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${STATUS_COLORS[o.status] || 'bg-gray-100 text-gray-600'}`}>{o.status}</span>
                    <span className="text-gray-800 font-medium">{o.customer_name}</span>
                    <span className="text-gray-400 text-xs">{o.city}</span>
                    <span className="ml-auto text-gray-700 font-medium">₹{Number(o.total).toFixed(2)}</span>
                    <span className="w-full sm:w-auto text-xs text-gray-400">{o.status === 'delivered' ? `Delivered ${formatDateTime(o.delivered_at)}` : `Assigned ${formatDateTime(o.assigned_at)}`}</span>
                  </li>
                ))}
              </ul>
            )}
        </div>
      )}
    </div>
  )
}

/* ───────────────────────── page ───────────────────────── */
export default function AdminDelivery() {
  const { shopName } = useSettings()
  const [agents, setAgents] = useState(null)
  const [orders, setOrders] = useState([])
  const [loadError, setLoadError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [showCreate, setShowCreate] = useState(false)
  const [loginId, setLoginId] = useState('')
  const [password, setPassword] = useState('')
  const [creating, setCreating] = useState(false)
  const [creds, setCreds] = useState(null)
  const [selected, setSelected] = useState(() => new Set())
  const [target, setTarget] = useState('')
  const [assigning, setAssigning] = useState(false)
  const [onlyFree, setOnlyFree] = useState(false)

  const loadAll = useCallback(async () => {
    try {
      const [a, o] = await Promise.all([
        supabase.rpc('admin_list_delivery_agents'),
        supabase.from('orders')
          .select('id, status, customer_name, city, pincode, total, created_at, delivery_agent_id')
          .in('status', ['confirmed', 'dispatched'])
          .order('created_at', { ascending: true })
          .limit(200),
      ])
      if (a.error) throw a.error
      if (o.error) throw o.error
      setAgents(Array.isArray(a.data) ? a.data : [])
      setOrders(o.data || [])
      setLoadError('')
      setRefreshKey(k => k + 1)
    } catch (err) {
      setLoadError(err.message || 'Could not load delivery agents')
      setAgents(prev => prev ?? [])
    }
  }, [])

  // oxlint-disable-next-line react/set-state-in-effect -- loads agents and orders from the server
  useEffect(() => { loadAll() }, [loadAll])

  const agentById = useMemo(() => Object.fromEntries((agents || []).map(a => [a.id, a])), [agents])
  const activeAgents = (agents || []).filter(a => a.active)
  const visibleOrders = onlyFree ? orders.filter(o => !o.delivery_agent_id) : orders

  const createAgent = async (e) => {
    e.preventDefault()
    setCreating(true)
    try {
      const made = await rpc('admin_create_delivery_agent', { p_login_id: loginId, p_password: password })
      setCreds({ loginId: made.login_id, password, reset: false })
      setLoginId(''); setPassword(''); setShowCreate(false)
      await loadAll()
    } catch (err) {
      toast.error(err.message || 'Could not create the agent')
    } finally {
      setCreating(false)
    }
  }

  const toggleOrder = (id) => setSelected(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })
  const allVisibleSelected = visibleOrders.length > 0 && visibleOrders.every(o => selected.has(o.id))
  const toggleAll = () => setSelected(allVisibleSelected ? new Set() : new Set(visibleOrders.map(o => o.id)))

  const assign = async (agentId) => {
    if (selected.size === 0) return
    setAssigning(true)
    try {
      const n = await rpc('admin_assign_orders', { p_agent: agentId, p_orders: [...selected] })
      toast.success(agentId ? `${n} order${n === 1 ? '' : 's'} assigned to ${agentLabel(agentById[agentId])}` : `${n} order${n === 1 ? '' : 's'} taken back`)
      setSelected(new Set())
      await loadAll()
    } catch (err) {
      toast.error(err.message || 'Could not assign the orders')
    } finally {
      setAssigning(false)
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <h1 className="text-2xl font-bold text-gray-800">Delivery Agents</h1>
        <button onClick={loadAll} aria-label="Refresh" className="p-2 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100"><RefreshCw className="w-4 h-4" /></button>
        <button onClick={() => { setShowCreate(s => !s); setPassword(p => p || generatePassword()) }}
          className="ml-auto inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold px-4 py-2 rounded-xl">
          <Plus className="w-4 h-4" /> Add delivery agent
        </button>
      </div>

      {creds && <CredentialsCard creds={creds} shopName={shopName} onClose={() => setCreds(null)} />}

      {showCreate && (
        <form onSubmit={createAgent} className="mb-6 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end">
          <div>
            <label htmlFor="new-agent-id" className="block text-xs font-medium text-gray-600 mb-1">User ID</label>
            <input id="new-agent-id" value={loginId} onChange={e => setLoginId(e.target.value)} required minLength={3} maxLength={30}
              autoCapitalize="none" autoComplete="off" spellCheck={false} placeholder="e.g. ravi01 (letters, numbers . _ -)" className={inputClass} />
          </div>
          <div>
            <label htmlFor="new-agent-pw" className="block text-xs font-medium text-gray-600 mb-1">Password</label>
            <div className="flex gap-2">
              <input id="new-agent-pw" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} maxLength={72} autoComplete="off" className={inputClass} />
              <button type="button" onClick={() => setPassword(generatePassword())} aria-label="Generate password" title="Generate a password"
                className="shrink-0 border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 px-3 rounded-xl"><Wand2 className="w-4 h-4" /></button>
            </div>
          </div>
          <button type="submit" disabled={creating} className="bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-semibold px-5 py-2.5 rounded-xl inline-flex items-center justify-center gap-2">
            {creating && <Loader2 className="w-4 h-4 animate-spin" />} Create agent
          </button>
        </form>
      )}

      {loadError && <div role="alert" className="mb-4 bg-red-50 text-red-600 text-sm px-3 py-2 rounded-lg border border-red-200">
        {loadError}. If this says a function does not exist, run supabase-migration-delivery.sql in Supabase first.
      </div>}

      {/* ── Assign orders ── */}
      <section aria-labelledby="assign-title" className="mb-8">
        <div className="flex items-center gap-3 mb-3 flex-wrap">
          <h2 id="assign-title" className="text-lg font-bold text-gray-800">Orders ready for delivery ({orders.length})</h2>
          <label className="ml-auto inline-flex items-center gap-2 text-sm text-gray-600">
            <input type="checkbox" checked={onlyFree} onChange={e => setOnlyFree(e.target.checked)} className="w-4 h-4 accent-amber-600" /> Not assigned yet
          </label>
        </div>

        {orders.length === 0 ? (
          <div className="text-center py-8 bg-white rounded-2xl border border-gray-100 text-sm text-gray-500">
            No confirmed orders waiting. Confirm an order on the Orders page, then assign it here.
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 p-3 border-b bg-gray-50">
              <label className="inline-flex items-center gap-2 text-sm text-gray-700 mr-2">
                <input type="checkbox" checked={allVisibleSelected} onChange={toggleAll} className="w-4 h-4 accent-amber-600" /> Select all
              </label>
              <span className="text-sm text-gray-500">{selected.size} selected</span>
              <select aria-label="Delivery agent" value={target} onChange={e => setTarget(e.target.value)}
                className="ml-auto text-sm border border-gray-200 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-amber-400">
                <option value="">Choose agent...</option>
                {activeAgents.map(a => <option key={a.id} value={a.id}>{agentLabel(a)} ({a.login_id})</option>)}
              </select>
              <button onClick={() => assign(target)} disabled={assigning || !target || selected.size === 0}
                className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white text-sm font-semibold px-3 py-1.5 rounded-lg">
                <UserCheck className="w-4 h-4" /> Assign
              </button>
              <button onClick={() => assign(null)} disabled={assigning || selected.size === 0}
                className="border border-gray-300 hover:bg-white disabled:opacity-40 text-gray-700 text-sm font-semibold px-3 py-1.5 rounded-lg">
                Take back
              </button>
            </div>
            <ul className="divide-y divide-gray-100">
              {visibleOrders.map(o => {
                const who = agentById[o.delivery_agent_id]
                return (
                  <li key={o.id}>
                    <label className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 cursor-pointer hover:bg-gray-50">
                      <input type="checkbox" checked={selected.has(o.id)} onChange={() => toggleOrder(o.id)} aria-label={`Select order ${shortId(o.id)}`} className="w-4 h-4 accent-amber-600" />
                      <span className="font-mono text-xs text-gray-400">#{shortId(o.id)}</span>
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${STATUS_COLORS[o.status]}`}>{o.status}</span>
                      <span className="text-sm font-medium text-gray-800">{o.customer_name}</span>
                      <span className="text-xs text-gray-400">{o.city} - {o.pincode}</span>
                      <span className="ml-auto text-sm font-medium text-gray-700">₹{Number(o.total).toFixed(2)}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${who ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-500'}`}>
                        {who ? `→ ${agentLabel(who)}` : 'Not assigned'}
                      </span>
                    </label>
                  </li>
                )
              })}
              {visibleOrders.length === 0 && <li className="p-4 text-sm text-gray-500 text-center">Every order here is already assigned.</li>}
            </ul>
          </div>
        )}
      </section>

      {/* ── Agents ── */}
      <section aria-labelledby="agents-title">
        <h2 id="agents-title" className="text-lg font-bold text-gray-800 mb-3">Your delivery agents ({(agents || []).length})</h2>
        {agents === null ? (
          <div className="text-center py-10 text-gray-400">Loading...</div>
        ) : agents.length === 0 ? (
          <div className="text-center py-10 bg-white rounded-2xl border border-gray-100">
            <span className="text-4xl">🛵</span>
            <p className="text-gray-500 mt-3 text-sm">No delivery agents yet.</p>
            <p className="text-gray-400 text-xs mt-1">Add one, then give him the User ID and password. He logs in from the “Delivery Login” link at the bottom of the website.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {agents.map(a => <AgentCard key={a.id} agent={a} refreshKey={refreshKey} onChanged={loadAll} onCredentials={setCreds} />)}
          </div>
        )}
      </section>
    </div>
  )
}
