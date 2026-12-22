import { useSettings } from '../context/SettingsContext'
import { Link } from 'react-router-dom'
import { Phone, Mail, MapPin, Truck } from 'lucide-react'
import { useLang } from '../context/LanguageContext'
import { InstagramIcon, FacebookIcon, WhatsAppIcon } from './BrandIcons'
import { socialUrl, whatsappUrl, telUrl } from '../lib/contactLinks'
import BrandMark from './BrandMark'

const YEAR = new Date().getFullYear()

export default function Footer() {
  const { t } = useLang()
  const { shopName, settings } = useSettings()

  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-700">
      {/* Top amber accent bar */}
      <div className="h-1 bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">

          {/* Brand */}
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5 mb-4">
              <BrandMark size={40} />
              <span className="text-white font-bold text-xl">{shopName}</span>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed mb-5 max-w-sm">
              {t(settings.tagline)}
            </p>
            {(() => {
              const links = [
                { href: socialUrl(settings.instagram, 'https://instagram.com/'), icon: <InstagramIcon />, label: 'Instagram' },
                { href: socialUrl(settings.facebook, 'https://facebook.com/'), icon: <FacebookIcon />, label: 'Facebook' },
                { href: whatsappUrl(settings.whatsapp), icon: <WhatsAppIcon />, label: 'WhatsApp' },
              ].filter(l => l.href)
              return links.length > 0 && (
                <div className="flex gap-3">
                  {links.map(l => (
                    <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" aria-label={l.label}
                      className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400 hover:text-amber-400 hover:border-amber-500 transition-colors">
                      {l.icon}
                    </a>
                  ))}
                </div>
              )
            })()}
          </div>

          {/* Contact */}
          <div>
            <h3 className="text-white font-semibold mb-5 text-sm uppercase tracking-wide">{t('Contact Us')}</h3>
            <ul className="space-y-3 text-sm">
              {settings.phone && (
                <li className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-amber-400 shrink-0" />
                  <a href={telUrl(settings.phone)} className="hover:text-amber-400 transition-colors">{settings.phone}</a>
                </li>
              )}
              {settings.email && (
                <li className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-amber-400 shrink-0" />
                  <a href={`mailto:${settings.email}`} className="hover:text-amber-400 transition-colors break-all">{settings.email}</a>
                </li>
              )}
              {settings.address && (
                <li className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span className="whitespace-pre-line text-slate-400">{settings.address}</span>
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="border-t border-slate-800 mt-12 pt-6 flex flex-col sm:flex-row justify-between items-center gap-2 text-xs text-slate-500">
          <span>{t('© {YEAR} {shopName}. All rights reserved.', { YEAR, shopName })}</span>
          <span className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
            <Link to="/terms" className="hover:text-amber-400 transition-colors">{t('Terms & Conditions')}</Link>
            <Link to="/delivery" className="inline-flex items-center gap-1.5 hover:text-amber-400 transition-colors">
              <Truck className="w-3.5 h-3.5" /> {t('Delivery Login')}
            </Link>
          </span>
          <span>{t('Fresh Groceries & Daily Needs')}</span>
        </div>
      </div>
    </footer>
  )
}
