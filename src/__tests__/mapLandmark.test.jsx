import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { composeLandmark, parseLandmark, pinUrl, pinLink, pinDirectionsLink, textRoom, MAX_LANDMARK } from '../lib/landmark'
import { placeLabel } from '../lib/geocode'
import { mapsUrl } from '../lib/delivery'

// ---------- stand-ins: the real map and the OpenStreetMap lookups are not used in tests
const lang = vi.hoisted(() => ({ t: (s) => s, lang: 'en' }))
vi.mock('../context/LanguageContext', () => ({ useLang: () => lang }))
const geo = vi.hoisted(() => ({ reverseGeocode: vi.fn(), searchPlaces: vi.fn() }))
vi.mock('../lib/geocode', async (orig) => ({ ...(await orig()), reverseGeocode: geo.reverseGeocode, searchPlaces: geo.searchPlaces }))
vi.mock('../components/LeafletMap', () => ({
  default: ({ view, pin, onPick }) => (
    <div data-testid="map" data-view={JSON.stringify(view)} data-pin={JSON.stringify(pin)}>
      <button type="button" onClick={() => onPick(25.6, 85.1)}>tap the map</button>
      <button type="button" onClick={() => onPick(25.7, 85.2)}>drag the pin</button>
    </div>
  ),
}))
vi.mock('../lib/supabase', () => ({ supabaseConfigured: true, supabase: {} }))
import LandmarkField from '../components/LandmarkField'
import MapPicker from '../components/MapPicker'

beforeEach(() => { vi.clearAllMocks(); geo.reverseGeocode.mockResolvedValue('Near Gandhi Chowk, Kankarbagh'); geo.searchPlaces.mockResolvedValue([]) })
afterEach(() => cleanup())

describe('landmark text and pin', () => {
  it('keeps text and pin together in one string and takes them apart again', () => {
    const v = composeLandmark('Near Gandhi Chowk', { lat: 25.6, lng: 85.1 })
    expect(v).toBe('Near Gandhi Chowk https://maps.google.com/?q=25.60000,85.10000')
    expect(parseLandmark(v)).toEqual({ text: 'Near Gandhi Chowk', pin: { lat: 25.6, lng: 85.1 } })
    expect(parseLandmark('Near the temple')).toEqual({ text: 'Near the temple', pin: null })
    expect(parseLandmark('')).toEqual({ text: '', pin: null })
    expect(parseLandmark(undefined)).toEqual({ text: '', pin: null })
    expect(composeLandmark('  Near   the temple ', null)).toBe('Near the temple')
    expect(composeLandmark('', { lat: 1, lng: 2 })).toBe(pinUrl({ lat: 1, lng: 2 }))
  })

  it('never goes over the 150 character limit and always keeps the pin', () => {
    const pin = { lat: 25.60935, lng: 85.13744 }
    const long = 'x'.repeat(400)
    const v = composeLandmark(long, pin)
    expect(v.length).toBeLessThanOrEqual(MAX_LANDMARK)
    expect(parseLandmark(v).pin).toEqual(pin)
    expect(composeLandmark(long, null).length).toBe(MAX_LANDMARK)
    expect(textRoom(pin)).toBe(MAX_LANDMARK - pinUrl(pin).length - 1)
  })

  it('only treats the exact map link made by the shop as a pin', () => {
    expect(parseLandmark('Near me https://evil.example/?q=25.6,85.1').pin).toBeNull()
    expect(parseLandmark('https://maps.google.com/?q=25.6,85.1&x=1').pin).toEqual({ lat: 25.6, lng: 85.1 }) // numbers only are used
    expect(parseLandmark('https://maps.google.com/?q=95.0,85.1').pin).toBeNull()   // not a place on earth
    expect(parseLandmark('https://maps.google.com/?q=25.0,185.1').pin).toBeNull()
    expect(parseLandmark('https://maps.google.com/?q=javascript:alert(1)').pin).toBeNull()
  })

  it('builds links for people from the two numbers only', () => {
    const pin = parseLandmark('Near X https://maps.google.com/?q=25.6,85.1&redirect=http://evil.example').pin
    expect(pinLink(pin)).toBe('https://www.google.com/maps/search/?api=1&query=25.60000,85.10000')
    expect(pinDirectionsLink(pin)).toBe('https://www.google.com/maps/dir/?api=1&destination=25.60000,85.10000')
  })

  it('gives the delivery agent directions to the exact pin, or to the address when there is none', () => {
    const base = { address: 'House 4, Main Road', city: 'Patna', pincode: '800001' }
    expect(mapsUrl({ ...base, landmark: 'Near temple https://maps.google.com/?q=25.60935,85.13744' })).toBe('https://www.google.com/maps/dir/?api=1&destination=25.60935,85.13744')
    const url = mapsUrl({ ...base, landmark: 'Near temple' })
    expect(url).toContain('maps/search')
    expect(decodeURIComponent(url)).toContain('House 4, Main Road, Near temple, Patna, 800001')
    expect(mapsUrl({ ...base, landmark: '' })).toContain('maps/search')
  })
})

