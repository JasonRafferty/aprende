import { useState } from 'react'
import { ENGLISH_WORD } from '../shared/match.ts'
import type { Hint } from '../shared/types.ts'
import { Icon } from './icons.tsx'
import { say } from './phrase.tsx'
import { knownHints, wordHints } from './store.ts'

const same = (a: string, b: string) => a.toLowerCase().replace(/’/g, "'") === b.toLowerCase().replace(/’/g, "'")

/** English you have to say in Spanish. Tap the one word you don't know to see just that word. */
export function Hints({ en, es }: { en: string; es: string }) {
  const [at, setAt] = useState<number | null>(null)
  const [list, setList] = useState<Hint[] | null>(() => knownHints(en, es))
  const [err, setErr] = useState('')
  const parts = en.split(ENGLISH_WORD) // odd positions are the words
  const tap = (i: number) => {
    if (i === at) return setAt(null)
    setAt(i)
    if (list) return
    setErr('')
    wordHints(en, es).then(setList, () => setErr(navigator.onLine ? "Couldn't get that. Tap the word to try again." : "You're offline. Tap it again when you have signal."))
  }
  // the same word twice ("to … to") goes by position
  const nth = at == null ? 0 : parts.slice(0, at).filter((t, i) => i % 2 && same(t, parts[at])).length
  const all = at == null ? [] : (list ?? []).filter((h) => same(h.w, parts[at]))
  const hit = all[nth] ?? all[0]
  return (
    <>
      {parts.map((t, i) => (i % 2 ? (
        <button key={i} className={`w ${i === at ? 'on' : ''}`} aria-expanded={i === at} onClick={() => tap(i)}>{t}</button>
      ) : t))}
      {at != null && (
        <span className="meaning" role="status">
          {hit && <button className="btn icon round" aria-label={`Play ${hit.es}`} onClick={() => say(hit.es)}><Icon n="play" /></button>}
          <span>
            {parts[at]}{' '}
            {hit ? <>= <b lang="es-AR">{hit.es}</b></> : err ? <span className="err">{err}</span> : !list ? <span className="mute">Looking it up…</span> : 'No hint for this one.'}
            {hit?.note && <small>{hit.note}</small>}
          </span>
        </span>
      )}
    </>
  )
}
