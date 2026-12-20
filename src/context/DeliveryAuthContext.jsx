import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { agentRpc, getToken, setToken, isSessionError, uploadKycPhotos, lastFour } from '../lib/delivery'

const DeliveryAuthContext = createContext(null)

// Keeps the delivery agent's login. Nothing is asked of the database unless a delivery session was
// saved on this device, so customers visiting the shop never trigger a call from here.
export function DeliveryAuthProvider({ children }) {
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(() => !!getToken())
  const [connectionError, setConnectionError] = useState(false)

  const refreshProfile = useCallback(async () => {
    if (!getToken()) { setProfile(null); setLoading(false); return null }
    try {
      const p = await agentRpc('delivery_me')
      setProfile(p)
      setConnectionError(false)
      return p
    } catch (err) {
      if (isSessionError(err)) { setToken(''); setProfile(null); setConnectionError(false) }
      else setConnectionError(true) // offline or server problem: keep the login, let the agent retry
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- loads the agent's profile from the server when the app starts
    if (getToken()) refreshProfile()
  }, [refreshProfile])

  const login = async (loginId, password) => {
    const { data, error } = await supabase.rpc('delivery_login', { p_login_id: loginId, p_password: password })
    if (error) throw error
    if (data?.error) throw new Error(data.error)
    setToken(data.token)
    setProfile(data.profile)
    setConnectionError(false)
    return data.profile
  }

  const logout = async () => {
    try { await agentRpc('delivery_logout') } catch { /* the token is dropped here either way */ }
    setToken('')
    setProfile(null)
  }

  // aadhaar / front / back are left out (null) when the agent keeps the ones already on file.
  // The full Aadhaar number never leaves the phone: only its last 4 digits are sent. The photos are uploaded
  // straight to the private bucket first and only their file names are saved with the profile.
  const saveProfile = async ({ name, phone, address, vehicle, aadhaar = null, front = null, back = null, consent = false }) => {
    const photos = front || back ? await uploadKycPhotos({ front, back }) : { front: null, back: null }
    const p = await agentRpc('delivery_save_profile', {
      p_name: name, p_phone: phone, p_address: address, p_vehicle: vehicle,
      p_aadhaar_last4: aadhaar ? lastFour(aadhaar) : null, p_front: photos.front, p_back: photos.back, p_consent: consent,
    })
    setProfile(p)
    return p
  }

  // used by pages when a call fails with "session expired": back to the login screen
  const expire = useCallback(() => { setToken(''); setProfile(null) }, [])

  return (
    <DeliveryAuthContext.Provider value={{ profile, loading, connectionError, login, logout, saveProfile, refreshProfile, expire }}>
      {children}
    </DeliveryAuthContext.Provider>
  )
}

export function useDeliveryAuth() {
  const ctx = useContext(DeliveryAuthContext)
  if (!ctx) throw new Error('useDeliveryAuth must be used within DeliveryAuthProvider')
  return ctx
}
