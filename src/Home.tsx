import { useEffect, useRef, useState } from 'react'
import { PROMPTS, type Prompt } from '../shared/prompts.ts'
import type { Rating } from '../shared/types.ts'
import { Icon } from './icons.tsx'
import { canListen, listen } from './listen.ts'
import { say } from './phrase.tsx'
import { answerPrompt, nextPrompt, rateAnswer, retryPrompt, startRound, useStore } from './store.ts'
import { buzz } from './ui.tsx'

const level = (score: number) => (score >= 8 ? 2 : score >= 5 ? 1 : 0)
const VERDICT = ['Not quite', 'Nearly there', '¡Muy bien!']

/** Learn: how would you say this? Say it out loud, get a rating, hear the answer. */
export function Home() {
  const { learn } = useStore()
  const p = PROMPTS.find((x) => x.id === learn.ids[learn.i])

  if (!p) {
    const good = learn.scores.filter((n) => level(n) === 2).length
    return (
      <div className="learn">
        <div className="tile done">
          <div className="es">{good} / {learn.scores.length}</div>
          <p>said well. The ones you found hard will come back sooner.</p>
        </div>
        <button className="btn pri wide big" onClick={startRound}>¡Dale! Another {learn.ids.length}</button>
      </div>
    )
  }
  return (
    <div className="learn">
      <div className="learn-top"><span>Question {learn.i + 1} of {learn.ids.length}</span></div>
      <div className="bar"><i style={{ width: `${((learn.i + (learn.result ? 1 : 0)) / learn.ids.length) * 100}%` }} /></div>
      <div className="tile">
        <span className="chip">{p.topic}</span>
        <p className="ask">How would you say…</p>
        <div className="q">{p.en}</div>
        {!learn.result && <Answer key={p.id} p={p} />}
      </div>
      {learn.result && <Result p={p} r={learn.result} last={learn.i + 1 === learn.ids.length} />}
    </div>
  )
}

function Answer({ p }: { p: Prompt }) {
  const s = useStore()
  const [typing, setTyping] = useState(!canListen)
  const [text, setText] = useState('')
  const [live, setLive] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const rec = useRef<ReturnType<typeof listen> | null>(null)
  /** what to send again if the rating failed */
  const last = useRef<{ heard: string[]; typed: boolean } | null>(null)
  useEffect(() => () => rec.current?.cancel(), [])

  const rate = async (heard: string[], typed: boolean) => {
    last.current = { heard, typed }
    setBusy(true)
    setErr('')
    try {
      const r = await rateAnswer(p.id, heard, typed)
      buzz(level(r.score) === 2 ? 15 : [30, 50, 30])
      answerPrompt(p.id, r)
    } catch (e) {
      setErr(`Couldn't get a rating: ${(e as Error).message}`)
      setBusy(false)
    }
  }
  const mic = () => {
    if (live) return rec.current?.stop()
    setErr('')
    setText('')
    last.current = null
    setLive(true)
    buzz(12)
    rec.current = listen({
      text: setText,
      end: (guesses, error) => {
        setLive(false)
        if (error) setErr(error)
        else void rate(guesses, false)
      },
    })
  }
  const dontKnow = () => {
    rec.current?.cancel()
    answerPrompt(p.id, { score: 0, feedback: "No problem, that's how you learn it. Play it, then say it back.", fixed: '', heard: '' })
  }

  return (
    <>
      {typing ? (
        <>
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Type it in Spanish" aria-label="Your answer in Spanish"
            lang="es-AR" autoComplete="off" autoCorrect="off" spellCheck={false} disabled={busy} />
          <div className="row">
            <button className="btn pri wide" disabled={busy || !text.trim() || !s.online} onClick={() => rate([text.trim()], true)}>
              {busy ? <><span className="spin" />Rating…</> : 'Check my answer'}
            </button>
          </div>
        </>
      ) : (
        <div className="talk">
          <button className={`mic ${live ? 'live' : ''}`} aria-label={live ? 'Stop' : 'Record your answer'} disabled={busy || !s.online} onClick={mic}>
            {busy ? <span className="spin" /> : <Icon n={live ? 'stop' : 'mic'} />}
          </button>
          <div className="live-text" lang="es-AR" aria-live="polite">{text || (live ? 'Listening…' : 'Tap and say it in Spanish')}</div>
          {busy && <div className="mute">Rating how you said it…</div>}
        </div>
      )}
      {!s.online && <p className="hint err">You're offline. Ratings need the internet.</p>}
      {err && <p className="hint err" role="alert">{err}</p>}
      {err && last.current && !busy && !live && (
        <div className="row"><button className="btn wide" onClick={() => rate(last.current!.heard, last.current!.typed)}>Try the rating again</button></div>
      )}
      <div className="row alts">
        <button className="btn" disabled={busy} onClick={dontKnow}>I don't know</button>
        {canListen && (
          <button className="btn" disabled={busy} onClick={() => { rec.current?.cancel(); setLive(false); setText(''); setErr(''); last.current = null; setTyping(!typing) }}>
            <Icon n={typing ? 'mic' : 'pen'} />{typing ? 'Say it' : 'Type it'}
          </button>
        )}
      </div>
    </>
  )
}

const Play = ({ es }: { es: string }) => (
  <div className="row">
    <button className="btn" onClick={() => say(es)}><Icon n="play" />Play</button>
    <button className="btn" onClick={() => say(es, true)}><Icon n="slow" />Slowly</button>
  </div>
)

function Result({ p, r, last }: { p: Prompt; r: Rating; last: boolean }) {
  const lv = level(r.score)
  return (
    <div className="tile result">
      <div className="mark" role="status">
        {r.score > 0 && <span className={`badge s${lv}`}><span>{r.score}<small>/10</small></span></span>}
        <b>{r.score > 0 ? VERDICT[lv] : "Here's how"}</b>
      </div>
      {r.feedback && <p>{r.feedback}</p>}
      <div className="said model">
        <h3>How an Argentine says it</h3>
        <div className="es" lang="es-AR">{p.es}</div>
        <div className="mute">{p.tip}</div>
        <Play es={p.es} />
      </div>
      {r.heard && (
        <div className="said">
          <h3>What I heard you say</h3>
          <div lang="es-AR">{r.heard}</div>
        </div>
      )}
      {r.fixed && r.fixed !== p.es && (
        <div className="said">
          <h3>Your version, put right</h3>
          <div className="es" lang="es-AR">{r.fixed}</div>
          <Play es={r.fixed} />
        </div>
      )}
      <button className="btn wide" onClick={retryPrompt}><Icon n={canListen ? 'mic' : 'pen'} />Try again</button>
      <button className="btn pri wide big" onClick={nextPrompt}>{last ? 'Finish' : 'Next'}</button>
    </div>
  )
}
