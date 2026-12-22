import './env.ts'
import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { CATS, LIBRARY } from '../shared/phrases.ts'
import { level } from '../shared/learn.ts'
import { PROMPTS } from '../shared/prompts.ts'
import { hintKey } from '../shared/match.ts'
import type { Cat, Hint, Op, Phrase, Prompt, Word } from '../shared/types.ts'
import * as db from './db.ts'
import * as ai from './ai.ts'
import { warm } from './codex.ts'
import { hear } from './hear.ts'

const app = new Hono()

app.onError((err, c) => {
  console.error(err)
  return c.json({ error: err.message }, 500)
})

const needAI = () => {
  if (!ai.aiEnabled()) throw new Error('AI is turned off on the server (AI_DISABLED=1)')
}
const findPhrase = (id: string): Phrase | undefined => LIBRARY.find((p) => p.id === id) ?? db.state().mine.find((p) => p.id === id)

/** A Learn question: built in, written by ChatGPT, or a phrase from My Book. */
const findPrompt = (id: string): Prompt | undefined => {
  const p = PROMPTS.find((x) => x.id === id) ?? db.state().prompts.find((x) => x.id === id)
  if (p) return p
  const b = findPhrase(id)
  return b && { id, topic: 'book', en: b.en, es: b.es, tip: b.pr ?? '' }
}

app.get('/api/health', async (c) => c.json({ ok: true, ai: await ai.aiReady() }))

app.get('/api/state', (c) => c.json(db.state()))

app.post('/api/ops', async (c) => {
  const { ops } = await c.req.json<{ ops: Op[] }>()
  db.apply(Array.isArray(ops) ? ops : [])
  return c.json(db.state())
})

app.post('/api/lookup', async (c) => {
  needAI()
  const { text, cats } = await c.req.json<{ text: string; cats?: Cat[] }>()
  if (!text?.trim()) return c.json({ error: 'Type a phrase first' }, 400)
  return c.json(await ai.lookup(text.trim().slice(0, 300), [...CATS, ...(cats ?? db.state().cats)]))
})

app.post('/api/check', async (c) => {
  needAI()
  const { es, en } = await c.req.json<{ es: string; en: string }>()
  if (!es?.trim()) return c.json({ error: 'Add the Spanish first' }, 400)
  return c.json(await ai.check(es.trim().slice(0, 300), (en ?? '').trim().slice(0, 300)))
})

app.post('/api/hear', async (c) => {
  const wav = await c.req.arrayBuffer()
  if (wav.byteLength < 1000 || wav.byteLength > 1_000_000) return c.json({ error: 'That recording is too short or too long. Try again.' }, 400)
  return c.json({ text: await hear(wav) })
})

/** Ratings on their way right now: background work waits for these. */
let rating = 0

app.post('/api/rate', async (c) => {
  needAI()
  const { id, heard, typed } = await c.req.json<{ id: string; heard: string[]; typed?: boolean }>()
  const p = findPrompt(id)
  if (!p) return c.json({ error: 'Unknown question' }, 404)
  const said = (Array.isArray(heard) ? heard : []).map((x) => String(x).trim().slice(0, 300)).filter(Boolean).slice(0, 3)
  if (!said.length) return c.json({ error: 'Nothing was heard' }, 400)
  rating++
  try { return c.json(await ai.rate(p, said, Boolean(typed))) } finally { rating-- }
})

/** Your latest reply in a conversation. The phone sends the whole chat, so nothing about it is kept here. */
app.post('/api/talk', async (c) => {
  needAI()
  const { turns, typed } = await c.req.json<{ turns: { they: string; you: string }[]; typed?: boolean }>()
  const chat = (Array.isArray(turns) ? turns : []).slice(-3).map((t) => ({ they: String(t?.they ?? '').slice(0, 300), you: String(t?.you ?? '').trim().slice(0, 300) }))
  if (!chat.at(-1)?.you) return c.json({ error: 'Nothing was heard' }, 400)
  rating++
  try { return c.json(await ai.talk(chat, Boolean(typed))) } finally { rating-- }
})

/** Word meanings for a phrase, saved for next time. Two requests for the same phrase share one ChatGPT call. */
const asking = new Map<string, Promise<Word[]>>()
function wordsFor(es: string, en: string): Promise<Word[]> {
  const saved = db.getWords(es)
  if (saved) return Promise.resolve(saved)
  let p = asking.get(es)
  if (!p) {
    p = ai.words(es, en).then((w) => { db.saveWords(es, w); return w }).finally(() => asking.delete(es))
    asking.set(es, p)
  }
  return p
}

