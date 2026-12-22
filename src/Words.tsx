import { useEffect, useState } from 'react'
import type { Word } from '../shared/types.ts'
import { Icon } from './icons.tsx'
import { say } from './phrase.tsx'
import { wordKey, wordMeanings } from './store.ts'

/** Spanish text where every word can be tapped to see what it means here. */
export function Words({ es, en }: { es: string; en?: string }) {
  const [at, setAt] = useState<number | null>(null)
  const [words, setWords] = useState<Word[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { setAt(null); setWords(null); setErr('') }, [es])
  const parts = es.split(/(\p{L}+)/u) // odd positions are the words
  const tap = (i: number) => {
    if (i === at) return setAt(null)
    setAt(i)
    if (words) return
    setErr('')
    wordMeanings(es, en).then(setWords, () => setErr(navigator.onLine ? "Couldn't get that. Tap the word to try again." : "You're offline. Tap it again when you have signal."))
  }
  const word = at == null ? '' : parts[at]
  const hit = words?.find((w) => wordKey(w.w) === wordKey(word))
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
            {err ? <span className="err">{err}</span> : !words ? <span className="mute">Looking it up…</span> : hit ? <>= {hit.en}</> : 'No meaning found for this one.'}
            {hit?.note && <small>{hit.note}</small>}
          </span>
        </span>
      )}
    </>
  )
}
