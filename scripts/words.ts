/**
 * Looks up every word of the built-in phrases with ChatGPT and saves them to shared/words.ts, so they ship with the app.
 * Run after adding built-in phrases: npx tsx scripts/words.ts (only asks for the missing ones).
 */
import { writeFileSync } from 'node:fs'
import { ask } from '../server/codex.ts'
import { LIBRARY } from '../shared/phrases.ts'
import { PROMPTS } from '../shared/prompts.ts'
import { TALKS } from '../shared/talks.ts'
import type { Word } from '../shared/types.ts'

const FILE = new URL('../shared/words.ts', import.meta.url)
const have: Record<string, Word[]> = await import(FILE.href).then((m) => m.WORDS, () => ({}))
const key = (w: string) => w.toLocaleLowerCase('es').normalize('NFC')
const wordsIn = (es: string) => [...new Set((es.match(/\p{L}+/gu) ?? []).map(key))]
const complete = (es: string) => have[es] && wordsIn(es).every((w) => have[es].some((x) => key(x.w) === w))

const ALL: { es: string; en: string }[] = [...PROMPTS, ...LIBRARY, ...TALKS, ...TALKS.map((t) => t.reply)]

const save = () => writeFileSync(FILE, `import type { Word } from './types.ts'\n\n/** Word meanings for the built-in phrases. Made by scripts/words.ts. */\nexport const WORDS: Record<string, Word[]> = {\n${Object.keys(have).sort().map((es) => `  ${JSON.stringify(es)}: ${JSON.stringify(have[es])},`).join('\n')}\n}\n`)

async function batch(list: { es: string; en: string }[]) {
  const out = await ask(`You are a native speaker from Buenos Aires teaching Argentine Spanish to a British learner, who taps single words in a
phrase to see what they mean. For each phrase in INPUT return every word listed in its "words". Reply with ONLY one JSON object:
{"phrases": [{"i": the phrase's i, "words": [{"w": the word as listed, "en": its short English meaning in this phrase (1-4 words),
"note": under 14 words of help, or "" if nothing useful. For a verb: the infinitive with its meaning, and which person or tense
this is (e.g. "from comprar, to buy: vos form"). For a word that only makes sense in a set phrase: the whole expression and its meaning}]}]}

INPUT:
${JSON.stringify(list.map((p, i) => ({ i, es: p.es, meaning: p.en, words: wordsIn(p.es) })))}`, 170_000)
  const r = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)) as { phrases: { i: number; words: Word[] }[] }
  for (const x of r.phrases) {
    const p = list[x.i]
    if (p) have[p.es] = x.words.filter((w) => w.w && w.en).map((w) => ({ w: String(w.w), en: String(w.en), note: String(w.note ?? '') }))
  }
  save()
}

for (let round = 1; round <= 3; round++) {
  const todo = [...new Map(ALL.map((p) => [p.es, p])).values()].filter((p) => !complete(p.es))
  if (!todo.length) break
  console.log(`round ${round}: ${todo.length} to look up`)
  const batches = Array.from({ length: Math.ceil(todo.length / 10) }, (_, i) => todo.slice(i * 10, i * 10 + 10))
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let b = batches.pop(); b; b = batches.pop()) await batch(b).catch((e) => console.log('batch failed:', e.message))
  }))
}
const missing = ALL.filter((p) => !complete(p.es))
console.log(missing.length ? `still missing: ${missing.map((p) => p.es).join(' | ')}` : 'all done')
process.exit(missing.length ? 1 : 0)
