import { useSyncExternalStore } from 'react'
import { CATS, LIBRARY } from '../shared/phrases.ts'
import { dueQuestions, pickQuestions } from '../shared/learn.ts'
import { HINTS } from '../shared/hints.ts'
import { hintKey, sameAnswer } from '../shared/match.ts'
import { TALKS } from '../shared/talks.ts'
import { WORDS } from '../shared/words.ts'
import { BOOK_TOPIC, PROMPTS, TOPICS } from '../shared/prompts.ts'
import type { Backup, Cat, Explanation, Hint, Op, Phrase, Prompt, Line, Rating, ServerState, TalkRating, Word } from '../shared/types.ts'

export type Theme = 'auto' | 'light' | 'dark'
export type Accent = 'es-AR' | 'es-ES' | 'es-MX' | 'es-US'
export interface Settings { theme: Theme; accent: Accent; rate: number }

/** What a set is drawn from: a bit of everything, ones due again, My Book, new ones, or one topic. */
export type Source = 'mix' | 'due' | 'book' | 'new' | `topic:${string}`
/** The set of questions in progress, saved on the phone so it can be resumed. */
export interface Round {
  src: Source
  ids: string[]
  i: number
  scores: number[]
  /** the current question's rating, once answered */
  result: Rating | null
  /** what you said, while its rating is on the way */
  pending?: { heard: string; typed: boolean } | null
  /** first score for the current question; later tries don't change your stats */
  first: number | null
}

export interface Said { heard: string; typed: boolean }
/** One thing they said and your reply. `first` is your first score; later tries don't change your stats. */
export interface Turn { line: Line; said: Said | null; result: TalkRating | null; first: number | null }
/** The set of conversations in progress; `turns` is the one you're in. */
export interface Talk { ids: string[]; i: number; turns: Turn[]; scores: number[] }

interface State extends ServerState {
  talk: Talk | null
  round: Round | null
  settings: Settings
  pending: Op[]
  online: boolean
  aiReady: boolean
  synced: boolean
  explanations: Record<string, Explanation>
}

const K = { server: 'ap.server', settings: 'ap.settings', pending: 'ap.pending', explain: 'ap.explain', round: 'ap.round', talk: 'ap.talk', words: 'ap.words', hints: 'ap.hints' }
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

const server: ServerState = { book: [], mine: [], cats: [], days: [], attempts: [], votes: {}, prompts: [], ...load<Partial<ServerState>>(K.server, {}) }
let state: State = {
  ...server,
  settings: { theme: 'auto', accent: 'es-AR', rate: 1, ...load<Partial<Settings>>(K.settings, {}) },
  pending: load<Op[]>(K.pending, []),
  online: navigator.onLine,
  aiReady: false,
  synced: false,
  round: load<Round | null>(K.round, null),
  talk: load<Talk | null>(K.talk, null),
  explanations: load<Record<string, Explanation>>(K.explain, {}),
}

