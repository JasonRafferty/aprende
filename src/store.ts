import { useSyncExternalStore } from 'react'
import { CATS, LIBRARY } from '../shared/phrases.ts'
import type { Cat, Explanation, Op, Phrase, ServerState } from '../shared/types.ts'

export type Theme = 'auto' | 'light' | 'dark'
export type Accent = 'es-AR' | 'es-ES' | 'es-MX' | 'es-US'
export interface Settings { theme: Theme; accent: Accent; rate: number }

export type QuizMode = 'es' | 'en' | 'say'
/** A practice round in progress, saved on the phone so it can be resumed after closing the app. */
export interface Quiz {
  mode: QuizMode
  ids: string[]
  i: number
  score: number
  /** option ids for the current question (multiple choice) */
  opts: string[]
  picked: number | null
  shown: boolean
}

interface State extends ServerState {
  settings: Settings
  pending: Op[]
  online: boolean
  aiReady: boolean
  synced: boolean
  quiz: Quiz | null
  explanations: Record<string, Explanation>
}

const K = { server: 'ap.server', settings: 'ap.settings', pending: 'ap.pending', quiz: 'ap.quiz', explain: 'ap.explain' }
const load = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k)
    return v ? (JSON.parse(v) as T) : d
  } catch {
    return d
  }
}
const store = (k: string, v: unknown) => {
  try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage full or blocked */ }
}

const server = load<ServerState>(K.server, { book: [], mine: [], cats: [], days: [] })
let state: State = {
  ...server,
  settings: { theme: 'auto', accent: 'es-AR', rate: 1, ...load<Partial<Settings>>(K.settings, {}) },
  pending: load<Op[]>(K.pending, []),
  online: navigator.onLine,
  aiReady: false,
  synced: false,
  quiz: load<Quiz | null>(K.quiz, null),
  explanations: load<Record<string, Explanation>>(K.explain, {}),
}

const listeners = new Set<() => void>()
function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  if ('book' in patch || 'mine' in patch || 'cats' in patch || 'days' in patch)
    store(K.server, { book: state.book, mine: state.mine, cats: state.cats, days: state.days })
  if ('settings' in patch) store(K.settings, state.settings)
  if ('pending' in patch) store(K.pending, state.pending)
  if ('quiz' in patch) store(K.quiz, state.quiz)
  if ('explanations' in patch) store(K.explain, state.explanations)
  listeners.forEach((l) => l())
}
export const getState = () => state
export const useStore = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => state)

// ---------- derived ----------
export const allCats = (s = state): Cat[] => [...CATS, ...s.cats]
export const catName = (id: string, s = state) => allCats(s).find((c) => c.id === id)?.name ?? 'Other'
export const byId = (id: string, s = state): Phrase | undefined => LIBRARY.find((p) => p.id === id) ?? s.mine.find((p) => p.id === id)
export const inBook = (id: string, s = state) => s.book.includes(id)
export const bookPhrases = (s = state) => s.book.map((id) => byId(id, s)).filter((p): p is Phrase => !!p)
export const isMine = (id: string) => id.startsWith('u')

