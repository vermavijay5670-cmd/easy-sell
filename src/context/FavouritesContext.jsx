import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

// Products a customer has marked with the heart. Kept on this phone or computer (no login needed).
const KEY = 'favourite_products'

const read = () => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(list) ? list.filter(n => Number.isInteger(n)) : []
  } catch {
    return []
  }
}

const none = { ids: [], count: 0, isFavourite: () => false, toggle: () => {} }
const FavouritesContext = createContext(none)

export function FavouritesProvider({ children }) {
  const [ids, setIds] = useState(read)

  // another tab changed the list
  useEffect(() => {
    const onStorage = (e) => { if (e.key === KEY || e.key === null) setIds(read()) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const toggle = useCallback((id) => {
    setIds(prev => {
      const next = prev.includes(id) ? prev.filter(x => x !== id) : [id, ...prev]
      try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private mode */ }
      return next
    })
  }, [])

  const value = useMemo(() => ({
    ids, count: ids.length, toggle, isFavourite: (id) => ids.includes(id),
  }), [ids, toggle])

  return <FavouritesContext.Provider value={value}>{children}</FavouritesContext.Provider>
}

export const useFavourites = () => useContext(FavouritesContext)
