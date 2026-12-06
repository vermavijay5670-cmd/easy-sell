// Turns what the admin typed in Shop Settings into links. Anything not filled in gives an empty string.
export const socialUrl = (value, base) => {
  const v = (value || '').trim()
  if (!v) return ''
  return /^https?:\/\//i.test(v) ? v : `${base}${v.replace(/^@/, '').replace(/^\//, '')}`
}

export const whatsappUrl = (value) => {
  const digits = String(value || '').replace(/\D/g, '')
  return digits ? `https://wa.me/${digits}` : ''
}

export const telUrl = (value) => {
  const v = String(value || '').replace(/[^\d+]/g, '')
  return v ? `tel:${v}` : ''
}

export const mailUrl = (value) => {
  const v = String(value || '').trim()
  return /^\S+@\S+\.\S+$/.test(v) ? `mailto:${v}` : ''
}
