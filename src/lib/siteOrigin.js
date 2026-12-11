// The address search engines should use for this shop.
// When VITE_SITE_URL is set, every canonical link, link preview and structured-data address points to it,
// so a second domain or the *.vercel.app address is not indexed as a copy of the shop.
// Without it, the address the page was opened on is used.
export function siteOrigin() {
  const fixed = String(import.meta.env.VITE_SITE_URL || '').trim().replace(/\/+$/, '')
  return /^https?:\/\//i.test(fixed) ? fixed : window.location.origin
}
