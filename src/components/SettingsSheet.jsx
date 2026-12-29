import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ChevronRight, ChevronLeft, X, Package, Heart, Truck, MapPin, CreditCard, LifeBuoy, Info, LogOut, Mail, Phone, Banknote, Share2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { useCustomerAuth } from '../context/CustomerAuthContext'
import { useSettings } from '../context/SettingsContext'
import { useLang } from '../context/LanguageContext'
import { InstagramIcon, FacebookIcon, WhatsAppIcon } from './BrandIcons'
import { socialUrl, whatsappUrl, telUrl, mailUrl } from '../lib/contactLinks'
import { shareApp } from '../lib/share'
import { siteOrigin } from '../lib/siteOrigin'

// The popup that opens from the Settings tab of the bottom bar: profile, shortcuts, help and about.
const iconBox = 'w-9 h-9 shrink-0 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center [&_svg]:w-[18px] [&_svg]:h-[18px]'
const rowClass = 'w-full flex items-center gap-4 px-4 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-left transition-colors'

function Row({ icon, label, hint, to, href, onClick, state }) {
  const body = (
    <>
      <span className={iconBox}>{icon}</span>
      <span className="flex-1 min-w-0">
        <span className="block font-medium text-slate-100">{label}</span>
        {hint && <span className="block text-xs text-slate-400 truncate">{hint}</span>}
      </span>
      <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
    </>
  )
  if (to) return <Link to={to} state={state} onClick={onClick} className={rowClass}>{body}</Link>
  if (href) return <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className={rowClass}>{body}</a>
  return <button type="button" onClick={onClick} className={rowClass}>{body}</button>
}

