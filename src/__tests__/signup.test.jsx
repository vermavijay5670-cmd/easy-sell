import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const auth = { customer: null, signIn: vi.fn(), signUp: vi.fn(), resendVerification: vi.fn(), resetPassword: vi.fn() }
vi.mock('../context/CustomerAuthContext', () => ({ useCustomerAuth: () => auth }))
vi.mock('../context/SettingsContext', () => ({ useSettings: () => ({ shopName: 'Test Shop', settings: {} }) }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('react-hot-toast', () => ({ default: toast }))
import CustomerLogin from '../pages/CustomerLogin'

const fill = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const openSignup = () => {
  render(<MemoryRouter><CustomerLogin /></MemoryRouter>)
  fireEvent.click(screen.getAllByRole('button', { name: 'Sign Up' })[0])
  fill('Full Name', 'Ramesh Kumar'); fill('Email Address', 'ramesh@example.com')
  fill('Password', 'secret123'); fill('Confirm Password', 'secret123')
}
const submitSignup = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Create Account' })) })

beforeEach(() => { Object.values(auth).forEach(f => typeof f?.mockReset === 'function' && f.mockReset()); toast.success.mockReset(); toast.error.mockReset() })
afterEach(cleanup)

describe('signup with e-mail verification', () => {
  it('asks the customer to check their e-mail instead of logging them in', async () => {
    auth.signUp.mockResolvedValue({ session: null, user: { identities: [{}] } })
    openSignup(); await submitSignup()
    expect(await screen.findByText('Check your email')).toBeTruthy()
    expect(screen.getByText(/ramesh@example\.com/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Resend in \d+s/ }).disabled).toBe(true)
  })

  it('logs in directly only when the service itself does not require verification', async () => {
    auth.signUp.mockResolvedValue({ session: { access_token: 'x' }, user: {} })
    openSignup(); await submitSignup()
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Account created! 🌿'))
    expect(screen.queryByText('Check your email')).toBeNull()
  })

  it('tells the customer when the address already has an account', async () => {
    auth.signUp.mockResolvedValue({ session: null, user: { identities: [] } })
    openSignup(); await submitSignup()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('already has an account')))
    expect(screen.queryByText('Check your email')).toBeNull()
  })

  it('shows a clear message when the verification e-mail cannot be sent', async () => {
    auth.signUp.mockRejectedValue(Object.assign(new Error('Error sending confirmation email'), { status: 500 }))
    openSignup(); await submitSignup()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('We could not send the verification email. Please try again later or call the shop.'))
    auth.signUp.mockRejectedValue(Object.assign(new Error('email rate limit exceeded'), { status: 429 }))
    await submitSignup()
    await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith('Too many attempts. Please wait a few minutes and try again.'))
  })

  it('sends someone who logs in before verifying to the verification screen', async () => {
    auth.signIn.mockRejectedValue(new Error('Email not confirmed'))
    render(<MemoryRouter><CustomerLogin /></MemoryRouter>)
    fill('Email Address', 'ramesh@example.com'); fill('Password', 'secret123')
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'Login' }).pop()) })
    expect(await screen.findByText('Check your email')).toBeTruthy()
    // no cool-down here, so the customer can ask for a new link at once
    const resend = screen.getByRole('button', { name: 'Resend verification email' })
    auth.resendVerification.mockResolvedValue()
    await act(async () => { fireEvent.click(resend) })
    expect(auth.resendVerification).toHaveBeenCalledWith('ramesh@example.com')
    expect(toast.success).toHaveBeenCalledWith('Verification email sent again.')
  })
})