const listeners = new Set<() => void>()
function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  if (['book', 'mine', 'cats', 'days', 'attempts', 'votes', 'prompts'].some((k) => k in patch)) {
    const { book, mine, cats, days, attempts, votes, prompts } = state
    store(K.server, { book, mine, cats, days, attempts, votes, prompts })
  }
  if ('settings' in patch) store(K.settings, state.settings)
  if ('pending' in patch) store(K.pending, state.pending)
  if ('round' in patch) store(K.round, state.round)
  if ('talk' in patch) store(K.talk, state.talk)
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
  // A dead connection can leave a request hanging for minutes, and everything after it waiting. ChatGPT gets longer.
  const ms = path === '/ops' || path === '/health' ? 15_000 : 100_000
  const res = await fetch(`/api${path}`, { signal: AbortSignal.timeout(ms), ...init, headers: { 'content-type': 'application/json', ...init?.headers } })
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
      do {
        const sent = state.pending
        const srv = await api<ServerState>('/ops', { method: 'POST', body: JSON.stringify({ ops: sent }) })
        // anything queued while we were sending is re-applied on top, then sent straight away
        const rest = state.pending.slice(sent.length)
        set({ pending: rest, online: true, synced: true, ...replay(srv, rest) })
      } while (state.pending.length)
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
  let { book, mine, cats, days, attempts, votes, prompts } = base
  for (const o of ops) {
    if (o.t === 'add') {
      if (o.at != null) book = book.filter((x) => x !== o.id).toSpliced(o.at, 0, o.id)
      else if (!book.includes(o.id)) book = [...book, o.id]
    }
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
    if (o.t === 'attempt' && !attempts.some((a) => a.id === o.id && a.ts === o.ts)) attempts = [...attempts, { id: o.id, score: o.score, ts: o.ts }]
    if (o.t === 'rescore') attempts = attempts.map((a) => (a.id === o.id && a.ts === o.at ? { ...a, score: o.score } : a))
    if (o.t === 'vote') votes = { ...votes, [o.id]: o.v }
    if (o.t === 'restore') ({ book, mine, cats, days = days, attempts = attempts, votes = votes, prompts = prompts } = o)
  }
  return { book, mine, cats, days, attempts, votes, prompts }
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
/** Undo a removal and keep its old place. */
export const restoreAt = (id: string, pos: number) => push({ t: 'add', id, ts: ts(), at: Math.max(0, pos) })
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
export const restoreBackup = ({ book, mine, cats, days, attempts, votes, prompts }: Backup) =>
  push({ t: 'restore', book: book ?? [], mine: mine ?? [], cats: cats ?? [], days, attempts, votes, prompts, ts: ts() })
/** Everything the server keeps for you. */
export const backup = (): Backup => {
  const { book, mine, cats, days, attempts, votes, prompts } = state
  return { book, mine, cats, days, attempts, votes, prompts }
}
export const backupText = () => JSON.stringify({ app: 'aprende', v: 2, ...backup() })

export const setSettings = (p: Partial<Settings>) => set({ settings: { ...state.settings, ...p } })

// ---------- Learn ----------
/** A question saved to My Book keeps its id behind "u-", so it is never asked twice under two ids. */
export const savedId = (id: string) => (byId(id) ? id : `u-${id}`)
const fromPhrase = (p: Phrase): Prompt => ({ id: p.id, topic: BOOK_TOPIC, en: p.en, es: p.es, tip: p.pr ?? '' })
const base = (s = state) => [...PROMPTS, ...s.prompts]
export function promptById(id: string, s = state): Prompt | undefined {
  const p = base(s).find((x) => x.id === id)
  if (p) return p
  const b = byId(id, s)
  return b && fromPhrase(b)
}
/** Your book as questions. */
const bookPrompts = (s = state) => s.book.map((id) => promptById(id.replace(/^u-/, ''), s) ?? promptById(id, s)).filter((p): p is Prompt => !!p)
/** Every question that can be asked, including your book. */
export function allPrompts(s = state): Prompt[] {
  return [...new Map([...bookPrompts(s), ...base(s)].map((p) => [p.id, p])).values()]
}
export function pool(src: Source, s = state): Prompt[] {
  const list = src === 'book' ? bookPrompts(s) : src.startsWith('topic:') ? base(s).filter((p) => p.topic === src.slice(6)) : allPrompts(s)
  const ok = list.filter((p) => s.votes[p.id] !== -1)
  return src === 'due' ? dueQuestions(ok, s.attempts) : ok
}

const ROUND = 10
const pick = (from: Prompt[], n: number, skip: string[]) =>
  pickQuestions(from.filter((p) => !skip.includes(p.id)), state.attempts, state.votes, (id) => promptById(id)?.topic, n).map((p) => p.id)

