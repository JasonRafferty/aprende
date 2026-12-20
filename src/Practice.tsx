import { LIBRARY } from '../shared/phrases.ts'
import type { Phrase } from '../shared/types.ts'
import { Icon } from './icons.tsx'
import { Meta, PlayButtons, say } from './phrase.tsx'
import { bookPhrases, byId, getState, markDay, setQuiz, useStore, type Quiz, type QuizMode } from './store.ts'
import { buzz } from './ui.tsx'

const shuffle = <T,>(a: T[]) => {
  a = [...a]
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function options(q: Quiz): string[] {
  if (q.mode === 'say' || q.i >= q.ids.length) return []
  const id = q.ids[q.i]
  const seen = new Set<string>([id])
  const pool = shuffle([...bookPhrases(), ...LIBRARY]).filter((p) => !seen.has(p.id) && (seen.add(p.id), true))
  return shuffle([id, ...pool.slice(0, 3).map((p) => p.id)])
}

export function startQuiz(mode: QuizMode) {
  const q: Quiz = { mode, ids: shuffle(bookPhrases().map((p) => p.id)).slice(0, 10), i: 0, score: 0, opts: [], picked: null, shown: false }
  q.opts = options(q)
  setQuiz(q)
  scrollTo(0, 0)
}

/** Next question; used by the Next button and by swiping left. */
export function nextQuestion() {
  const q = getState().quiz
  if (!q || q.picked == null) return
  const n: Quiz = { ...q, i: q.i + 1, picked: null, shown: false }
  n.opts = options(n)
  if (n.i >= n.ids.length) markDay()
  setQuiz(n)
}

export function Practice({ go }: { go: (t: string) => void }) {
  const s = useStore()
  const list = bookPhrases(s)
  const q = s.quiz

  if (list.length < 2 && !q)
    return (
      <>
        <h2>Practise</h2>
        <div className="empty">
          <h2>Not enough phrases yet</h2>
          <p>Add at least 2 phrases to your book to start practising.</p>
          <button className="btn pri" onClick={() => go('library')}>Browse the Library</button>
        </div>
      </>
    )

  if (!q)
    return (
      <>
        <h2>Practise</h2>
        <p className="mute">{list.length} phrases in your book. Rounds of up to 10.</p>
        <div className="opts">
          <button onClick={() => startQuiz('es')}>Spanish → English<br /><span className="mute">Pick the meaning</span></button>
          <button onClick={() => startQuiz('en')}>English → Spanish<br /><span className="mute">Pick the Argentine phrase</span></button>
          <button onClick={() => startQuiz('say')}>Say it out loud<br /><span className="mute">Then reveal and check yourself</span></button>
        </div>
      </>
    )

  if (q.i >= q.ids.length)
    return (
      <>
        <h2>¡Bárbaro!</h2>
        <div className="hero"><div className="lbl">Round finished</div><div className="es">{q.score} of {q.ids.length}{q.mode === 'say' ? ' known' : ' correct'}</div></div>
        <div className="row">
          <button className="btn pri" onClick={() => startQuiz(q.mode)} disabled={list.length < 2}>Play another round</button>
          <button className="btn" onClick={() => setQuiz(null)}>Change mode</button>
        </div>
      </>
    )

  const p = byId(q.ids[q.i], s)
  if (!p) { // phrase was deleted mid-round: skip it
    queueMicrotask(() => setQuiz({ ...q, ids: q.ids.filter((_, i) => i !== q.i), opts: [], picked: null }))
    return null
  }
  const head = (
    <>
      <div className="top-row">
        <span className="mute">Question {q.i + 1} of {q.ids.length} · Score {q.score}</span>
        <button className="btn ghost" onClick={() => setQuiz(null)}><Icon n="x" />End round</button>
      </div>
      <div className="bar"><i style={{ width: `${(q.i / q.ids.length) * 100}%` }} /></div>
    </>
  )

  if (q.mode === 'say')
    return (
      <>
        {head}
        <div className="mute">Say this in Argentine Spanish:</div>
        <div className="q">{p.en}</div>
        {q.shown ? (
          <>
            <div className="card"><div className="es">{p.es}</div><Meta p={{ pr: p.pr }} /><div className="row"><PlayButtons p={p} /></div></div>
            <div className="row">
              <button className="btn pri" onClick={() => { buzz(15); setQuiz({ ...q, score: q.score + 1, picked: 1 }); nextQuestion() }}><Icon n="check" />I knew it</button>
              <button className="btn" onClick={() => { setQuiz({ ...q, picked: 0 }); nextQuestion() }}>Not yet</button>
            </div>
          </>
        ) : (
          <button className="btn pri wide" onClick={() => { say(p.es); setQuiz({ ...q, shown: true }) }}>Reveal answer</button>
        )}
      </>
    )

  const opts = q.opts.map((id) => byId(id, s)).filter((x): x is Phrase => !!x)
  const key = q.mode === 'es' ? 'en' : 'es'
  const pick = (j: number) => {
    if (q.picked != null) return
    const right = opts[j].id === p.id
    if (right) buzz(15)
    else { buzz([30, 60, 30]); say(p.es) }
    setQuiz({ ...q, picked: j, score: q.score + (right ? 1 : 0) })
  }
  return (
    <>
      {head}
      <div className="q">{q.mode === 'es' ? p.es : p.en}</div>
      {q.mode === 'es' && <div className="row" style={{ margin: 'calc(-1 * var(--s2)) 0 var(--s4)' }}><PlayButtons p={p} /></div>}
      <div className="opts">
        {opts.map((o, j) => (
          <button key={o.id} disabled={q.picked != null} onClick={() => pick(j)}
            className={q.picked == null ? '' : o.id === p.id ? 'ok' : j === q.picked ? 'bad' : ''}>{o[key]}</button>
        ))}
      </div>
      <div className="row" style={{ minHeight: 44 }}>
        {q.picked != null && <button className="btn pri wide" id="next" onClick={nextQuestion}>{q.i + 1 < q.ids.length ? 'Next question' : 'See score'}</button>}
      </div>
    </>
  )
}