export default function SettingsSheet({ open, onClose }) {
  const { t } = useLang()
  const { customer, signOut } = useCustomerAuth()
  const { settings, shopName } = useSettings()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [view, setView] = useState('menu') // 'menu' | 'payment' | 'support' | 'about'

  // back to the menu whenever the sheet closes (state adjusted while rendering, no effect needed)
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) { setWasOpen(open); if (!open) setView('menu') }

  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = previous }
  }, [open, onClose])

  if (!open) return null

  const name = customer?.user_metadata?.full_name || customer?.email?.split('@')[0] || ''
  const title = { menu: t('Settings'), payment: t('Payment Methods'), support: t('Help & Support'), about: t('About {shop}', { shop: shopName }) }[view]

  // send the shop's link to family and friends
  const share = async () => {
    const result = await shareApp({
      title: shopName,
      text: t('Order fresh groceries and daily needs online from {shop}. Pay on delivery.', { shop: shopName }),
      url: siteOrigin(),
    })
    if (result === 'copied') toast.success(t('Link copied. Paste it in WhatsApp or anywhere to share.'))
    else if (result === 'failed') toast.error(t('Could not share. Please copy the address from your browser.'))
  }

  const contacts = [
    { key: 'email', href: mailUrl(settings.email), label: t('Email us'), hint: settings.email, icon: <Mail /> },
    { key: 'phone', href: telUrl(settings.phone), label: t('Call us'), hint: settings.phone, icon: <Phone /> },
    { key: 'whatsapp', href: whatsappUrl(settings.whatsapp), label: 'WhatsApp', hint: settings.whatsapp, icon: <WhatsAppIcon /> },
    { key: 'instagram', href: socialUrl(settings.instagram, 'https://instagram.com/'), label: 'Instagram', hint: settings.instagram, icon: <InstagramIcon /> },
    { key: 'facebook', href: socialUrl(settings.facebook, 'https://facebook.com/'), label: 'Facebook', hint: settings.facebook, icon: <FacebookIcon /> },
  ].filter(c => c.href)

  return (
    <>
      <div className="fixed inset-0 z-[35] bg-black/55" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed inset-x-0 z-[36] mx-auto w-full max-w-lg"
        style={{ bottom: 'calc(68px + env(safe-area-inset-bottom))' }}
      >
        <div className="bg-slate-950 text-white rounded-t-3xl border-t border-x border-slate-800 shadow-2xl max-h-[min(78dvh,40rem)] overflow-y-auto pb-10">
          <div className="sticky top-0 bg-slate-950 z-10 px-4 pt-3 pb-2">
            <div className="mx-auto w-10 h-1 rounded-full bg-slate-700 mb-3" aria-hidden="true" />
            <div className="flex items-center gap-2">
              {view !== 'menu' && (
                <button type="button" onClick={() => setView('menu')} aria-label={t('Back')} className="p-1.5 -ml-1.5 rounded-full hover:bg-white/10"><ChevronLeft className="w-5 h-5" /></button>
              )}
              <h2 className="flex-1 text-lg font-bold truncate">{title}</h2>
              <button type="button" onClick={onClose} aria-label={t('Close')} className="p-1.5 -mr-1.5 rounded-full hover:bg-white/10"><X className="w-5 h-5" /></button>
            </div>
          </div>

          <div className="px-4 space-y-2.5">
            {view === 'menu' && (
              <>
                {customer ? (
                  <Link to="/account" onClick={onClose} className="flex items-center gap-4 p-4 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-800">
                    <span className="w-12 h-12 rounded-full bg-amber-500 text-slate-950 text-lg font-bold flex items-center justify-center shrink-0">{(name || '?')[0].toUpperCase()}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-semibold truncate">{name}</span>
                      <span className="block text-xs text-slate-400 truncate">{customer.email}</span>
                    </span>
                    <ChevronRight className="w-5 h-5 text-slate-500 shrink-0" />
                  </Link>
                ) : (
                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
                    <p className="text-sm text-slate-300">{t('Welcome! Log in to see your orders and save your details.')}</p>
                    <div className="flex gap-2 mt-3">
                      <Link to="/login" state={{ from: pathname }} onClick={onClose} className="flex-1 text-center bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-2.5 rounded-xl">{t('Login')}</Link>
                      <Link to="/login" state={{ from: pathname, tab: 'signup' }} onClick={onClose} className="flex-1 text-center border border-amber-500 text-amber-400 font-bold py-2.5 rounded-xl hover:bg-amber-500/10">{t('Sign Up')}</Link>
                    </div>
                  </div>
                )}

                <Row icon={<Package />} label={t('My Orders')} to="/my-orders" onClick={onClose} />
                <Row icon={<Heart />} label={t('My Favourites')} to="/favourites" onClick={onClose} />
                <Row icon={<Truck />} label={t('Track Order')} to="/track" onClick={onClose} />
                <Row icon={<MapPin />} label={t('Delivery Addresses')} to="/account" state={{ from: '/account' }} onClick={onClose} />
                <Row icon={<CreditCard />} label={t('Payment Methods')} onClick={() => setView('payment')} />
                <Row icon={<LifeBuoy />} label={t('Help & Support')} onClick={() => setView('support')} />
                <Row icon={<Info />} label={t('About Us')} onClick={() => setView('about')} />
                <Row icon={<Share2 />} label={t('Share {shop}', { shop: shopName })} hint={t('Send the link to family and friends')} onClick={share} />
                {customer && (
                  <Row icon={<LogOut />} label={t('Logout')} onClick={async () => { await signOut(); onClose(); navigate('/products') }} />
                )}
              </>
            )}

            {view === 'payment' && (
              <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-start gap-4">
                <span className={iconBox}><Banknote /></span>
                <div>
                  <p className="font-semibold">{t('Cash on Delivery')}</p>
                  <p className="text-sm text-slate-400 mt-1">{t('Cash on Delivery is the only payment method for now. Pay in cash when your order is delivered.')}</p>
                </div>
              </div>
            )}

            {view === 'support' && (
              <>
                <p className="text-sm text-slate-400 pb-1">{t('Need help with an order or a product? Reach us here.')}</p>
                {contacts.length > 0
                  ? contacts.map(c => <Row key={c.key} icon={c.icon} label={c.label} hint={c.hint} href={c.href} />)
                  : <p className="p-4 rounded-2xl bg-slate-900 text-sm text-slate-400">{t('We have not added contact details yet. Please check back soon.')}</p>}
              </>
            )}

            {view === 'about' && (
              <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
                <p className="font-bold text-lg">{shopName}</p>
                {settings.tagline && <p className="text-sm text-slate-300 leading-relaxed">{t(settings.tagline)}</p>}
                {settings.address && (
                  <p className="text-sm text-slate-400 flex gap-2"><MapPin className="w-4 h-4 mt-0.5 shrink-0 text-amber-400" /><span className="whitespace-pre-line">{settings.address}</span></p>
                )}
                {settings.phone && (
                  <p className="text-sm text-slate-400 flex gap-2"><Phone className="w-4 h-4 mt-0.5 shrink-0 text-amber-400" /><span>{settings.phone}</span></p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