/** Start a set. A mixed one has up to 3 due again and 3 from your book; the rest are new or weak ones. */
export function startRound(src: Source) {
  let ids: string[]
  if (src === 'mix') {
    ids = pool('due').slice(0, 3).map((p) => p.id)
    ids = [...ids, ...pick(pool('book'), 3, ids)]
    ids = [...ids, ...pick(base().filter((p) => state.votes[p.id] !== -1), ROUND - ids.length, ids)]
    ids = ids.map((id) => [Math.random(), id] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])
  } else if (src === 'due') ids = pool('due').slice(0, ROUND).map((p) => p.id)
  else ids = pick(pool(src), ROUND, [])
  begin(src, ids)
}
const begin = (src: Source, ids: string[]) => set({ round: ids.length ? { src, ids, i: 0, scores: [], result: null, first: null } : null })
export const roundOpen = (s = state) => (s.round && s.round.i < s.round.ids.length ? s.round : null)

/** Save the rating, unless you've already moved on from that question. */
/** You've answered: a word-for-word match is 10/10 at once, anything else goes to ChatGPT while you see the answer. */
export function submitAnswer(p: Prompt, heard: string, typed: boolean) {
  const r = state.round
  if (!r || r.ids[r.i] !== p.id || r.result) return
  if (sameAnswer(heard, p.es, !typed)) answerPrompt(p.id, { score: 10, feedback: '', fixed: '', heard })
  else set({ round: { ...r, pending: { heard, typed } } })
}
export function answerPrompt(id: string, result: Rating) {
  const r = state.round
  if (!r || r.ids[r.i] !== id || r.result) return
  if (r.first == null) {
    push({ t: 'attempt', id, score: result.score, ts: ts() })
    markDay()
  }
  set({ round: { ...r, result, pending: null, first: r.first ?? result.score } })
}
export const retryPrompt = () => state.round && set({ round: { ...state.round, result: null, pending: null } })
export function nextPrompt() {
  const r = state.round
  if (r?.first != null) set({ round: { ...r, i: r.i + 1, scores: [...r.scores, r.first], result: null, pending: null, first: null } })
}

/** Changes your latest score for a question. */
function rescore(id: string, score: number) {
  const a = state.attempts.findLast((x) => x.id === id)
  if (a) push({ t: 'rescore', id, at: a.ts, score, ts: ts() })
}
/** You said the right thing but were misheard: counts as 10. Returns an undo. */
export function saidIt(p: Prompt) {
  const before = state.round
  if (!before?.result || before.first == null || before.ids[before.i] !== p.id) return () => {}
  const old = before.first
  rescore(p.id, 10)
  set({ round: { ...before, first: 10, result: { score: 10, feedback: '', fixed: '', heard: p.es } } })
  return () => {
    rescore(p.id, old)
    // only step back if you're still on that question
    if (state.round?.i === before.i && state.round.ids[before.i] === p.id) set({ round: before })
  }
}

/** Move on without a rating. An earlier score for this question still counts. */
export function skipPrompt() {
  const r = state.round
  if (r?.first != null) return nextPrompt()
  if (r) set({ round: { ...r, i: r.i + 1, result: null, pending: null } })
}

/** Relevant: asked more, and more like it. Tap again to clear. */
export const toggleRelevant = (id: string) => push({ t: 'vote', id, v: state.votes[id] === 1 ? 0 : 1, ts: ts() })
/** Not relevant: never asked again. Swaps in another question, or moves on if already answered. Returns an undo. */
export function notRelevant(id: string) {
  const before = state.round, old = state.votes[id] ?? 0
  push({ t: 'vote', id, v: -1, ts: ts() })
  const r = state.round
  if (r && r.ids[r.i] === id) {
    if (r.first != null) nextPrompt()
    else {
      const swap = r.src === 'due' || r.src === 'new' ? [] : pick(pool(r.src), 1, r.ids)
      const ids = [...r.ids.slice(0, r.i), ...swap, ...r.ids.slice(r.i + 1)]
      set({ round: ids.length ? { ...r, ids, pending: null } : null })
    }
  }
  return () => {
    push({ t: 'vote', id, v: old, ts: ts() })
    set({ round: before })
  }
}

