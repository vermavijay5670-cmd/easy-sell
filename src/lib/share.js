// Shares the shop's link: the phone's own share sheet (WhatsApp, Messages, Facebook ...) where there is one,
// otherwise the link is copied so the customer can paste it anywhere.
// Returns 'shared' | 'cancelled' | 'copied' | 'failed'.
export async function shareApp({ title, text, url }) {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url })
      return 'shared'
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled' // the customer closed the share sheet
      // anything else: fall through and copy the link instead
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    return 'copied'
  } catch { /* an older browser, or the page is not secure: try the old way below */ }
  try {
    const box = document.createElement('textarea')
    box.value = url
    box.setAttribute('readonly', '')
    box.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    document.body.appendChild(box)
    box.select()
    const ok = document.execCommand('copy')
    box.remove()
    return ok ? 'copied' : 'failed'
  } catch {
    return 'failed'
  }
}
