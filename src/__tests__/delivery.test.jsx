import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, cleanup, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

// a tiny stand-in for the database: agents, orders and the delivery functions
const db = vi.hoisted(() => ({ rpc: null, orders: [], storage: {} }))
vi.mock('../lib/supabase', () => {
  const builder = () => {
    const b = { select: () => b, in: () => b, eq: () => b, order: () => b, limit: () => b, then: (res) => res({ data: db.orders, error: null }) }
    return b
  }
  const bucket = () => ({
    upload: (...a) => db.storage.upload(...a), createSignedUrls: (...a) => db.storage.createSignedUrls(...a),
    createSignedUrl: (...a) => db.storage.createSignedUrl(...a), remove: (...a) => db.storage.remove(...a), list: (...a) => db.storage.list(...a),
  })
  return { supabaseConfigured: true, supabase: { rpc: (...a) => db.rpc(...a), from: () => builder(), storage: { from: () => bucket() } } }
})
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }))
vi.mock('../lib/useSeo', () => ({ useSeo: () => {} }))
// jsdom has no canvas, so "shrink the photo" is replaced by a fixed tiny JPEG
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
vi.mock('../lib/delivery', async (importOriginal) => ({ ...(await importOriginal()), fileToJpegDataUrl: vi.fn(async () => 'data:image/jpeg;base64,/9j/4AAQSkZJRg==') }))
vi.mock('../context/SettingsContext', () => ({ useSettings: () => ({ shopName: 'Test Shop', settings: {} }) }))

import { DeliveryAuthProvider } from '../context/DeliveryAuthContext'
import DeliveryLogin from '../pages/Delivery/DeliveryLogin'
import DeliveryHome from '../pages/Delivery/DeliveryHome'
import AdminDelivery from '../pages/Admin/AdminDelivery'
import Footer from '../components/Footer'
import { LanguageProvider } from '../context/LanguageContext'
import { generatePassword, isValidAadhaar, formatAadhaar, cleanAadhaar, maskAadhaar, lastFour, dataUrlToBlob } from '../lib/delivery'

const profileOf = (over = {}) => ({ id: 'a1', login_id: 'ravi01', name: null, phone: null, address: null, vehicle: null, profile_done: false, delivered_count: 0, active_count: 0, ...over })
const order = (over = {}) => ({
  id: 'abcdef12-0000-0000-0000-000000000001', status: 'confirmed', customer_name: 'Meena Devi', phone: '9876500001',
  address: '12 Gandhi Road', city: 'Patna', pincode: '800001', landmark: 'Near temple', notes: null,
  items: [{ name: 'Round plate', quantity: 2, price: 100 }], total: 200, created_at: '2026-12-10T10:00:00Z', assigned_at: '2026-12-11T10:00:00Z', delivered_at: null, ...over,
})

const renderAgentApp = (path) => render(
  <MemoryRouter initialEntries={[path]}>
    <DeliveryAuthProvider>
      <Routes>
        <Route path="/delivery" element={<DeliveryLogin />} />
        <Route path="/delivery/home" element={<DeliveryHome />} />
      </Routes>
    </DeliveryAuthProvider>
  </MemoryRouter>
)

const TICKET = 'f'.repeat(32)
beforeEach(() => {
  localStorage.clear(); db.orders = []
  // the private photo bucket: every call succeeds unless a test says otherwise
  db.storage = {
    upload: vi.fn(async () => ({ data: {}, error: null })),
    createSignedUrls: vi.fn(async (paths) => ({ data: paths.map(path => ({ path, signedUrl: `https://files.test/${path}?token=abc` })), error: null })),
    createSignedUrl: vi.fn(async (path) => ({ data: { signedUrl: `https://files.test/${path}?download=1` }, error: null })),
    remove: vi.fn(async () => ({ data: [], error: null })),
    list: vi.fn(async () => ({ data: [], error: null })),
  }
})
afterEach(() => cleanup())

