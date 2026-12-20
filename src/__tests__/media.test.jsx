import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach } from 'vitest'
import { parseMedia, isValidMediaUrl, photosOf, storagePathOf } from '../lib/media'
import ProductGallery from '../components/ProductGallery'
import { galleryItems } from '../lib/media'

afterEach(cleanup)

describe('media links', () => {
  it('recognises YouTube links and rebuilds a safe embed address', () => {
    for (const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ', 'https://youtube.com/shorts/dQw4w9WgXcQ', 'https://m.youtube.com/embed/dQw4w9WgXcQ']) {
      const m = parseMedia(u)
      expect(m.kind).toBe('youtube')
      expect(m.embed).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
    }
  })
  it('recognises Vimeo, video files, images and other links', () => {
    expect(parseMedia('https://vimeo.com/76979871').embed).toBe('https://player.vimeo.com/video/76979871')
    expect(parseMedia('https://cdn.example.com/a/demo.MP4?x=1').kind).toBe('video')
    expect(parseMedia('https://cdn.example.com/plate.webp').kind).toBe('image')
    expect(parseMedia('https://drive.google.com/file/d/abc/view').kind).toBe('link')
  })
  it('rejects anything that is not an http(s) link', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'ftp://x.com/a.mp4', 'not a link', '', null, 'https://youtube.com/watch?v=<script>']) {
      expect(isValidMediaUrl(bad) && parseMedia(bad)?.kind === 'youtube').toBeFalsy()
    }
    expect(isValidMediaUrl('javascript:alert(1)')).toBe(false)
    expect(isValidMediaUrl('https://' + 'a'.repeat(600) + '.com')).toBe(false)
  })
  it('lists photos, falling back to the old single image', () => {
    expect(photosOf({ images: ['a', 'b'], image: 'a' })).toEqual(['a', 'b'])
    expect(photosOf({ images: [], image: 'x' })).toEqual(['x'])
    expect(photosOf({ images: ['1', '2', '3', '4', '5'] })).toHaveLength(4)
    expect(photosOf(null)).toEqual([])
  })
  it('finds the storage path of an uploaded file only', () => {
    expect(storagePathOf('https://x.supabase.co/storage/v1/object/public/product-images/products/a%20b.jpg?t=1', 'product-images')).toBe('products/a b.jpg')
    expect(storagePathOf('https://elsewhere.com/a.jpg', 'product-images')).toBeNull()
  })
})

describe('product gallery', () => {
  const product = { name: 'Plate', images: ['https://x/1.jpg', 'https://x/2.jpg', 'https://x/3.jpg'], media_url: 'https://youtu.be/dQw4w9WgXcQ' }

  it('puts the photos first and the video last', () => {
    expect(galleryItems(product).map(i => i.type)).toEqual(['photo', 'photo', 'photo', 'youtube'])
    expect(galleryItems({ name: 'P', images: ['https://x/1.jpg'], media_url: 'https://x/extra.png' }).map(i => i.type)).toEqual(['photo', 'photo'])
  })

  it('switches the big picture and plays the video in a safe embed', () => {
    render(<MemoryRouter><ProductGallery product={product} /></MemoryRouter>)
    expect(screen.getByAltText('Plate').getAttribute('src')).toBe('https://x/1.jpg')
    fireEvent.click(screen.getByRole('button', { name: 'Show photo 3 of 3' }))
    expect(screen.getByAltText('Plate').getAttribute('src')).toBe('https://x/3.jpg')
    fireEvent.click(screen.getByRole('button', { name: 'Show the video' }))
    const frame = document.querySelector('iframe')
    expect(frame.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
  })

  it('shows no thumbnails for a single photo', () => {
    render(<MemoryRouter><ProductGallery product={{ name: 'P', image: 'https://x/only.jpg' }} /></MemoryRouter>)
    expect(screen.queryByRole('group', { name: 'Product media' })).toBeNull()
  })
})
