/**
 * Keeps the phone's back button inside the app instead of closing it.
 *
 * Each tap adds a spare history entry (up to MAX) and each back press uses one up and calls onBack.
 * They must be added on taps: Chrome skips entries added without one and would leave the app.
 */
const MAX = 10
const depth = () => Number((history.state as { d?: number } | null)?.d ?? 0)

export function trapBack(onBack: () => void) {
  const add = () => { if (depth() < MAX) history.pushState({ d: depth() + 1 }, '') }
  const pop = () => {
    onBack()
    if (depth() === 0) add()
  }
  addEventListener('click', add, true)
  addEventListener('popstate', pop)
  return () => {
    removeEventListener('click', add, true)
    removeEventListener('popstate', pop)
  }
}
