import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Cat, Check, Explanation, Lookup, Phrase } from '../shared/types.ts'

/** AI runs through the Codex CLI signed in with your ChatGPT account (`codex login`). AI_DISABLED=1 turns it off. */
export const aiEnabled = () => process.env.AI_DISABLED !== '1'

/** Is Codex signed in to ChatGPT? Cached for a minute so the health check stays fast. */
let loginCache = { at: 0, ok: false }
export async function aiReady(): Promise<boolean> {
  if (!aiEnabled()) return false
  if (Date.now() - loginCache.at < 60_000) return loginCache.ok
  const ok = await new Promise<boolean>((resolve) => {
    const p = spawn(process.env.CODEX_BIN || 'codex', ['login', 'status'], { stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    p.stdout.on('data', (d) => (out += d))
    p.stderr.on('data', (d) => (out += d))
    p.on('error', () => resolve(false))
    p.on('close', (code) => resolve(code === 0 && /logged in/i.test(out) && !/not logged in/i.test(out)))
  })
  loginCache = { at: Date.now(), ok }
  return ok
}

const parseJSON = <T,>(text: string): T => JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as T

/** Runs `codex exec` read-only in an empty temp folder and returns its final message as JSON. */
async function codexJSON<T>(prompt: string): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), 'aprende-'))
  const out = join(dir, 'last.txt')
  try {
    const args = ['exec', '--ephemeral', '--skip-git-repo-check', '-s', 'read-only', '-o', out]
    if (process.env.CODEX_MODEL) args.push('-m', process.env.CODEX_MODEL)
    args.push('-c', `model_reasoning_effort=${process.env.CODEX_EFFORT || 'low'}`, '-')
    await new Promise<void>((resolve, reject) => {
      const p = spawn(process.env.CODEX_BIN || 'codex', args, { cwd: dir, stdio: ['pipe', 'ignore', 'pipe'] })
      let err = ''
      p.stderr.on('data', (d) => (err += d))
      const timer = setTimeout(() => p.kill(), 120_000)
      p.on('error', reject)
      p.on('close', (code) => {
        clearTimeout(timer)
        code === 0 ? resolve() : reject(new Error(`Codex failed (${code}): ${err.slice(-300)}`))
      })
      p.stdin.end(prompt)
    })
    return parseJSON<T>(await readFile(out, 'utf8'))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

const TUTOR = `You are a friendly native speaker from Buenos Aires teaching an English (UK) learner everyday
Rioplatense Spanish. Always give the way a porteño would really say it today: voseo (vos tenés, vení, hablá),
Argentine vocabulary (colectivo/bondi, celular, plata, laburo...), and lunfardo only when people genuinely use it.
Never give Spain or neutral Latin American Spanish as the answer.
Prefer the most common casual wording people actually use day to day (chatting, WhatsApp), not formal or written
alternatives - e.g. "Llego tarde" rather than "Voy con demora". Use plain British English for explanations.`

function ask<T>(task: string, input: unknown): Promise<T> {
  return codexJSON<T>(
    `${TUTOR}\n\n${task}\n\nDo not run any commands or read files. Reply with ONLY a single JSON object, no code fences.\n\nINPUT:\n${JSON.stringify(input)}`,
  )
}

const s = (v: unknown) => (v == null ? '' : String(v).trim())

/** "How do Argentines say...?" */
export async function lookup(text: string, cats: Cat[]): Promise<Lookup> {
  const r = await ask<Record<string, unknown>>(
    `The learner typed something in English or Spanish. Give the natural Argentine way to say it - not a word-for-word
translation. Return {"es": the Argentine Spanish phrase, "en": natural English meaning, "std": how standard/Spain
Spanish would say it, "pr": a short pronunciation or usage tip for an English speaker (e.g. ll/y sound like "sh",
where the stress falls in voseo), "note": one short sentence on when to use it and how formal or rude it is,
"cat": the best matching category id from "categories"}.`,
    { text, categories: cats.map((c) => ({ id: c.id, name: c.name })) },
  )
  if (!s(r.es)) throw new Error('AI gave no phrase back')
  const cat = cats.some((c) => c.id === r.cat) ? s(r.cat) : 'saludos'
  return { id: '', cat, es: s(r.es), en: s(r.en), std: s(r.std), pr: s(r.pr), note: s(r.note) }
}

/** Checks a phrase the learner typed in by hand. */
export async function check(es: string, en: string): Promise<Check> {
  const r = await ask<Record<string, unknown>>(
    `The learner wrote their own phrase with its English meaning. Check it is how an Argentine would naturally say it.
Return {"natural": true if a porteño would say it like this (small spelling/accent fixes still count as natural but
put the corrected version in "es"), "es": the corrected or more natural Argentine version (same text if already fine),
"comment": one short sentence explaining what you changed and why, or confirming it sounds natural}.`,
    { es, en },
  )
  return { natural: Boolean(r.natural), es: s(r.es) || es, comment: s(r.comment) }
}

/** "Explain more" for one phrase. */
export async function explain(p: Phrase): Promise<Omit<Explanation, 'phraseId' | 'updatedAt'>> {
  const r = await ask<Record<string, unknown>>(
    `Explain this phrase to the learner in more depth. Return {"meaning": 1-2 sentences on what it really means and
the feeling behind it, "usage": 1-2 sentences on when and with whom to use it (formal, casual, rude?), "origin":
1-2 sentences on where the words come from if interesting (lunfardo, Italian, etc.), otherwise a grammar note
such as how the voseo form works, "examples": 3 short everyday example sentences [{"es","en"}] using it}.`,
    { es: p.es, en: p.en, standardSpanish: p.std },
  )
  const ex = Array.isArray(r.examples) ? r.examples : []
  return {
    meaning: s(r.meaning),
    usage: s(r.usage),
    origin: s(r.origin),
    examples: ex.slice(0, 4).map((x: any) => ({ es: s(x?.es), en: s(x?.en) })).filter((x) => x.es),
  }
}