describe('delivery login', () => {
  it('shows the error for a wrong password and stays on the login page', async () => {
    db.rpc = vi.fn(async () => ({ data: { error: 'Wrong User ID or password' }, error: null }))
    const user = userEvent.setup()
    await act(async () => { renderAgentApp('/delivery') })
    await user.type(screen.getByLabelText('User ID'), 'ravi01')
    await user.type(screen.getByLabelText('Password'), 'nope')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Wrong User ID or password')
    expect(localStorage.getItem('delivery_session')).toBeNull()
  })

  it('a new agent logs in, fills the profile once, then sees his orders and can finish a delivery', async () => {
    let profile = profileOf()
    let current = order({ status: 'dispatched' })
    db.orders = [current]
    db.rpc = vi.fn(async (fn, args) => {
      if (fn === 'delivery_login') return { data: { token: 't'.repeat(64), profile }, error: null }
      if (fn === 'delivery_me') return { data: profile, error: null }
      if (fn === 'delivery_kyc_ticket') return { data: { agent_id: 'a1', ticket: TICKET }, error: null }
      if (fn === 'delivery_save_profile') {
        profile = profileOf({ name: args.p_name, phone: args.p_phone.replace(/\D/g, '').slice(-10), address: args.p_address, vehicle: args.p_vehicle, profile_done: true, active_count: 1, aadhaar_last4: args.p_aadhaar_last4 })
        return { data: profile, error: null }
      }
      if (fn === 'delivery_my_orders') return { data: [current], error: null }
      if (fn === 'delivery_update_order') {
        current = { ...current, status: 'delivered', delivered_at: '2026-12-12T09:00:00Z' }
        profile = { ...profile, delivered_count: 1, active_count: 0 }
        return { data: { id: current.id, status: 'delivered' }, error: null }
      }
      return { data: null, error: null }
    })
    const user = userEvent.setup()
    await act(async () => { renderAgentApp('/delivery') })
    await user.type(screen.getByLabelText('User ID'), 'ravi01')
    await user.type(screen.getByLabelText('Password'), 'secret123')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    // first time: the profile form comes first, no orders yet
    expect(await screen.findByText(/fill in your details once/i)).toBeTruthy()
    expect(screen.queryByText('Meena Devi')).toBeNull()
    await user.type(screen.getByLabelText('Full name'), 'Ravi Kumar')
    await user.type(screen.getByLabelText('Mobile number'), '9876543210')
    await user.type(screen.getByLabelText('Home address'), 'Boring Road, Patna 800001')

    // the Aadhaar part is not optional: a wrong number, a missing photo or a missing tick stops the save
    await user.type(screen.getByLabelText('Aadhaar number'), '234567890125')
    expect((await screen.findByRole('alert')).textContent).toContain('does not look right')
    await user.click(screen.getByRole('button', { name: 'Save and continue' }))
    expect(db.rpc).not.toHaveBeenCalledWith('delivery_save_profile', expect.anything())
    await user.clear(screen.getByLabelText('Aadhaar number'))
    await user.type(screen.getByLabelText('Aadhaar number'), '234567890124')
    expect((screen.getByLabelText('Aadhaar number')).value).toBe('2345 6789 0124')
    await user.click(screen.getByRole('button', { name: 'Save and continue' }))
    expect(db.rpc).not.toHaveBeenCalledWith('delivery_save_profile', expect.anything()) // no photos yet
    const png = (n) => new File(['x'], n, { type: 'image/png' })
    await user.upload(screen.getByLabelText('Aadhaar card, front photo'), png('front.png'))
    await user.upload(screen.getByLabelText('Aadhaar card, back photo'), png('back.png'))
    expect(screen.getByAltText('Aadhaar card, front photo preview')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Save and continue' }))
    expect(db.rpc).not.toHaveBeenCalledWith('delivery_save_profile', expect.anything()) // consent not ticked
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Save and continue' }))
    expect(db.rpc).toHaveBeenCalledWith('delivery_save_profile', expect.objectContaining({
      p_name: 'Ravi Kumar', p_phone: '9876543210', p_aadhaar_last4: '0124',
      p_front: `a1/${TICKET}-front.jpg`, p_back: `a1/${TICKET}-back.jpg`, p_consent: true,
    }))
    // the photos went to the private bucket with a one-time ticket, and the full number never left the phone
    expect(db.storage.upload).toHaveBeenCalledTimes(2)
    expect(db.storage.upload).toHaveBeenCalledWith(`a1/${TICKET}-front.jpg`, expect.any(Blob), expect.objectContaining({ contentType: 'image/jpeg', upsert: false }))
    expect(db.storage.upload).toHaveBeenCalledWith(`a1/${TICKET}-back.jpg`, expect.any(Blob), expect.objectContaining({ contentType: 'image/jpeg', upsert: false }))
    const sent = JSON.stringify(db.rpc.mock.calls)
    expect(sent).not.toContain('234567890124')
    expect(sent).not.toContain('2345')
    expect(sent).not.toContain('base64')

    // now the orders show, with the cash to collect and the customer's address
    expect(await screen.findByText('Meena Devi')).toBeTruthy()
    expect(screen.getByText('₹200.00')).toBeTruthy()
    expect(screen.getByText(/12 Gandhi Road/)).toBeTruthy()
    expect(screen.getByTestId('delivered-count').textContent).toBe('0')

    // finishing a delivery needs a second tap so it can't be pressed by accident
    await user.click(screen.getByRole('button', { name: /Mark as delivered/ }))
    expect(db.rpc).not.toHaveBeenCalledWith('delivery_update_order', expect.anything())
    await user.click(screen.getByRole('button', { name: 'Yes, delivered' }))
    await waitFor(() => expect(db.rpc).toHaveBeenCalledWith('delivery_update_order', expect.objectContaining({ p_status: 'delivered' })))
    await waitFor(() => expect(screen.getByTestId('delivered-count').textContent).toBe('1'))
  })

  it('goes back to the login page when the saved session has expired', async () => {
    localStorage.setItem('delivery_session', 'old-token')
    db.rpc = vi.fn(async () => ({ data: null, error: { message: 'Session expired. Please log in again.' } }))
    await act(async () => { renderAgentApp('/delivery/home') })
    expect(await screen.findByRole('button', { name: 'Sign In' })).toBeTruthy()
    expect(localStorage.getItem('delivery_session')).toBeNull()
  })

  it('keeps the login and offers a retry when the shop cannot be reached', async () => {
    localStorage.setItem('delivery_session', 'good-token')
    db.rpc = vi.fn(async () => ({ data: null, error: { message: 'Failed to fetch' } }))
    await act(async () => { renderAgentApp('/delivery/home') })
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(localStorage.getItem('delivery_session')).toBe('good-token')
  })
})

describe('Aadhaar already on file', () => {
  it('shows only the last 4 digits and lets him edit the rest without sending the photos again', async () => {
    localStorage.setItem('delivery_session', 'tok')
    let profile = profileOf({ name: 'Ravi Kumar', phone: '9876543210', address: 'Boring Road, Patna', profile_done: true, aadhaar_last4: '0124' })
    db.rpc = vi.fn(async (fn, args) => {
      if (fn === 'delivery_me') return { data: profile, error: null }
      if (fn === 'delivery_my_orders') return { data: [], error: null }
      if (fn === 'delivery_save_profile') { profile = { ...profile, address: args.p_address }; return { data: profile, error: null } }
      return { data: null, error: null }
    })
    const user = userEvent.setup()
    await act(async () => { renderAgentApp('/delivery/home') })
    await user.click(await screen.findByRole('tab', { name: /My profile/ }))
    expect(screen.getByText('Aadhaar number: XXXX XXXX 0124')).toBeTruthy()
    expect(screen.queryByLabelText('Aadhaar number')).toBeNull()
    await user.clear(screen.getByLabelText('Home address'))
    await user.type(screen.getByLabelText('Home address'), 'New Colony, Patna')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(db.rpc).toHaveBeenCalledWith('delivery_save_profile', expect.objectContaining({ p_address: 'New Colony, Patna', p_aadhaar_last4: null, p_front: null, p_back: null, p_consent: false }))
    expect(db.rpc).not.toHaveBeenCalledWith('delivery_kyc_ticket', expect.anything()) // nothing to upload
    expect(db.storage.upload).not.toHaveBeenCalled()
  })
})

describe('Aadhaar privacy helpers', () => {
  it('only the last 4 digits are ever taken from the number', () => {
    expect(lastFour('2345 6789 0124')).toBe('0124')
    expect(lastFour('234567890124')).toBe('0124')
    expect(lastFour('')).toBe('')
  })
  it('turns a JPEG data URL into a file, and refuses anything else', async () => {
    const blob = dataUrlToBlob(PHOTO)
    expect(blob.type).toBe('image/jpeg')
    expect(blob.size).toBeGreaterThan(0)
    expect(() => dataUrlToBlob('data:text/html;base64,PHNjcmlwdD4=')).toThrow(/could not be used/)
    expect(() => dataUrlToBlob('')).toThrow()
  })
})

describe('Aadhaar number checks', () => {
  it('accepts a valid number, and rejects a mistyped digit or a number starting with 0 or 1', () => {
    expect(isValidAadhaar('234567890124')).toBe(true)
    expect(isValidAadhaar('2345 6789 0124')).toBe(true)
    expect(isValidAadhaar('234567890125')).toBe(false)
    expect(isValidAadhaar('123456789012')).toBe(false)
    expect(isValidAadhaar('23456789012')).toBe(false)
  })
  it('formats while typing and masks all but the last 4 digits', () => {
    expect(formatAadhaar('2345678')).toBe('2345 678')
    expect(cleanAadhaar('2345 6789 0124 99')).toBe('234567890124')
    expect(maskAadhaar('0124')).toBe('XXXX XXXX 0124')
  })
})

describe('admin: delivery agents', () => {
  const agents = [
    { id: 'a1', login_id: 'ravi01', name: 'Ravi Kumar', phone: '9876543210', address: 'Boring Road, Patna', vehicle: 'BR01 AB 1234', active: true, profile_done: true, aadhaar_last4: '0124', created_at: '2026-12-01T00:00:00Z', last_login_at: '2026-12-11T08:00:00Z', delivered_count: 12, active_count: 2 },
    { id: 'a2', login_id: 'sunil', name: null, phone: null, address: null, vehicle: null, active: true, profile_done: false, created_at: '2026-12-10T00:00:00Z', last_login_at: null, delivered_count: 0, active_count: 0 },
  ]
  const open = async () => { await act(async () => { render(<MemoryRouter><AdminDelivery /></MemoryRouter>) }) }

  it('shows each agent\'s details and delivery record', async () => {
    db.rpc = vi.fn(async () => ({ data: agents, error: null }))
    await open()
    expect(await screen.findByText('Ravi Kumar')).toBeTruthy()
    expect(screen.getByText('Boring Road, Patna')).toBeTruthy()
    expect(screen.getByText('BR01 AB 1234')).toBeTruthy()
    expect(screen.getByLabelText('ravi01 deliveries done').textContent).toBe('12')
    expect(screen.getByLabelText('ravi01 orders to deliver').textContent).toBe('2')
    expect(screen.getByText('Profile not filled yet')).toBeTruthy()
  })

  const kycFor = (over = {}) => ({
    aadhaar_last4: '0124', front_path: `a1/${TICKET}-front.jpg`, back_path: `a1/${TICKET}-back.jpg`, front_image: null, back_image: null,
    extra_files: [], updated_at: '2026-12-11T08:00:00Z', ...over,
  })

  it('shows Aadhaar as last 4 digits; the photos open only on request through short-lived links, and can be erased', async () => {
    db.storage.list = vi.fn(async () => ({ data: [{ name: `${TICKET}-front.jpg` }, { name: `${TICKET}-back.jpg` }], error: null }))
    db.rpc = vi.fn(async (fn) => {
      if (fn === 'admin_get_delivery_kyc') return { data: kycFor(), error: null }
      return { data: agents, error: null }
    })
    const user = userEvent.setup()
    await open()
    expect(await screen.findByText(/XXXX XXXX 0124/)).toBeTruthy()
    expect(db.rpc).not.toHaveBeenCalledWith('admin_get_delivery_kyc', expect.anything())
    expect(db.storage.createSignedUrls).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /View Aadhaar/ }))
    // no full number anywhere; the photos come from the private bucket through links that expire
    expect(await screen.findByText(/the full number is not stored/i)).toBeTruthy()
    expect(screen.getByAltText('Aadhaar front of ravi01').getAttribute('src')).toBe(`https://files.test/a1/${TICKET}-front.jpg?token=abc`)
    expect(screen.getByAltText('Aadhaar back of ravi01').getAttribute('src')).toBe(`https://files.test/a1/${TICKET}-back.jpg?token=abc`)
    expect(db.storage.createSignedUrls).toHaveBeenCalledWith([`a1/${TICKET}-front.jpg`, `a1/${TICKET}-back.jpg`], 60)
    expect(screen.queryByText(/Move photos to private storage/)).toBeNull() // nothing old to move
    // a download asks for a fresh link
    await user.click(screen.getAllByRole('button', { name: /Download/ })[0])
    await waitFor(() => expect(db.storage.createSignedUrl).toHaveBeenCalledWith(`a1/${TICKET}-front.jpg`, 60, { download: 'aadhaar-ravi01-front.jpg' }))
    // erasing deletes the files first, then the record
    await user.click(screen.getByRole('button', { name: 'Erase Aadhaar details' }))
    expect(db.rpc).not.toHaveBeenCalledWith('admin_delete_delivery_kyc', expect.anything())
    await user.click(screen.getByRole('button', { name: 'Yes, erase' }))
    await waitFor(() => expect(db.rpc).toHaveBeenCalledWith('admin_delete_delivery_kyc', { p_agent: 'a1' }))
    expect(db.storage.list).toHaveBeenCalledWith('a1', expect.anything())
    expect(db.storage.remove).toHaveBeenCalledWith([`a1/${TICKET}-front.jpg`, `a1/${TICKET}-back.jpg`])
    const removedAt = db.storage.remove.mock.invocationCallOrder[0]
    const erasedAt = db.rpc.mock.calls.findIndex(c => c[0] === 'admin_delete_delivery_kyc')
    expect(removedAt).toBeLessThan(db.rpc.mock.invocationCallOrder[erasedAt])
    await waitFor(() => expect(screen.queryByAltText('Aadhaar front of ravi01')).toBeNull())
  })

  it('does not erase the record when the photo files could not be deleted', async () => {
    db.storage.list = vi.fn(async () => ({ data: [{ name: 'x-front.jpg' }], error: null }))
    db.storage.remove = vi.fn(async () => ({ data: null, error: new Error('storage is down') }))
    db.rpc = vi.fn(async (fn) => (fn === 'admin_get_delivery_kyc' ? { data: kycFor(), error: null } : { data: agents, error: null }))
    const user = userEvent.setup()
    await open()
    await user.click(await screen.findByRole('button', { name: /View Aadhaar/ }))
    await user.click(await screen.findByRole('button', { name: 'Erase Aadhaar details' }))
    await user.click(screen.getByRole('button', { name: 'Yes, erase' }))
    await waitFor(() => expect(db.storage.remove).toHaveBeenCalled())
    expect(db.rpc).not.toHaveBeenCalledWith('admin_delete_delivery_kyc', expect.anything())
  })

  it('removes a leftover photo that was replaced earlier', async () => {
    db.rpc = vi.fn(async (fn) => (fn === 'admin_get_delivery_kyc' ? { data: kycFor({ extra_files: [`a1/${'e'.repeat(32)}-front.jpg`] }), error: null } : { data: agents, error: null }))
    const user = userEvent.setup()
    await open()
    await user.click(await screen.findByRole('button', { name: /View Aadhaar/ }))
    await waitFor(() => expect(db.storage.remove).toHaveBeenCalledWith([`a1/${'e'.repeat(32)}-front.jpg`]))
  })

  it('moves photos saved by the older version out of the database into private storage', async () => {
    let kyc = kycFor({ front_path: null, back_path: null, front_image: PHOTO, back_image: PHOTO })
    db.rpc = vi.fn(async (fn, args) => {
      if (fn === 'admin_get_delivery_kyc') return { data: kyc, error: null }
      if (fn === 'admin_set_delivery_kyc_paths') { kyc = kycFor({ front_path: args.p_front, back_path: args.p_back }); return { data: null, error: null } }
      return { data: agents, error: null }
    })
    const user = userEvent.setup()
    await open()
    await user.click(await screen.findByRole('button', { name: /View Aadhaar/ }))
    expect(await screen.findByText(/still saved inside the database/i)).toBeTruthy()
    expect(screen.getByAltText('Aadhaar front of ravi01').getAttribute('src')).toBe(PHOTO)
    await user.click(screen.getByRole('button', { name: 'Move photos to private storage' }))
    await waitFor(() => expect(db.rpc).toHaveBeenCalledWith('admin_set_delivery_kyc_paths', { p_agent: 'a1', p_front: expect.stringMatching(/^a1\/[0-9a-f]{32}-front\.jpg$/), p_back: expect.stringMatching(/^a1\/[0-9a-f]{32}-back\.jpg$/) }))
    expect(db.storage.upload).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(screen.queryByText(/still saved inside the database/i)).toBeNull())
    expect(screen.getByAltText('Aadhaar front of ravi01').getAttribute('src')).toMatch(/^https:\/\/files\.test\/a1\//)
  })

  it('creates an agent and shows the User ID and password to hand over', async () => {
    db.rpc = vi.fn(async (fn) => fn === 'admin_create_delivery_agent' ? { data: { id: 'a3', login_id: 'newguy' }, error: null } : { data: agents, error: null })
    const user = userEvent.setup()
    await open()
    await user.click(await screen.findByRole('button', { name: /Add delivery agent/ }))
    await user.type(screen.getByLabelText('User ID'), 'NewGuy')
    await user.clear(screen.getByLabelText('Password'))
    await user.type(screen.getByLabelText('Password'), 'pass1234')
    await user.click(screen.getByRole('button', { name: 'Create agent' }))
    expect(db.rpc).toHaveBeenCalledWith('admin_create_delivery_agent', { p_login_id: 'NewGuy', p_password: 'pass1234' })
    const card = await screen.findByRole('status')
    expect(within(card).getByText('newguy')).toBeTruthy()
    expect(within(card).getByText('pass1234')).toBeTruthy()
  })

  it('assigns the selected orders to the chosen agent', async () => {
    db.orders = [
      { id: 'o1-aaaaaaaa', status: 'confirmed', customer_name: 'Meena Devi', city: 'Patna', pincode: '800001', total: 200, created_at: '2026-12-10T00:00:00Z', delivery_agent_id: null },
      { id: 'o2-bbbbbbbb', status: 'dispatched', customer_name: 'Raju Singh', city: 'Gaya', pincode: '823001', total: 450, created_at: '2026-12-10T01:00:00Z', delivery_agent_id: 'a1' },
    ]
    db.rpc = vi.fn(async (fn) => fn === 'admin_assign_orders' ? { data: 1, error: null } : { data: agents, error: null })
    const user = userEvent.setup()
    await open()
    expect(await screen.findByText('Meena Devi')).toBeTruthy()
    expect(screen.getByText('→ Ravi Kumar')).toBeTruthy() // Raju's order already belongs to Ravi
    const assignButton = screen.getByRole('button', { name: /^Assign$/ })
    expect(assignButton.disabled).toBe(true)
    await user.click(screen.getByLabelText('Select order O1-AAAAA'))
    await user.selectOptions(screen.getByLabelText('Delivery agent'), 'a1')
    await user.click(assignButton)
    expect(db.rpc).toHaveBeenCalledWith('admin_assign_orders', { p_agent: 'a1', p_orders: ['o1-aaaaaaaa'] })
  })
})

describe('website footer', () => {
  it('has a Delivery Login link at the bottom', () => {
    render(<LanguageProvider><MemoryRouter><Footer /></MemoryRouter></LanguageProvider>)
    expect(screen.getByRole('link', { name: /Delivery Login/ }).getAttribute('href')).toBe('/delivery')
  })
})

describe('generated passwords', () => {
  it('are 8 characters without look-alike letters, and differ each time', () => {
    const a = generatePassword(), b = generatePassword()
    expect(a).toMatch(/^[a-hj-km-np-zA-HJ-NP-Z2-9]{8}$/)
    expect(a).not.toBe(b)
  })
})
