import { spawn } from 'node:child_process'
import { englishWords } from '../shared/match.ts'
import { TOPICS } from '../shared/prompts.ts'
import type { Cat, Check, Explanation, Hint, Lookup, Phrase, Prompt, Rating, TalkRating, Word } from '../shared/types.ts'
import { ask as codexAsk } from './codex.ts'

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

const TUTOR = `You are a friendly native speaker from Buenos Aires teaching an English (UK) learner everyday
Rioplatense Spanish. Always give the way a porteño would really say it today: voseo (vos tenés, vení, hablá),
Argentine vocabulary (colectivo/bondi, celular, plata, laburo...), and lunfardo only when people genuinely use it.
Never give Spain or neutral Latin American Spanish as the answer.
Prefer the most common casual wording people actually use day to day (chatting, WhatsApp), not formal or written
alternatives - e.g. "Llego tarde" rather than "Voy con demora". Use plain British English for explanations.`

async function ask<T>(task: string, input: unknown): Promise<T> {
  return parseJSON<T>(await codexAsk(
    `${TUTOR}\n\n${task}\n\nDo not run any commands or read files. Reply with ONLY a single JSON object, no code fences.\n\nINPUT:\n${JSON.stringify(input)}`,
  ))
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

/** What each word of a phrase means in that phrase. */
export async function words(es: string, en: string): Promise<Word[]> {
  const r = await ask<{ words?: any[] }>(
    `The learner taps single words in the Argentine Spanish phrase "es" to see what they mean. Return {"words": one item for
every different word, in order: {"w": the word exactly as written, "en": its short English meaning in this phrase (1-4 words),
"note": under 14 words of help, or "" if there is nothing useful: for a verb, give the infinitive with its meaning and which
person or tense this is (e.g. "from comprar, to buy: vos form"); for a word that only makes sense in a set phrase, give the
whole expression and its meaning}}.`,
    { es, meaning: en },
  )
  const list = (Array.isArray(r.words) ? r.words : []).map((x) => ({ w: s(x?.w), en: s(x?.en), note: s(x?.note) })).filter((x) => x.w && x.en)
  if (!list.length) throw new Error('ChatGPT gave no meanings back')
  return list
}

/** The Spanish for each English word of a question, as a hint for one you don't know. */
export async function hints(en: string, es: string): Promise<Hint[]> {
  const r = await ask<{ words?: any[] }>(
    `The learner must say the English sentence "en" in Argentine Spanish. They tap ONE English word they don't know, as a hint. Return
{"words": one item for every item in "words", in order: {"w": the word exactly as given, "es": the Spanish for just that word (or the few
words it belongs with) as used in "es", never the whole sentence unless it is one word, "note": under 12 words of help in English, or "".
If the word has no Spanish of its own there, "es" is the Spanish expression it is part of and the note says so (e.g. for "to" in
"need to": "tenemos que", note "need to = tener que")}}.`,
    { en, es, words: englishWords(en) },
  )
  const list = (Array.isArray(r.words) ? r.words : []).map((x) => ({ w: s(x?.w), es: s(x?.es), note: s(x?.note) })).filter((x) => x.w && x.es)
  if (!list.length) throw new Error('ChatGPT gave no hints back')
  return list
}

/** Writes ten new things to say, steered by what the learner marked relevant or not. */
export async function generate(o: { about: string; avoid: string[]; relevant: string[]; notRelevant: string[]; weak: string[] }): Promise<Prompt[]> {
  const r = await ask<{ phrases?: any[] }>(
    `Write 10 new everyday things for the learner to practise saying out loud: short, useful sentences (2-9 words) people really
say in daily life. Return {"phrases": [{"topic": the closest id from "topics", "en": natural British English,
"es": the most natural Argentine way to say it, "tip": one short tip in English (under 12 words) on the grammar,
the vocabulary or how to say it}]}.
${o.about ? 'All 10 must be about "about".' : 'Mix the topics.'} Do not repeat or lightly reword anything in "avoid".
Lean towards the kind of thing in "relevant", stay away from the kind of thing in "notRelevant", and reuse some of the
grammar or words from "weak" (ones they found hard) in new sentences.`,
    { ...o, topics: TOPICS.map(({ id, name }) => ({ id, name })) },
  )
  const used = new Set(o.avoid.map((x) => x.toLowerCase()))
  const stamp = Date.now().toString(36)
  const made = (Array.isArray(r.phrases) ? r.phrases : [])
    .map((x, i) => ({ id: `g${stamp}-${i}`, topic: TOPICS.some((t) => t.id === x?.topic) ? s(x.topic) : 'chat', en: s(x?.en), es: s(x?.es), tip: s(x?.tip) }))
    .filter((p) => p.en && p.es && !used.has(p.en.toLowerCase()))
  if (!made.length) throw new Error('ChatGPT gave no new phrases back')
  return made.slice(0, 10)
}

/** The speech model copes badly with an English accent: "Hace demasiado calor" can come back as "Asse de Mejiado Cala". */
const GARBLED = `The learner has an English accent, and the speech recogniser is poor at that: it often writes good Spanish as
nonsense, wrongly split words, other words that sound alike, or English. So FIRST read it aloud in your head and work out what they
most likely said. If it sounds like a sensible Spanish answer here said with an English accent, they said that: rate that sentence, give it
full marks if it is right, and never mention the odd spelling, garbled words or their pronunciation. For example "Asse de Mejiado Cala"
is "Hace demasiado calor", "C. Estaba Requisima" is "Sí, estaba riquísima", "Cacenimus" is "¿Qué cenamos?".
If part of it is garbled, don't trust the word endings either: "Tenemos que compro luce" is "Tenemos que comprar leche". One letter's
difference that sounds nearly the same with an accent (mi/me, estén/están) is the recogniser, not a mistake.
Only do this for words that really SOUND alike. When the words written down are clear, correctly spelled Spanish that says something else (bread
for milk, "compramos" for "tenemos que comprar", "estoy hambre"), that is what they said, mistakes included: do not repair it.`

/** Rates the learner's last reply in a conversation, and says something back when it's natural to. */
export async function talk(turns: { they: string; you: string }[], typed: boolean): Promise<TalkRating> {
  const more = turns.length < 3
  const r = await ask<Record<string, any>>(
    `You are chatting with the learner. "conversation" is the chat so far: "they" is what you (a friendly porteño) said, "you" is
what the learner replied. Rate only the learner's LAST reply. ${
      typed ? 'They typed it.' : `They said it out loud and speech recognition wrote it down. ${GARBLED}
Do not lower the score for a tú form (the recogniser often writes tienes for tenés): just mention the vos form.`
    }
Any reply that makes sense is right, including short ones ("bien", "sí, mucho"), surprising ones, or asking something back. Never
mark it down for being short or for not being the reply you expected. Mark down only real mistakes in the Spanish, or a reply
that does not fit what was said. Ignore capitals, punctuation, missing accents and masculine/feminine endings about the speaker.
Return {"score": a whole number 1-10 (9-10 = natural and fits, 8 = right with a small slip, 5-7 = understandable with real
mistakes, 1-4 = does not make sense here or is not Spanish),
"feedback": 1-2 short, friendly, specific sentences in English,
"fixed": their own reply with only the mistakes put right, or "" if nothing needed fixing,
"means": a faithful English translation of what they really said,
"heard": the sentence you decided they said, in normal Spanish spelling, with any real mistakes left in,
"next": ${more
      ? `what you say back, or null. Say something back when a follow-on question comes naturally; use null when the chat has reached a
natural end or you could not understand them. It is {"es": a short natural reply to what they said, ending in ONE easy question
(at most 14 words in all, voseo), "en": its natural British English, "reply": {"es": one short, easy way the learner could answer, "en": its English}}`
      : 'null'}}.`,
    { conversation: turns },
  )
  const score = Math.round(Number(r.score))
  if (!Number.isFinite(score)) throw new Error('ChatGPT gave no rating back')
  const n = r.next
  return {
    score: Math.min(10, Math.max(1, score)), feedback: s(r.feedback), fixed: s(r.fixed), means: s(r.means), heard: (!typed && s(r.heard)) || turns.at(-1)!.you,
    next: more && s(n?.es) && s(n?.en) && s(n?.reply?.es) ? { es: s(n.es), en: s(n.en), reply: { es: s(n.reply.es), en: s(n.reply.en) } } : null,
  }
}

/** Rates what the learner said out loud (or typed) for a Home screen prompt. */
export async function rate(p: Prompt, heard: string[], typed: boolean): Promise<Rating> {
  const r = await ask<Record<string, unknown>>(
    `The learner was asked to say "say" in Spanish. ${
      typed
        ? '"heard" is what they typed.'
        : `They spoke out loud and Spanish speech recognition wrote down "heard" (its best guess first, then other guesses).
Use whichever guess is closest to a sensible answer. You cannot hear them, so never comment on their accent. ${GARBLED}
The recogniser often writes the tú form (quieres, tienes) when the learner really said the vos form (querés, tenés). So for a
tú form do not lower the score or put it in "fixed"; just remind them that Argentines use the vos form.`
    }
"example" is one good answer, but any natural way an Argentine would say it is just as right.
Ignore capitals, punctuation, missing accent marks and masculine/feminine endings about the speaker.
If a vos verb was written without its accent (haces for hacés), do not lower the score, but remind them in the feedback to
stress the end of it.
Return {"score": a whole number 1-10 (9-10 = just how a porteño would say it, 7-8 = right with a small slip or a tú form
instead of vos, 4-6 = understandable but with real mistakes, 1-3 = wrong meaning, mostly missing or not Spanish),
"feedback": 1-2 short, friendly, specific sentences in English, saying what was good and what to change,
"fixed": their own sentence with only the mistakes put right, or "" if nothing needed fixing,
"means": if what they said does not mean the same as "say", a faithful, natural English translation of the words they really
said, keeping their mistakes in meaning (e.g. "We buy milk" when asked for "We need to buy milk"); "" if the meaning is right
or it cannot be translated. A different wording that gets the same point across ("Nos falta leche" for "We need to buy milk")
has the right meaning, so use "". This is only an explanation: it must not change the score,
"heard": ${typed ? 'what they typed, copied exactly' : 'the sentence you decided they said, in normal Spanish spelling, with any real mistakes left in'}}.`,
    { say: p.en, example: p.es, heard },
  )
  const score = Math.round(Number(r.score))
  if (!Number.isFinite(score)) throw new Error('ChatGPT gave no rating back')
  const means = s(r.means)
  // good Spanish that says something else is never "right" (8 or more)
  return { score: Math.min(means ? 7 : 10, Math.max(1, score)), feedback: s(r.feedback), fixed: s(r.fixed), means, heard: s(r.heard) || heard[0] }
}
