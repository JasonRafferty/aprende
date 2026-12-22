import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { trapBack } from './back.ts'
import { Home } from './Home.tsx'
import { Icon, Sun, type IconName } from './icons.tsx'
import { Learn } from './Learn.tsx'
import { Library } from './Library.tsx'
import { MyBook } from './MyBook.tsx'
import { add, phraseSheet, remove } from './phrase.tsx'
import { refresh } from './refresh.ts'
import { Settings } from './Settings.tsx'
import { Stats } from './Stats.tsx'
import { Talk } from './Talk.tsx'
import { getState, inBook, nextPrompt, streak, useStore } from './store.ts'
import { Sheet, Toast, toast, closeSheet, sheetOpen } from './ui.tsx'

const TABS: [string, string, IconName][] = [['home', 'Home', 'home'], ['library', 'Library', 'library'], ['mybook', 'My Book', 'book'], ['stats', 'Stats', 'chart']]
const ORDER = TABS.map((t) => t[0])
/** Screens opened from a button, with a back arrow (not in the tab bar). */
const PAGES = ['learn', 'talk', 'settings']
const ALL = [...ORDER, ...PAGES]
const rubber = (x: number, lim: number) => Math.sign(x) * lim * (1 - 1 / ((Math.abs(x) / lim) * 0.55 + 1))

