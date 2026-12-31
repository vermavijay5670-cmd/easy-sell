import { describe, it, expect } from 'vitest'
import { cleanImageUrl, cleanCategory, MAX_IMAGE_URL } from '../lib/categories'

describe('category picture address', () => {
  it('accepts a normal https address and trims it', () => {
    expect(cleanImageUrl('https://x.supabase.co/storage/v1/object/public/product-images/categories/a.jpg')).toContain('categories/a.jpg')
    expect(cleanImageUrl('  https://files.test/a.jpg  ')).toBe('https://files.test/a.jpg')
  })
  it('rejects everything else', () => {
    for (const bad of ['http://files.test/a.jpg', 'javascript:alert(1)', 'data:image/png;base64,AAAA', '//files.test/a.jpg', 'https://', 'https://has space.test/a.jpg', '', '   ', null, undefined, 42, {}]) {
      expect(cleanImageUrl(bad)).toBe('')
    }
    expect(cleanImageUrl('https://files.test/' + 'a'.repeat(MAX_IMAGE_URL))).toBe('')
  })
  it('keeps the category as it is, with a picture only when it has a good one', () => {
    expect(cleanCategory({ id: 'v', name: 'V', icon: 'x', image: 'https://files.test/a.jpg' })).toEqual({ id: 'v', name: 'V', icon: 'x', image: 'https://files.test/a.jpg' })
    expect(cleanCategory({ id: 'v', name: 'V', icon: 'x', image: 'http://bad' })).toEqual({ id: 'v', name: 'V', icon: 'x' })
    expect(cleanCategory({ id: 'v', name: 'V', icon: 'x', image: '' })).toEqual({ id: 'v', name: 'V', icon: 'x' })
    expect(cleanCategory({ id: 'v', name: 'V', icon: 'x' })).toEqual({ id: 'v', name: 'V', icon: 'x' })
    expect(cleanCategory(null)).toEqual({})
  })
})