// ---------- Conversation ----------
const TALK_SET = 5
const opening = (id: string | undefined): Turn[] => {
  const line = TALKS.find((t) => t.id === id)
  return line ? [newTurn({ es: line.es, en: line.en, reply: line.reply })] : []
}
const newTurn = (line: Line): Turn => ({ line, said: null, result: null, first: null })
/** Conversations share scores and votes with questions, under this id. */
export const talkId = (id: string) => `talk:${id}`
/** Conversations you haven't had (or had least) first, relevant ones sooner, never ones you turned down. */
function pickTalks(n: number, skip: string[] = []) {
  const rank = (id: string) => state.attempts.filter((a) => a.id === talkId(id)).length + Math.random() * 0.9 - (state.votes[talkId(id)] === 1 ? 1 : 0)
  const left = TALKS.filter((t) => state.votes[talkId(t.id)] !== -1 && !skip.includes(t.id))
  return left.map((t) => ({ id: t.id, rank: rank(t.id) })).sort((a, b) => a.rank - b.rank).slice(0, n).map((x) => x.id)
}
export function startTalk() {
  const ids = pickTalks(TALK_SET)
  set({ talk: { ids, i: 0, turns: opening(ids[0]), scores: [] } })
}
export const talkOpen = (s = state) => (s.talk?.turns.length ? s.talk : null)
const setTurn = (p: Partial<Turn>) => {
  const t = state.talk
  if (t?.turns.length) set({ talk: { ...t, turns: [...t.turns.slice(0, -1), { ...t.turns.at(-1)!, ...p }] } })
}
export const sayInTalk = (heard: string, typed: boolean) => setTurn({ said: { heard, typed }, result: null })
export const retryTalk = () => setTurn({ said: null, result: null })
/** You gave the suggested reply but were misheard: counts as 10, and they answer what you really said. */
export function saidItInTalk() {
  const t = state.talk, turn = t?.turns.at(-1)
  if (!t || !turn?.result || turn.first == null) return
  rescore(talkId(t.ids[t.i]), 10)
  set({ talk: { ...t, scores: [...t.scores.slice(0, -1), 10], turns: [...t.turns.slice(0, -1), { ...turn, first: 10, said: { heard: turn.line.reply.es, typed: true }, result: null }] } })
}
/** Sends the conversation so far; gives back your rating and what they say next. */
export function rateTalk(): Promise<TalkRating> {
  const turns = (state.talk?.turns ?? []).map((t) => ({ they: t.line.es, you: t.said?.heard ?? '' }))
  return api<TalkRating>('/talk', { method: 'POST', body: JSON.stringify({ turns, typed: state.talk?.turns.at(-1)?.said?.typed }) })
}
/** Saves the rating, unless you've moved on from that reply. */
export function talkRated(said: Said | null, result: TalkRating) {
  const t = state.talk, turn = t?.turns.at(-1)
  if (!t || !turn || turn.said !== said || turn.result) return
  if (turn.first == null) {
    push({ t: 'attempt', id: talkId(t.ids[t.i]), score: result.score, ts: ts() })
    markDay()
    set({ talk: { ...t, scores: [...t.scores, result.score] } })
  }
  // the rating works out what a garbled recording really said, so show that
  setTurn({ result, first: turn.first ?? result.score, said: said && { ...said, heard: result.heard } })
}
export function carryOnTalk() {
  const t = state.talk, next = t?.turns.at(-1)?.result?.next
  if (t && next) set({ talk: { ...t, turns: [...t.turns, newTurn(next)] } })
}
export function nextTalk() {
  const t = state.talk
  if (t) set({ talk: { ...t, i: t.i + 1, turns: opening(t.ids[t.i + 1]) } })
}

/** Never start this conversation again. Swaps in another, or moves on if you've already replied. Returns an undo. */
export function notRelevantTalk() {
  const before = state.talk
  if (!before) return () => {}
  const id = talkId(before.ids[before.i]), old = state.votes[id] ?? 0
  push({ t: 'vote', id, v: -1, ts: ts() })
  const [swap] = before.turns.some((x) => x.first != null) ? [] : pickTalks(1, before.ids)
  if (swap) set({ talk: { ...before, ids: before.ids.with(before.i, swap), turns: opening(swap) } })
  else nextTalk()
  return () => {
    push({ t: 'vote', id, v: old, ts: ts() })
    set({ talk: before })
  }
}

