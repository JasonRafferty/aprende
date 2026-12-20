import { CATS, LIBRARY } from '../shared/phrases.ts'
import type { Phrase } from '../shared/types.ts'
import { BookButton, PlayButtons } from './phrase.tsx'
import { bookPhrases, today, useStore } from './store.ts'

export function phraseOfTheDay(book: Phrase[]): Phrase {
  const pool = book.length ? book : LIBRARY
  let h = 0
  for (const c of today()) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return pool[h % pool.length]
}

export function Home({ go, pick, openCat }: { go: (t: string) => void; pick: Phrase | null; openCat: (id: string) => void }) {
  const s = useStore()
  const p = pick ?? phraseOfTheDay(bookPhrases(s))
  const n = s.book.length
  return (
    <>
      <div className="hero" data-card={p.id}>
        <div className="lbl">Phrase of the day</div>
        <div className="es">{p.es}</div>
        <div>{p.en}</div>
        {p.pr && <div className="meta"><span><b>Tip:</b> {p.pr}</span></div>}
        <div className="row"><PlayButtons p={p} /><BookButton id={p.id} /></div>
      </div>
      {s.quiz && s.quiz.i < s.quiz.ids.length && (
        <>
          <h2>Round in progress</h2>
          <p>Question {s.quiz.i + 1} of {s.quiz.ids.length} · Score {s.quiz.score}</p>
          <button className="btn pri wide" onClick={() => go('practice')}>Carry on practising</button>
        </>
      )}
      {!(s.quiz && s.quiz.i < s.quiz.ids.length) && (
        <>
          <h2>Your book</h2>
          {n >= 2 ? (
            <><p>{n} phrases ready to practise.</p><button className="btn pri wide" onClick={() => go('practice')}>¡Dale! Start practising</button></>
          ) : (
            <><p>{n ? '1 phrase so far. Add one more to start practising.' : 'Your book is empty. Pick phrases from the Library to start.'}</p>
              <button className="btn pri wide" onClick={() => go('library')}>Browse the Library</button></>
          )}
        </>
      )}
      <h2>Situations</h2>
      <div className="cats">
        {CATS.map((c) => {
          const all = LIBRARY.filter((p) => p.cat === c.id)
          const m = all.filter((p) => s.book.includes(p.id)).length
          return (
            <button className="cat" key={c.id} onClick={() => openCat(c.id)}>
              <b>{c.name}</b><span>{c.en}</span><span>{m} of {all.length} in your book</span>
            </button>
          )
        })}
      </div>
    </>
  )
}
