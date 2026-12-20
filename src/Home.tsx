import { LIBRARY } from '../shared/phrases.ts'
import type { Phrase } from '../shared/types.ts'
import { Icon } from './icons.tsx'
import { add, remove, say } from './phrase.tsx'
import { bookPhrases, today, useStore } from './store.ts'

export function phraseOfTheDay(book: Phrase[]): Phrase {
  const pool = book.length ? book : LIBRARY
  let h = 0
  for (const c of today()) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return pool[h % pool.length]
}

/** One thing: today's phrase, big. */
export function Home({ go, pick }: { go: (t: string) => void; pick: Phrase | null }) {
  const s = useStore()
  const p = pick ?? phraseOfTheDay(bookPhrases(s))
  const inB = s.book.includes(p.id)
  const running = s.quiz && s.quiz.i < s.quiz.ids.length
  const canPractise = s.book.length >= 2
  return (
    <div className="today">
      <div className="hero" data-card={p.id}>
        <div className="lbl">Phrase of the day</div>
        <div className="es">{p.es}</div>
        <div className="en">{p.en}</div>
        <div className="hero-actions">
          <button className="btn play-big" aria-label="Play" onClick={() => say(p.es)}><Icon n="play" /></button>
          <button className={`btn icon round ${inB ? 'on' : ''}`} aria-label={inB ? 'In my book' : 'Add to my book'} aria-pressed={inB}
            onClick={() => (inB ? remove(p.id) : add(p.id))}><Icon n={inB ? 'check' : 'plus'} /></button>
        </div>
      </div>
      {running ? (
        <button className="btn pri wide big" onClick={() => go('practice')}>Carry on practising · {s.quiz!.i + 1}/{s.quiz!.ids.length}</button>
      ) : canPractise ? (
        <button className="btn pri wide big" onClick={() => go('practice')}>¡Dale! Practise</button>
      ) : (
        <button className="btn pri wide big" onClick={() => go('library')}>Pick your first phrases</button>
      )}
    </div>
  )
}