/** Save a Learn question to My Book, or take it out again. */
export function savePrompt(p: Prompt) {
  if (byId(p.id)) return addBook(p.id)
  const cat = TOPICS.find((t) => t.id === p.topic)?.cat ?? 'saludos'
  push({ t: 'mine', phrase: { id: savedId(p.id), cat, es: p.es, en: p.en, pr: p.tip }, ts: ts() })
}
export const unsavePrompt = (p: Prompt) => (p.id === savedId(p.id) ? removeBook(p.id) : deleteMine(savedId(p.id)))

// ---------- AI ----------
/** Ten new questions from ChatGPT, started straight away as a set. */
export async function generatePrompts(about: string) {
  await sync() // send your latest answers and votes first, they steer what gets written
  const { prompts } = await api<{ prompts: Prompt[] }>('/generate', { method: 'POST', body: JSON.stringify({ about }) })
  const have = new Set(state.prompts.map((p) => p.id))
  set({ prompts: [...state.prompts, ...prompts.filter((p) => !have.has(p.id))] })
  begin('new', prompts.map((p) => p.id))
}
export const wordKey = (w: string) => w.toLocaleLowerCase('es').normalize('NFC')
const meanings = load<Record<string, Word[]>>(K.words, {})
const asking = new Map<string, Promise<Word[]>>()
/** Meanings already on the phone: built-in phrases ship with the app, others were looked up earlier. */
export const knownMeanings = (es: string): Word[] | null => WORDS[es] ?? meanings[es] ?? null
/** Meanings for every word in a phrase. Asked once per phrase, then kept on the phone. */
export function wordMeanings(es: string, en = ''): Promise<Word[]> {
  const known = knownMeanings(es)
  if (known) return Promise.resolve(known)
  let p = asking.get(es)
  if (!p) {
    p = api<{ words: Word[] }>('/words', { method: 'POST', body: JSON.stringify({ es, en }) })
      .then(({ words }) => { meanings[es] = words; store(K.words, meanings); return words })
      .finally(() => asking.delete(es))
    asking.set(es, p)
  }
  return p
}
const hints = load<Record<string, Hint[]>>(K.hints, {})
export const knownHints = (en: string, es: string): Hint[] | null => HINTS[hintKey(en, es)] ?? hints[hintKey(en, es)] ?? null
/** The Spanish for each English word of a question. Built-in questions ship with theirs; others are asked for once. */
export async function wordHints(en: string, es: string): Promise<Hint[]> {
  const known = knownHints(en, es)
  if (known) return known
  const r = await api<{ hints: Hint[] }>('/hints', { method: 'POST', body: JSON.stringify({ en, es }) })
  hints[hintKey(en, es)] = r.hints
  store(K.hints, hints)
  return r.hints
}
export async function rateAnswer(id: string, heard: string[], typed: boolean) {
  // the server only needs to catch up first if this is a phrase of yours it hasn't got yet
  if (state.pending.some((o) => (o.t === 'mine' && o.phrase.id === id) || o.t === 'restore')) await sync()
  return api<Rating>('/rate', { method: 'POST', body: JSON.stringify({ id, heard, typed }) })
}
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
/** Both at once. sync() alone decides whether we're online, so the two can finish in either order. */
async function connect() {
  const health = api<{ ai: boolean }>('/health').then((h) => set({ aiReady: h.ai }), () => set({ aiReady: false }))
  await Promise.all([health, sync()])
}
/** Runs once, when the app opens. Coming back online only reconnects, so listeners and timers never pile up. */
export async function boot() {
  addEventListener('online', () => { set({ online: true }); void connect() })
  addEventListener('offline', () => set({ online: false, aiReady: false }))
  // One failed request doesn't mean you're offline for good: keep checking, and check when you come back to the app
  setInterval(() => {
    if (!document.hidden && (!state.online || !state.aiReady)) void connect()
    else if (state.pending.length) void sync()
  }, 10_000)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void connect() })
  await connect()
}
