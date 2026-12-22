import './env.ts'
import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { CATS, LIBRARY } from '../shared/phrases.ts'
import { PROMPTS } from '../shared/prompts.ts'
import type { Cat, Op, Phrase } from '../shared/types.ts'
import * as db from './db.ts'
import * as ai from './ai.ts'
import { warm } from './codex.ts'

const app = new Hono()

app.onError((err, c) => {
  console.error(err)
  return c.json({ error: err.message }, 500)
})

const needAI = () => {
  if (!ai.aiEnabled()) throw new Error('AI is turned off on the server (AI_DISABLED=1)')
}
const findPhrase = (id: string): Phrase | undefined => LIBRARY.find((p) => p.id === id) ?? db.state().mine.find((p) => p.id === id)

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

app.post('/api/rate', async (c) => {
  needAI()
  const { id, heard, typed } = await c.req.json<{ id: string; heard: string[]; typed?: boolean }>()
  const p = PROMPTS.find((x) => x.id === id)
  if (!p) return c.json({ error: 'Unknown question' }, 404)
  const said = (Array.isArray(heard) ? heard : []).map((x) => String(x).trim().slice(0, 300)).filter(Boolean).slice(0, 3)
  if (!said.length) return c.json({ error: 'Nothing was heard' }, 400)
  return c.json(await ai.rate(p, said, Boolean(typed)))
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

// Built PWA
app.use('/*', serveStatic({ root: './dist' }))
app.get('*', serveStatic({ path: './dist/index.html' }))

const port = Number(process.env.PORT ?? 3710)
serve({ fetch: app.fetch, port }, () => console.log(`Aprendé on :${port} (AI ${ai.aiEnabled() ? 'on' : 'off'})`))
if (ai.aiEnabled()) void warm()