describe('place names', () => {
  it('writes "Near <place>, <area>" from an OpenStreetMap result', () => {
    expect(placeLabel({ name: 'Gandhi Chowk', address: { road: 'Boring Road', suburb: 'Kankarbagh' } })).toBe('Near Gandhi Chowk, Kankarbagh')
    expect(placeLabel({ name: 'Boring Road', address: { road: 'Boring Road', neighbourhood: 'Sri Krishna Puri' } })).toBe('Near Boring Road, Sri Krishna Puri')
    expect(placeLabel({ display_name: 'Some Village, Block, District, Bihar, India', address: {} })).toBe('Near Some Village, Block')
    expect(placeLabel({})).toBe('')
    expect(placeLabel(null)).toBe('')
  })
})

describe('Landmark box with "Choose on map"', () => {
  function Form({ initial = '', hint = '' }) {
    const [value, setValue] = useState(initial)
    return (
      <>
        <LandmarkField id="lm" value={value} onChange={setValue} inputClass="x" hint={hint} placeholder="Near MG Road Metro (Optional)" />
        <output data-testid="stored">{value}</output>
      </>
    )
  }
  const stored = () => screen.getByTestId('stored').textContent

  it('works like a normal box when the map is not used', async () => {
    const user = userEvent.setup()
    render(<Form />)
    await user.type(screen.getByPlaceholderText(/Near MG Road/), 'Near the old temple')
    expect(stored()).toBe('Near the old temple')
    expect(screen.queryByText('Map pin saved')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('picks a spot on the map, fills the place name, and keeps the pin', async () => {
    const user = userEvent.setup()
    render(<Form hint="Patna 800001" />)
    await user.click(screen.getByRole('button', { name: /Choose on map/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Choose location on map' })
    expect(within(dialog).getByRole('button', { name: 'Confirm location' }).disabled).toBe(true) // nothing chosen yet
    await user.click(await within(dialog).findByRole('button', { name: 'tap the map' }))
    await waitFor(() => expect(within(dialog).getByLabelText(/Place name for the landmark/).value).toBe('Near Gandhi Chowk, Kankarbagh'), { timeout: 3000 })
    expect(geo.reverseGeocode).toHaveBeenCalledWith(25.6, 85.1)
    await user.click(within(dialog).getByRole('button', { name: 'Confirm location' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(stored()).toBe('Near Gandhi Chowk, Kankarbagh https://maps.google.com/?q=25.60000,85.10000')
    // the box shows only the text; the pin is a small line under it
    expect(screen.getByPlaceholderText(/Near MG Road/).value).toBe('Near Gandhi Chowk, Kankarbagh')
    expect(screen.getByText('Map pin saved')).toBeTruthy()
  })

  it('can still save the pin when the place name cannot be found', async () => {
    geo.reverseGeocode.mockRejectedValue(new Error('offline'))
    const user = userEvent.setup()
    render(<Form />)
    await user.click(screen.getByRole('button', { name: /Choose on map/ }))
    await user.click(await screen.findByRole('button', { name: 'tap the map' }))
    await waitFor(() => expect(screen.queryByText(/Finding the place name/)).toBeNull(), { timeout: 3000 })
    await user.click(screen.getByRole('button', { name: 'Confirm location' }))
    expect(stored()).toBe('https://maps.google.com/?q=25.60000,85.10000')
    expect(screen.getByText('Map pin saved')).toBeTruthy()
  })

  it('keeps editing the text without losing the pin, and the pin can be removed', async () => {
    const user = userEvent.setup()
    render(<Form initial="Near Gandhi Chowk https://maps.google.com/?q=25.60000,85.10000" />)
    const box = screen.getByPlaceholderText(/Near MG Road/)
    expect(box.value).toBe('Near Gandhi Chowk')
    await user.type(box, ' (blue gate)')
    expect(stored()).toBe('Near Gandhi Chowk (blue gate) https://maps.google.com/?q=25.60000,85.10000')
    await user.click(screen.getByRole('button', { name: /Remove/ }))
    expect(stored()).toBe('Near Gandhi Chowk (blue gate)')
    expect(screen.queryByText('Map pin saved')).toBeNull()
  })

  it('limits the typed text so text and pin together stay within 150 characters', () => {
    render(<Form initial="Near X https://maps.google.com/?q=25.60000,85.10000" />)
    const max = Number(screen.getByPlaceholderText(/Near MG Road/).getAttribute('maxlength'))
    expect(max).toBe(textRoom({ lat: 25.6, lng: 85.1 }))
    expect(max).toBeLessThan(MAX_LANDMARK)
  })

  it('opens on the existing pin so it can be changed', async () => {
    const user = userEvent.setup()
    render(<Form initial="Near Gandhi Chowk https://maps.google.com/?q=25.60000,85.10000" />)
    await user.click(screen.getByRole('button', { name: 'Change' }))
    const map = await screen.findByTestId('map')
    expect(JSON.parse(map.dataset.pin)).toEqual({ lat: 25.6, lng: 85.1 })
    expect(JSON.parse(map.dataset.view).zoom).toBeGreaterThan(14)
    await user.click(screen.getByRole('button', { name: 'drag the pin' })) // moved to another spot
    await waitFor(() => expect(geo.reverseGeocode).toHaveBeenCalledWith(25.7, 85.2), { timeout: 3000 })
    await user.click(screen.getByRole('button', { name: 'Confirm location' }))
    expect(stored()).toContain('?q=25.70000,85.20000')
  })
})

describe('map picker window', () => {
  const open = (props = {}) => render(<MapPicker initial={null} hint="" onSelect={vi.fn()} onClose={vi.fn()} {...props} />)

  it('closes with the Close button and with Esc', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    open({ onClose })
    await user.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('searches for a place, shows the matches, and jumps to the one picked', async () => {
    geo.searchPlaces.mockResolvedValue([{ lat: 25.5941, lng: 85.1376, title: 'Patna Junction, Patna, Bihar', label: 'Near Patna Junction, Patna' }])
    const onSelect = vi.fn()
    const user = userEvent.setup()
    open({ onSelect })
    await user.type(screen.getByLabelText('Search a place or area'), 'Patna Junction')
    await user.click(screen.getByRole('button', { name: /^Search$/ }))
    await user.click(await screen.findByRole('button', { name: 'Patna Junction, Patna, Bihar' }))
    const map = await screen.findByTestId('map')
    expect(JSON.parse(map.dataset.view)).toMatchObject({ lat: 25.5941, lng: 85.1376, zoom: 17 })
    expect(JSON.parse(map.dataset.pin)).toEqual({ lat: 25.5941, lng: 85.1376 })
    expect(screen.getByLabelText(/Place name for the landmark/).value).toBe('Near Patna Junction, Patna')
    await user.click(screen.getByRole('button', { name: 'Confirm location' }))
    expect(onSelect).toHaveBeenCalledWith({ lat: 25.5941, lng: 85.1376, label: 'Near Patna Junction, Patna' })
  })

  it('tells the customer when nothing was found or the search failed', async () => {
    const user = userEvent.setup()
    open()
    await user.type(screen.getByLabelText('Search a place or area'), 'zzzz')
    await user.click(screen.getByRole('button', { name: /^Search$/ }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/No place found/)
    geo.searchPlaces.mockRejectedValue(new Error('offline'))
    await user.click(screen.getByRole('button', { name: /^Search$/ }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Search failed/))
  })

  it('opens on the area typed in the form (city / pincode)', async () => {
    geo.searchPlaces.mockResolvedValue([{ lat: 25.6, lng: 85.1, title: 'Patna', label: 'Near Patna' }])
    open({ hint: 'Patna 800001' })
    await waitFor(() => expect(JSON.parse(screen.getByTestId('map').dataset.view)).toMatchObject({ lat: 25.6, lng: 85.1, zoom: 14 }))
    expect(JSON.parse(screen.getByTestId('map').dataset.pin)).toBeNull() // looking at the area is not choosing a spot
  })

  it('uses the customer\'s own location when they allow it, and explains when they do not', async () => {
    const user = userEvent.setup()
    const getCurrentPosition = vi.fn()
    Object.defineProperty(globalThis.navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true })
    open()
    getCurrentPosition.mockImplementationOnce((ok) => ok({ coords: { latitude: 25.61, longitude: 85.12 } }))
    await user.click(screen.getByRole('button', { name: /Use my current location/ }))
    await waitFor(() => expect(JSON.parse(screen.getByTestId('map').dataset.pin)).toEqual({ lat: 25.61, lng: 85.12 }))
    getCurrentPosition.mockImplementationOnce((_ok, fail) => fail({ code: 1 }))
    await user.click(screen.getByRole('button', { name: /Use my current location/ }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Could not get your location/)
  })
})
