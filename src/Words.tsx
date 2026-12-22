import { useEffect, useState } from 'react'
import type { Word } from '../shared/types.ts'
import { Icon } from './icons.tsx'
import { say } from './phrase.tsx'
import { knownMeanings, wordKey, wordMeanings } from './store.ts'

/**
 * Spanish text where every word can be tapped to see what it means here.
 * Meanings are fetched as soon as the text shows, so they are ready by the time you tap.
 * `like` is a related phrase whose words are used until this one's own meanings arrive.
 */
export function Words({ es, en, like }: { es: string; en?: string; like?: string }) {
  const [at, setAt] = useState<number | null>(null)
  const [words, setWords] = useState<Word[] | null>(() => knownMeanings(es))
  const [err, setErr] = useState('')
  const parts = es.split(/(\p{L}+)/u) // odd positions are the words
  const load = () => {
    setErr('')
    // nothing to ask if the related phrase already covers every word
    const known = like ? knownMeanings(like) : null
    if (known && parts.every((t, i) => i % 2 === 0 || known.some((w) => wordKey(w.w) === wordKey(t)))) return setWords(known)
    wordMeanings(es, en).then(setWords, () => setErr(navigator.onLine ? "Couldn't get that. Tap the word to try again." : "You're offline. Tap it again when you have signal."))
  }
  useEffect(() => { setAt(null); setWords(knownMeanings(es)); load() }, [es])
  const tap = (i: number) => {
    if (i === at) return setAt(null)
    setAt(i)
    if (!words && err) load()
  }
  const word = at == null ? '' : parts[at]
  const find = (list: Word[] | null) => list?.find((w) => wordKey(w.w) === wordKey(word))
  const hit = find(words) ?? (like ? find(knownMeanings(like)) : undefined)
  return (
    <>
      <span lang="es-AR">
        {parts.map((t, i) => (i % 2 ? (
          <button key={i} className={`w ${i === at ? 'on' : ''}`} aria-expanded={i === at} onClick={(e) => { e.stopPropagation(); tap(i) }}>{t}</button>
        ) : t))}
      </span>
      {at != null && (
        <span className="meaning" role="status" onClick={(e) => e.stopPropagation()}>
          <button className="btn icon round" aria-label={`Play ${word}`} onClick={() => say(word)}><Icon n="play" /></button>
          <span>
            <b lang="es-AR">{word}</b>{' '}
            {hit ? <>= {hit.en}</> : err ? <span className="err">{err}</span> : !words ? <span className="mute">Looking it up…</span> : 'No meaning found for this one.'}
            {hit?.note && <small>{hit.note}</small>}
          </span>
        </span>
      )}
    </>
  )
}
