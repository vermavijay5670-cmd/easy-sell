// The raised round button of the bottom bars. The outer part glides sideways (see .tabbar-bubble
// in index.css); the inner part is re-created for every tab, which replays its squash-and-stretch.
export default function TabBubble({ slot, motionKey, dir, dist, hidden = false, children }) {
  return (
    <div
      aria-hidden="true"
      className={`tabbar-bubble absolute -top-6 w-14 h-14 ${hidden ? 'opacity-0' : ''}`}
      style={{ left: `${slot}%` }}
    >
      <div
        key={motionKey}
        className="tabbar-bubble-body relative w-full h-full rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/40"
        style={{ '--dir': dir, '--dist': dist }}
      >
        {children}
      </div>
    </div>
  )
}
