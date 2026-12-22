/**
 * Looks up the Spanish for each English word of the built-in questions and saves them to shared/hints.ts, so they ship with the app.
 * Run after adding built-in phrases: npx tsx scripts/hints.ts (only asks for the missing ones).
 */
import { writeFileSync } from 'node:fs'
import { ask } from '../server/codex.ts'
import { englishWords, hintKey } from '../shared/match.ts'
import { LIBRARY } from '../shared/phrases.ts'
import { PROMPTS } from '../shared/prompts.ts'
import { TALKS } from '../shared/talks.ts'
import type { Hint } from '../shared/types.ts'

const FILE = new URL('../shared/hints.ts', import.meta.url)
const have: Record<string, Hint[]> = await import(FILE.href).then((m) => m.HINTS, () => ({}))
type P = { en: string; es: string }
const ALL: P[] = [...PROMPTS, ...TALKS, ...LIBRARY]
const complete = (p: P) => { const h = have[hintKey(p.en, p.es)]; return h && englishWords(p.en).every((w) => h.some((x) => x.w.toLowerCase() === w.toLowerCase())) }
const save = () => writeFileSync(FILE, `import type { Hint } from './types.ts'\n\n/** Hints for the built-in questions. Made by scripts/hints.ts. */\nexport const HINTS: Record<string, Hint[]> = {\n${Object.keys(have).sort().map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(have[k])},`).join('\n')}\n}\n`)

async function batch(list: P[]) {
  const out = await ask(`A British learner must say each English sentence "en" in Argentine Spanish. They tap ONE English word they don't know, as a
hint. For each phrase in INPUT return every item of its "words", in order. Reply with ONLY one JSON object:
{"phrases": [{"i": the phrase's i, "words": [{"w": the word exactly as given, "es": the Spanish for just that word (or the few words it belongs
with) as used in "es", never the whole sentence unless it is one word, "note": under 12 words of help in English, or ""}]}]}
If a word has no Spanish of its own there, "es" is the Spanish expression it is part of and the note says so (e.g. for "to" in "need to":
"tenemos que", note "need to = tener que"). Do not run commands or read files.

INPUT:
${JSON.stringify(list.map((p, i) => ({ i, en: p.en, es: p.es, words: englishWords(p.en) })))}`, 100_000)
  const r = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)) as { phrases: { i: number; words: Hint[] }[] }
  for (const x of r.phrases) {
    const p = list[x.i]
    if (p) have[hintKey(p.en, p.es)] = x.words.filter((w) => w.w && w.es).map((w) => ({ w: String(w.w), es: String(w.es), note: String(w.note ?? '') }))
  }
  save()
}

for (let round = 1; round <= 3; round++) {
  const todo = [...new Map(ALL.map((p) => [hintKey(p.en, p.es), p])).values()].filter((p) => !complete(p))
  if (!todo.length) break
  console.log(`round ${round}: ${todo.length} to look up`)
  const batches = Array.from({ length: Math.ceil(todo.length / 10) }, (_, i) => todo.slice(i * 10, i * 10 + 10))
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let b = batches.shift(); b; b = batches.shift()) await batch(b).catch((e) => console.log('batch failed:', e.message))
  }))
}
const missing = ALL.filter((p) => !complete(p))
console.log(missing.length ? `still missing: ${missing.map((p) => p.en).join(' | ')}` : 'all done')
process.exit(missing.length ? 1 : 0)
