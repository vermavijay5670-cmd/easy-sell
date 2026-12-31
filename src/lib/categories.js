// A category is { id, name, icon } and, when the admin added a picture, image: "https://...".
// Only a real https address is ever used as a picture, whatever is stored.
export const MAX_IMAGE_URL = 500

export const cleanImageUrl = (value) =>
  typeof value === 'string' && /^https:\/\/\S+$/.test(value.trim()) && value.trim().length <= MAX_IMAGE_URL ? value.trim() : ''

// the category as stored: no empty image key
export function cleanCategory(c) {
  const { image, ...rest } = c || {}
  const url = cleanImageUrl(image)
  return url ? { ...rest, image: url } : rest
}
