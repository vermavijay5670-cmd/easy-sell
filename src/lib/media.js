// Turns the optional "video or photo link" of a product into something safe to show.
// Only http(s) links are accepted, and embedded players are rebuilt from the video id
// (never from the pasted address), so a pasted link can't inject anything into the page.

export const MAX_PHOTOS = 4
export const MAX_MEDIA_URL = 500

const YT_ID = /^[\w-]{11}$/
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|bmp)$/i
const VIDEO_EXT = /\.(mp4|webm|ogv|ogg|mov|m4v)$/i

export function parseUrl(value) {
  const raw = String(value || '').trim()
  if (!raw || raw.length > MAX_MEDIA_URL) return null
  try {
    const u = new URL(raw)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u : null
  } catch {
    return null
  }
}

export function isValidMediaUrl(value) {
  return parseUrl(value) !== null
}

// -> { kind: 'youtube' | 'vimeo' | 'video' | 'image' | 'link', url, embed? } or null
export function parseMedia(value) {
  const u = parseUrl(value)
  if (!u) return null
  const host = u.hostname.replace(/^(www|m)\./, '').toLowerCase()
  const parts = u.pathname.split('/').filter(Boolean)

  let yt = null
  if (host === 'youtu.be') yt = parts[0]
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') yt = u.searchParams.get('v')
    else if (['embed', 'shorts', 'live', 'v'].includes(parts[0])) yt = parts[1]
  }
  if (yt && YT_ID.test(yt)) {
    return { kind: 'youtube', url: u.href, embed: `https://www.youtube-nocookie.com/embed/${yt}`, thumb: `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` }
  }

  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = parts.find(p => /^\d+$/.test(p))
    if (id) return { kind: 'vimeo', url: u.href, embed: `https://player.vimeo.com/video/${id}` }
  }

  if (VIDEO_EXT.test(u.pathname)) return { kind: 'video', url: u.href }
  if (IMAGE_EXT.test(u.pathname)) return { kind: 'image', url: u.href }
  return { kind: 'link', url: u.href }
}

// the list of photo urls of a product, newest format first, old single `image` as fallback
export function photosOf(product) {
  const list = Array.isArray(product?.images) ? product.images.filter(x => typeof x === 'string' && x) : []
  if (list.length) return list.slice(0, MAX_PHOTOS)
  return product?.image ? [product.image] : []
}

// storage path of a file we uploaded, or null for outside links
export function storagePathOf(url, bucket) {
  const marker = `/${bucket}/`
  if (typeof url !== 'string' || !url.includes(marker)) return null
  return decodeURIComponent(url.split(marker)[1].split('?')[0])
}

// Everything the product page can show: the photos, then the optional video / photo link.
export function galleryItems(product) {
  const items = photosOf(product).map(url => ({ type: 'photo', url }))
  const media = parseMedia(product?.media_url)
  if (!media) return items
  if (media.kind === 'image') {
    if (!items.some(i => i.url === media.url)) items.push({ type: 'photo', url: media.url })
  } else {
    items.push({ type: media.kind, ...media })
  }
  return items
}
