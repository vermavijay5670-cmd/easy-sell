import { useEffect } from 'react'
import { useSettings } from '../context/SettingsContext'
import { useLang } from '../context/LanguageContext'
import { clip } from './seoShared'
import { siteOrigin } from './siteOrigin'

// Sets the page title, description, canonical link, robots, link-preview tags and structured data
// for the page that calls it. Every page calls this once, so no page keeps the previous page's tags.
//
//   title         page name; shown as "title | shop name"
//   absoluteTitle full title, used instead (home page)
//   description   plain text, cut to 160 characters
//   path          canonical path (default: the current one, without ?search or #hash)
//   image         absolute address of the preview picture (default: /og-image.png)
//   noindex       true for pages that must not appear in Google (cart, login, admin ...)
//   jsonLd        structured data object (product, organisation)

function setMeta(attr, key, value) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`)
  if (!value) { el?.remove(); return }
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', value)
}

function setCanonical(href) {
  let el = document.head.querySelector('link[rel="canonical"]')
  if (!href) { el?.remove(); return }
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', 'canonical')
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

export function useSeo({ title, absoluteTitle, description, path, image, type = 'website', noindex = false, jsonLd } = {}) {
  const ctx = useSettings()
  const { t } = useLang()
  const settings = ctx.settings || {}
  const shopName = ctx.shopName || settings.shop_name || ''
  const fallbackDescription = settings.hero_subtitle ? t(settings.hero_subtitle) : ''
  const jsonKey = jsonLd ? JSON.stringify(jsonLd) : ''

  useEffect(() => {
    const origin = siteOrigin()
    const pagePath = path ?? window.location.pathname
    const url = origin + pagePath
    const fullTitle = absoluteTitle || (title ? `${clip(t(title), 60)} | ${shopName}` : shopName)
    const desc = clip(description || fallbackDescription, 160)
    const img = image || `${origin}/og-image.png`

    document.title = fullTitle
    setMeta('name', 'description', desc)
    setCanonical(noindex ? '' : url)
    setMeta('name', 'robots', noindex ? 'noindex, nofollow' : '')
    setMeta('property', 'og:type', type)
    setMeta('property', 'og:site_name', shopName)
    setMeta('property', 'og:title', fullTitle)
    setMeta('property', 'og:description', desc)
    setMeta('property', 'og:url', url)
    setMeta('property', 'og:image', img)
    setMeta('name', 'twitter:card', 'summary_large_image')
    setMeta('name', 'twitter:title', fullTitle)
    setMeta('name', 'twitter:description', desc)
    setMeta('name', 'twitter:image', img)

    document.getElementById('seo-jsonld')?.remove()
    if (jsonKey) {
      const el = document.createElement('script')
      el.id = 'seo-jsonld'
      el.type = 'application/ld+json'
      el.textContent = jsonKey.replace(/</g, '\\u003c')
      document.head.appendChild(el)
    }

    return () => {
      document.getElementById('seo-jsonld')?.remove()
      setMeta('name', 'robots', '')
    }
  }, [title, absoluteTitle, description, path, image, type, noindex, jsonKey, shopName, fallbackDescription, t])
}
