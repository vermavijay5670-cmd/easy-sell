import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import IntroSplash, { INTRO_MS, REDUCED_MS, FADE_MS } from '../components/IntroSplash'

const logo = () => document.querySelector('img[src="/logo-intro.svg"]')
const open = () => screen.queryByRole('dialog', { name: 'Easy-Sell' })
const tick = (ms) => act(() => { vi.advanceTimersByTime(ms) })
// the fade-out timer only exists once React has re-rendered, so move the clock in two steps, as real time does
const runOut = (ms) => { tick(ms); tick(FADE_MS) }

beforeEach(() => { sessionStorage.clear(); vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); document.body.style.overflow = '' })

describe('opening animation', () => {
  it('plays over the page, then fades out and disappears once the logo animation has finished', () => {
    render(<IntroSplash />)
    expect(open()).toBeTruthy()
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.load(logo())
    tick(INTRO_MS - 100)
    expect(open().className).toContain('opacity-100')
    tick(100)
    expect(open().className).toContain('opacity-0') // fading
    tick(FADE_MS)
    expect(open()).toBeNull()
    expect(document.body.style.overflow).toBe('')
  })

  it('counts the time from when the picture loads, not from when the page opens', () => {
    render(<IntroSplash />)
    tick(2000)
    fireEvent.load(logo())
    tick(INTRO_MS - 100)
    expect(open().className).toContain('opacity-100')
    tick(100)
    expect(open().className).toContain('opacity-0')
  })

  it('plays once per session', () => {
    const first = render(<IntroSplash />)
    fireEvent.load(logo()); runOut(INTRO_MS)
    expect(open()).toBeNull()
    first.unmount()
    render(<IntroSplash />) // e.g. the next visit to the site in the same tab
    expect(open()).toBeNull()
  })

  it('can be skipped by the button, by tapping, and by Escape', () => {
    for (const close of [
      () => fireEvent.click(screen.getByRole('button', { name: /Skip/ })),
      () => fireEvent.click(open()),
      () => fireEvent.keyDown(window, { key: 'Escape' }),
    ]) {
      sessionStorage.clear()
      const r = render(<IntroSplash />)
      close(); tick(FADE_MS)
      expect(open()).toBeNull()
      r.unmount()
    }
  })

  it('goes away at once if the logo cannot be loaded', () => {
    render(<IntroSplash />)
    fireEvent.error(logo()); tick(FADE_MS)
    expect(open()).toBeNull()
  })

  it('never stays forever, even if the logo neither loads nor fails', () => {
    render(<IntroSplash />)
    runOut(8000)
    expect(open()).toBeNull()
  })

  it('shows the finished logo only briefly when the phone asks for less motion', () => {
    vi.stubGlobal('matchMedia', (q) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }))
    render(<IntroSplash />)
    fireEvent.load(logo())
    runOut(REDUCED_MS)
    expect(open()).toBeNull()
  })
})
