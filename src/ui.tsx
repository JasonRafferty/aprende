import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { Icon } from './icons.tsx'

/** Toasts, bottom sheet and haptics shared by every screen. */
interface UI {
  toast: { msg: string; undo?: () => void; key: number } | null
  sheet: ReactNode | null
}
let ui: UI = { toast: null, sheet: null }
const ls = new Set<() => void>()
const set = (p: Partial<UI>) => { ui = { ...ui, ...p }; ls.forEach((l) => l()) }
const useUI = () => useSyncExternalStore((l) => (ls.add(l), () => ls.delete(l)), () => ui)

export const buzz = (p: number | number[] = 10) => { try { navigator.vibrate?.(p) } catch { /* not supported */ } }

let tt: ReturnType<typeof setTimeout> | undefined
export function toast(msg: string, undo?: () => void) {
  clearTimeout(tt)
  set({ toast: { msg, undo, key: Date.now() } })
  tt = setTimeout(() => set({ toast: null }), undo ? 4500 : 1800)
}

export const openSheet = (node: ReactNode) => { document.body.classList.add('locked'); set({ sheet: node }) }
export const closeSheet = () => { document.body.classList.remove('locked'); set({ sheet: null }) }
export const sheetOpen = () => ui.sheet != null

/** Confirm a destructive action in a bottom sheet. */
export function ask(title: string, yesLabel: string, yes: () => void) {
  openSheet(
    <>
      <h3>{title}</h3>
      <div className="list">
        <button className="btn danger" onClick={() => { closeSheet(); yes() }}><Icon n="trash" />{yesLabel}</button>
        <button className="btn" onClick={closeSheet}>Cancel</button>
      </div>
    </>,
  )
}

export function Toast() {
  const { toast: now } = useUI()
  // keep the words while it fades out, or it shrinks to an empty pill
  const last = useRef(now)
  if (now) last.current = now
  const t = now ?? last.current
  return (
    <div className={`toast ${now ? 'show' : ''}`} role="status" aria-live="polite">
      <span>{t?.msg}</span>
      {t?.undo && <button tabIndex={now ? 0 : -1} onClick={() => { t.undo?.(); set({ toast: null }) }}>Undo</button>}
    </div>
  )
}

const rubber = (x: number, lim: number) => Math.sign(x) * lim * (1 - 1 / ((Math.abs(x) / lim) * 0.55 + 1))

/** Bottom sheet: swipe down or tap outside to close, resists being pulled up. */
export function Sheet() {
  const { sheet } = useUI()
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef<ReactNode>(null)
  if (sheet) last.current = sheet
  useEffect(() => {
    const el = ref.current!
    let y0 = 0, y = 0, t = 0, v = 0, ok = false
    const start = (e: TouchEvent) => { y0 = y = e.touches[0].clientY; t = Date.now(); ok = el.scrollTop <= 0 }
    const move = (e: TouchEvent) => {
      const cy = e.touches[0].clientY, now = Date.now()
      v = (cy - y) / Math.max(1, now - t); y = cy; t = now
      if (!ok) return
      const dy = cy - y0
      el.classList.add('drag')
      el.style.transform = `translateY(${dy > 0 ? dy : rubber(dy, 24)}px)`
    }
    const end = () => {
      el.classList.remove('drag')
      const dy = y - y0
      el.style.transform = ''
      if (ok && (dy > 110 || (v > 0.5 && dy > 30))) closeSheet()
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: true })
    el.addEventListener('touchend', end, { passive: true })
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && closeSheet()
    addEventListener('keydown', esc)
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); removeEventListener('keydown', esc) }
  }, [])
  return (
    <div className={`dlg ${sheet ? 'show' : ''}`} aria-hidden={!sheet} onClick={(e) => e.target === e.currentTarget && closeSheet()}>
      <div className="sheet" ref={ref} role="dialog" aria-modal="true" aria-label="Options">
        <div className="grab" />
        {sheet ?? last.current}
      </div>
    </div>
  )
}