/** Hints for the English words of a question, saved and shared the same way. */
const hinting = new Map<string, Promise<Hint[]>>()
function hintsFor(en: string, es: string): Promise<Hint[]> {
  const k = hintKey(en, es)
  const saved = db.getHints(k)
  if (saved) return Promise.resolve(saved)
  let p = hinting.get(k)
  if (!p) {
    p = ai.hints(en, es).then((h) => { db.saveHints(k, h); return h }).finally(() => hinting.delete(k))
    hinting.set(k, p)
  }
  return p
}
app.post('/api/hints', async (c) => {
  const b = await c.req.json<{ en: string; es: string }>()
  const en = String(b.en ?? '').trim().slice(0, 300), es = String(b.es ?? '').trim().slice(0, 300)
  if (!en || !es) return c.json({ error: 'No phrase' }, 400)
  if (!db.getHints(hintKey(en, es))) needAI()
  return c.json({ hints: await hintsFor(en, es) })
})

app.post('/api/words', async (c) => {
  const { es, en } = await c.req.json<{ es: string; en?: string }>()
  const text = es?.trim().slice(0, 300)
  if (!text) return c.json({ error: 'No phrase' }, 400)
  const saved = db.getWords(text)
  if (saved) return c.json({ words: saved })
  needAI()
  return c.json({ words: await wordsFor(text, (en ?? '').trim().slice(0, 300)) })
})

/** Look up the words of new phrases in the background, one at a time and never while an answer is being rated. */
async function prepareWords(list: Prompt[]) {
  // hints first: they're wanted while the question is up, the Spanish words only after it
  for (const look of [(p: Prompt) => hintsFor(p.en, p.es), (p: Prompt) => wordsFor(p.es, p.en)])
    for (const p of list) {
      while (rating) await new Promise((r) => setTimeout(r, 250))
      try { await look(p) } catch (e) { console.error('words', p.es, (e as Error).message) }
    }
}

app.post('/api/generate', async (c) => {
  needAI()
  const { about } = await c.req.json<{ about?: string }>()
  const st = db.state()
  const all = [...PROMPTS, ...st.prompts]
  const voted = (v: number) => Object.keys(st.votes).filter((id) => st.votes[id] === v).slice(-30).map((id) => findPrompt(id)?.en).filter((x): x is string => !!x)
  const weak = [...new Set(st.attempts.filter((a) => level(a.score) === 0).slice(-20).map((a) => a.id))].map((id) => findPrompt(id)?.en).filter((x): x is string => !!x)
  const made = await ai.generate({ about: (about ?? '').trim().slice(0, 100), avoid: all.map((p) => p.en).slice(-250), relevant: voted(1), notRelevant: voted(-1), weak })
  db.savePrompts(made)
  void prepareWords(made)
  return c.json({ prompts: made })
})

app.get('/api/explain/:id', (c) => {
  const e = db.getExplanation(c.req.param('id'))
  return e ? c.json(e) : c.json({ error: 'Not explained yet' }, 404)
})

app.post('/api/explain/:id', async (c) => {
  const id = c.req.param('id')
  const saved = db.getExplanation(id)
  if (saved) return c.json(saved)
  needAI()
  const p = findPhrase(id)
  if (!p) return c.json({ error: 'Unknown phrase' }, 404)
  const e = { phraseId: id, ...(await ai.explain(p)), updatedAt: Date.now() }
  db.saveExplanation(e)
  return c.json(e)
})

// Open this on a phone stuck on an old version: installs the new one, then opens it. Your data is untouched.
// It lives under /api because the installed app never answers those addresses from its own cache.
app.get('/api/update', (c) => {
  c.header('Cache-Control', 'no-store')
  return c.html(`<!doctype html><meta name="viewport" content="width=device-width"><title>Updating</title>
<body style="font:18px system-ui;text-align:center;padding:40vh 16px 0">Updating Aprendé…<script>
(async () => {
  try {
    const reg = await navigator.serviceWorker.register('/service-worker.js', { scope: '/' })
    const ready = async () => { while (!reg.active || !reg.active.scriptURL.endsWith('/service-worker.js') || reg.active.state !== 'activated') await new Promise((r) => setTimeout(r, 100)) }
    await Promise.race([ready(), new Promise((r) => setTimeout(r, 15000))])
  } catch {}
  location.replace('/')
})()
</script>`)
})

// Built PWA. Files under /assets have a hash in their name so can be kept for ever; everything else must be
// checked every time, or Cloudflare and the phone hold on to old versions of the app.
app.use('/*', async (c, next) => {
  await next()
  if (c.req.path.startsWith('/api')) return
  const keep = c.req.path.startsWith('/assets/') && c.res.status === 200
  c.res.headers.set('Cache-Control', keep ? 'public, max-age=31536000, immutable' : 'no-cache')
})
app.get('/sw.js', serveStatic({ path: './dist/service-worker.js' }))
app.use('/*', serveStatic({ root: './dist' }))
app.get('/assets/*', (c) => c.text('Not found', 404))
app.get('*', serveStatic({ path: './dist/index.html' }))

const port = Number(process.env.PORT ?? 3710)
serve({ fetch: app.fetch, port }, () => console.log(`Aprendé on :${port} (AI ${ai.aiEnabled() ? 'on' : 'off'})`))
if (ai.aiEnabled()) void warm()