export function App() {
  const s = useStore()
  const [tab, setTab] = useState(() => (location.hash.slice(1) && ALL.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home'))
  const [dir, setDir] = useState<'in-r' | 'in-l' | ''>('')
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  // Back from a refresh: show a tick for a moment
  const [refreshed, setRefreshed] = useState(() => { try { return sessionStorage.getItem('ap.refreshed') === '1' } catch { return false } })
  useEffect(() => {
    if (!refreshed) return
    try { sessionStorage.removeItem('ap.refreshed') } catch { /* blocked */ }
    const t = setTimeout(() => setRefreshed(false), 1600)
    return () => clearTimeout(t)
  }, [])
  const main = useRef<HTMLElement>(null)
  const scrolls = useRef<Record<string, number>>({})
  const hist = useRef<string[]>([])
  const nav = useRef({ tab, cat, searching })
  nav.current = { tab, cat, searching }

  // theme
  useEffect(() => {
    const r = document.documentElement
    r.classList.remove('light', 'dark')
    if (s.settings.theme !== 'auto') r.classList.add(s.settings.theme)
  }, [s.settings.theme])

  const go = (t: string, fromBack = false) => {
    const cur = nav.current.tab
    if (t === cur) return
    if (!fromBack) hist.current = [...hist.current.slice(-29), cur]
    scrolls.current[cur] = scrollY
    closeSheet()
    const rank = (x: string) => (PAGES.includes(x) ? 99 : ORDER.indexOf(x))
    setDir(fromBack || rank(t) < rank(cur) ? 'in-l' : 'in-r')
    setTab(t)
  }
  const back = () => {
    if (sheetOpen()) return closeSheet()
    if (nav.current.tab === 'library' && nav.current.searching) { setSearching(false); setQuery(''); return }
    if (nav.current.tab === 'library' && nav.current.cat) return setCat(null)
    go(hist.current.pop() ?? 'home', true)
  }
  const goRef = useRef(go); goRef.current = go
  const backRef = useRef(back); backRef.current = back

  // the phone's back button goes back a screen, and never closes the app
  useEffect(() => trapBack(() => backRef.current()), [])
  // keep the address in step with the screen (a back press restores an older one)
  useEffect(() => {
    const sync = () => history.replaceState(history.state, '', `#${nav.current.tab}`)
    sync()
    addEventListener('popstate', sync)
    return () => removeEventListener('popstate', sync)
  }, [tab])

  // restore this tab's scroll position and replay the slide-in
  useLayoutEffect(() => {
    scrollTo(0, scrolls.current[tab] ?? 0)
    const m = main.current!
    m.classList.remove('in-r', 'in-l')
    m.style.transform = ''
    if (dir) { void m.offsetWidth; m.classList.add(dir) }
  }, [tab])

  // ---- gestures: tab swipes, edge-swipe back, card swipe to add, long press ----
  useEffect(() => {
    const view = main.current!
    type G = { k: string | null; x0: number; y0: number; x: number; y: number; t: number; v: number; card: HTMLElement | null; edge: boolean; lp?: ReturnType<typeof setTimeout> }
    let g: G | null = null
    let suppress = false
    const noSwipe = (el: Element) => el.closest('input,textarea,select,.chips,nav,.dlg,.toast')
    const settle = (el: HTMLElement | null) => {
      if (!el) return
      el.style.transition = ''
      el.classList.add('settle')
      el.style.transform = ''
      setTimeout(() => el.classList.remove('settle'), 360)
    }
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1 || noSwipe(e.target as Element)) { g = null; return }
      const t = e.touches[0]
      const card = (e.target as Element).closest<HTMLElement>('[data-card]')
      g = { k: null, x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY, t: Date.now(), v: 0, card, edge: t.clientX < 24 }
      if (card) {
        const G = g
        G.lp = setTimeout(() => {
          if (g === G && !G.k) {
            G.k = 'held'
            card.classList.add('held')
            suppress = true
            phraseSheet(card.dataset.card!)
            setTimeout(() => card.classList.remove('held'), 250)
          }
        }, 480)
      }
    }
    const move = (e: TouchEvent) => {
      if (!g) return
      const t = e.touches[0], now = Date.now()
      const dx = t.clientX - g.x0, dy = t.clientY - g.y0
      g.v = (t.clientX - g.x) / Math.max(1, now - g.t)
      g.x = t.clientX; g.y = t.clientY; g.t = now
      const tab = nav.current.tab
      if (!g.k && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
        clearTimeout(g.lp)
        if (Math.abs(dx) > Math.abs(dy) * 1.4) g.k = g.card && tab === 'library' && dx > 0 && !g.edge ? 'card' : 'page'
        else g.k = 'scroll'
      }
      if (g.k === 'card' && g.card) {
        const x = Math.max(0, dx)
        g.card.style.transition = 'none'
        g.card.style.transform = `translateX(${x < 90 ? x : 90 + rubber(x - 90, 40)}px)`
      } else if (g.k === 'page') {
        const i = ORDER.indexOf(tab)
        const end = i < 0 ? !(g.edge && dx > 0) : (dx > 0 && i === 0 && !g.edge) || (dx < 0 && i === ORDER.length - 1)
        view.classList.remove('in-r', 'in-l')
        view.style.transition = 'none'
        view.style.transform = `translateX(${end ? rubber(dx, 30) : dx * 0.45}px)`
      }
    }
    const end = () => {
      if (!g) return
      const G = g
      g = null
      clearTimeout(G.lp)
      if (G.k === 'held') { setTimeout(() => (suppress = false), 400); return }
      const dx = G.x - G.x0
      const flick = Math.abs(G.v) > 0.45 && Math.abs(dx) > 30
      if (G.k === 'card' && G.card) {
        settle(G.card)
        if (dx > 90 || (G.v > 0.45 && dx > 30)) { const id = G.card.dataset.card!; inBook(id) ? remove(id) : add(id) }
        return
      }
      if (G.k !== 'page') return
      if (!(Math.abs(dx) > 90 || flick)) return settle(view)
      view.style.transition = ''
      view.style.transform = ''
      if (G.edge && dx > 0) return backRef.current()
      const tab = nav.current.tab
      if (tab === 'learn' && dx < 0 && getState().round?.result) { settle(view); return nextPrompt() }
      if (PAGES.includes(tab)) return settle(view)
      const j = ORDER.indexOf(tab) + (dx < 0 ? 1 : -1)
      if (j < 0 || j >= ORDER.length) return settle(view)
      goRef.current(ORDER[j])
    }
    const cancel = () => { if (!g) return; clearTimeout(g.lp); settle(g.card); settle(view); g = null }
    const click = (e: MouseEvent) => { if (suppress) { suppress = false; e.preventDefault(); e.stopPropagation() } }
    const ctx = (e: MouseEvent) => { const c = (e.target as Element).closest<HTMLElement>('[data-card]'); if (c) { e.preventDefault(); phraseSheet(c.dataset.card!) } }
    // double-tap guard: the same button twice within 450ms counts once
    let lastBtn: Element | null = null, lastAt = 0
    const guard = (e: MouseEvent) => {
      const b = (e.target as Element).closest('button')
      if (!b) return
      const now = Date.now()
      if (b === lastBtn && now - lastAt < 450) { e.preventDefault(); e.stopPropagation(); return }
      lastBtn = b; lastAt = now
    }
    // keyboard avoidance
    const vv = window.visualViewport
    const vvr = () => vv && document.body.classList.toggle('kb', vv.height < innerHeight * 0.78)
    const focus = (e: FocusEvent) => {
      const el = e.target as HTMLElement
      if (el.matches('input[type=text],input[type=search],textarea,select'))
        setTimeout(() => el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 320)
    }
    document.addEventListener('touchstart', start, { passive: true })
    document.addEventListener('touchmove', move, { passive: true })
    document.addEventListener('touchend', end, { passive: true })
    document.addEventListener('touchcancel', cancel, { passive: true })
    document.addEventListener('click', click, true)
    document.addEventListener('click', guard, true)
    document.addEventListener('contextmenu', ctx)
    document.addEventListener('focusin', focus)
    vv?.addEventListener('resize', vvr)
    return () => {
      document.removeEventListener('touchstart', start); document.removeEventListener('touchmove', move)
      document.removeEventListener('touchend', end); document.removeEventListener('touchcancel', cancel)
      document.removeEventListener('click', click, true); document.removeEventListener('click', guard, true)
      document.removeEventListener('contextmenu', ctx); document.removeEventListener('focusin', focus)
      vv?.removeEventListener('resize', vvr)
    }
  }, [])

  const n = streak(s)
  const page = PAGES.includes(tab)
  const navTab = page ? hist.current.filter((h) => ORDER.includes(h)).at(-1) ?? 'home' : tab

  return (
    <>
      <div className="app">
        <header className="top">
          <Sun className="sun" spin />
          <h1>Aprendé</h1>
          {!s.online && <span className="pill">Offline</span>}
          {n > 0 && <span className="streak" key={n} aria-label={`${n} day streak`}><Icon n="flame" />{n}</span>}
          <button className={`gear refresh ${refreshing ? 'busy' : refreshed ? 'done' : ''}`} aria-label="Refresh" disabled={refreshing}
            onClick={async () => { setRefreshing(true); if (!(await refresh())) { setRefreshing(false); toast("Couldn't refresh. You're offline") } }}><Icon n={refreshed ? 'check' : 'refresh'} /></button>
          <button className="gear" aria-label="Settings" onClick={() => go('settings')}><Icon n="cog" /></button>
        </header>
        <main ref={main}>
          {page && (
            <div className="bar-row">
              <button className="btn ghost back" aria-label="Back" onClick={back}><Icon n="back" /></button>
              <h2>{tab === 'learn' ? 'Learn' : tab === 'talk' ? 'Conversation' : 'Settings'}</h2>
            </div>
          )}
          {tab === 'home' && <Home go={go} />}
          {tab === 'library' && <Library query={query} setQuery={setQuery} cat={cat} setCat={setCat} searching={searching} setSearching={setSearching} go={go} />}
          {tab === 'mybook' && <MyBook go={go} />}
          {tab === 'stats' && <Stats go={go} />}
          {tab === 'learn' && <Learn home={() => go('home', true)} />}
          {tab === 'talk' && <Talk home={() => go('home', true)} />}
          {tab === 'settings' && <Settings />}
        </main>
      </div>
      <nav className="tabs">
        <div>
          {TABS.map(([id, label, icon]) => (
            <button key={id} className={navTab === id && !page ? 'act' : ''} aria-current={tab === id ? 'page' : undefined}
              onClick={() => { if (id === 'library' && tab === 'library') { setCat(null); setSearching(false) } go(id) }}>
              <Icon n={icon} />{label}
            </button>
          ))}
        </div>
      </nav>
      <Toast />
      <Sheet />
    </>
  )
}