export const today = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function streak(s = state) {
  const days = new Set(s.days)
  const d = new Date()
  if (!days.has(today(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (days.has(today(d))) {
    n++
    d.setDate(d.getDate() - 1)
  }
  return n
}

// ---------- API ----------
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`)
  return body as T
}

// ---------- sync: apply locally at once, queue the change, send when online ----------
let syncing: Promise<void> | null = null
export function sync(): Promise<void> {
  if (syncing) return syncing
  syncing = (async () => {
    try {
      const sent = state.pending
      const srv = await api<ServerState>('/ops', { method: 'POST', body: JSON.stringify({ ops: sent }) })
      // anything queued while we were sending stays queued and is re-applied on top
      const rest = state.pending.slice(sent.length)
      set({ pending: rest, online: true, synced: true, ...replay(srv, rest) })
    } catch {
      set({ online: false })
    } finally {
      syncing = null
    }
  })()
  return syncing
}

/** Apply ops to a server snapshot (used for optimistic updates and to re-apply unsent ones). */
function replay(base: ServerState, ops: Op[]): ServerState {
  let { book, mine, cats, days } = base
  for (const o of ops) {
    if (o.t === 'add' && !book.includes(o.id)) book = [...book, o.id]
    if (o.t === 'remove') book = book.filter((x) => x !== o.id)
    if (o.t === 'mine') {
      mine = [...mine.filter((p) => p.id !== o.phrase.id), o.phrase]
      if (!book.includes(o.phrase.id)) book = [...book, o.phrase.id]
    }
    if (o.t === 'unmine') {
      mine = mine.filter((p) => p.id !== o.id)
      book = book.filter((x) => x !== o.id)
    }
    if (o.t === 'cat') cats = [...cats.filter((c) => c.id !== o.cat.id), o.cat]
    if (o.t === 'day' && !days.includes(o.day)) days = [...days, o.day]
    if (o.t === 'restore') ({ book, mine, cats } = { book: o.book, mine: o.mine, cats: o.cats })
  }
  return { book, mine, cats, days }
}

let timer: ReturnType<typeof setTimeout> | undefined
function push(op: Op) {
  const pending = [...state.pending, op]
  set({ pending, ...replay(state, [op]) })
  clearTimeout(timer)
  timer = setTimeout(() => void sync(), 300)
}

const ts = () => Date.now()
export const addBook = (id: string) => !inBook(id) && push({ t: 'add', id, ts: ts() })
export const removeBook = (id: string) => push({ t: 'remove', id, ts: ts() })
export const restoreAt = (id: string, pos: number) => {
  // undo a removal and keep its old place
  push({ t: 'add', id, ts: ts() })
  const b = state.book.filter((x) => x !== id)
  b.splice(Math.min(pos, b.length), 0, id)
  set({ book: b })
}
export const saveMine = (p: Omit<Phrase, 'id'>) => {
  const phrase = { ...p, id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) }
  push({ t: 'mine', phrase, ts: ts() })
  return phrase
}
export const deleteMine = (id: string) => {
  push({ t: 'unmine', id, ts: ts() })
  const { [id]: _, ...rest } = state.explanations
  set({ explanations: rest })
}
export const addCat = (name: string) => push({ t: 'cat', cat: { id: 'x' + Date.now().toString(36), name }, ts: ts() })
export const markDay = () => !state.days.includes(today()) && push({ t: 'day', day: today(), ts: ts() })
export const restoreBackup = (b: { book: string[]; mine: Phrase[]; cats: Cat[] }) =>
  push({ t: 'restore', book: b.book ?? [], mine: b.mine ?? [], cats: b.cats ?? [], ts: ts() })
export const backupText = () => JSON.stringify({ app: 'aprende', v: 1, book: state.book, mine: state.mine, cats: state.cats })

export const setSettings = (p: Partial<Settings>) => set({ settings: { ...state.settings, ...p } })
export const setQuiz = (quiz: Quiz | null) => set({ quiz })

// ---------- AI ----------
export const lookup = (text: string) => api<Phrase>('/lookup', { method: 'POST', body: JSON.stringify({ text, cats: state.cats }) })
export const checkPhrase = (es: string, en: string) =>
  api<{ natural: boolean; es: string; comment: string }>('/check', { method: 'POST', body: JSON.stringify({ es, en }) })
export async function explain(id: string): Promise<Explanation> {
  if (state.explanations[id]) return state.explanations[id]
  await sync() // own phrases must reach the server first
  const e = await api<Explanation>(`/explain/${encodeURIComponent(id)}`, { method: 'POST' })
  set({ explanations: { ...state.explanations, [id]: e } })
  return e
}

// ---------- startup ----------
export async function boot() {
  try {
    const h = await api<{ ai: boolean }>('/health')
    set({ aiReady: h.ai, online: true })
  } catch {
    set({ online: false, aiReady: false })
  }
  await sync()
  addEventListener('online', () => { set({ online: true }); void sync(); void boot() })
  addEventListener('offline', () => set({ online: false, aiReady: false }))
  setInterval(() => state.pending.length && void sync(), 30_000)
}
