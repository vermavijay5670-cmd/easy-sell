import { useState } from 'react'

// Remembers where the highlight came from, so a bar can animate in the right direction.
// Returns { dir: 1 | -1, dist: 1..3, from, moved }. `from` is the tab that was just left and `moved`
// stays false until the first switch, so nothing animates when a page is first opened.
export function useTabMotion(active) {
  const [state, setState] = useState({ seen: active, from: -1, dir: 1, dist: 1, moved: false })
  if (state.seen !== active) {
    const from = state.seen
    const span = from < 0 || active < 0 ? 1 : Math.abs(active - from)
    setState({ seen: active, from, dir: active >= from ? 1 : -1, dist: Math.min(span, 3), moved: true })
  }
  return state
}
