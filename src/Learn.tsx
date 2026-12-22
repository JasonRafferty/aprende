import { useEffect, useRef, useState } from 'react'
import { level } from '../shared/learn.ts'
import { topicName } from '../shared/prompts.ts'
import type { Prompt, Rating } from '../shared/types.ts'
import { MakeMore } from './Home.tsx'
import { Icon } from './icons.tsx'
import { canListen, listen } from './listen.ts'
import { say } from './phrase.tsx'
import { answerPrompt, nextPrompt, notRelevant, promptById, rateAnswer, retryPrompt, savePrompt, savedId, startRound, toggleRelevant, unsavePrompt, useStore } from './store.ts'
import { buzz, openSheet, toast } from './ui.tsx'
import { Words } from './Words.tsx'

const VERDICT = ['Not quite', 'Nearly there', '¡Muy bien!']

/** How would you say this? Say it out loud, get a rating, hear the answer. */
export function Learn({ home }: { home: () => void }) {
  const s = useStore()
  const r = s.round
  const id = r?.ids[r.i]
  const p = id ? promptById(id, s) : undefined

  if (!r || !p) {
    const good = r?.scores.filter((n) => level(n) === 2).length ?? 0
    return (
      <div className="learn">
        <div className="tile done">
          {r?.scores.length ? (
            <>
              <div className="es">{good} / {r.scores.length}</div>
              <p>said well. Anything you missed will come back for review.</p>
            </>
          ) : <p>No questions here right now.</p>}
        </div>
        <button className="btn pri wide big" onClick={() => startRound('mix')}>¡Dale! Another set</button>
        <button className="btn wide" disabled={!s.online} onClick={() => openSheet(<MakeMore started={() => {}} />)}><Icon n="spark" />Make 10 more with ChatGPT</button>
        <button className="btn ghost wide" onClick={home}>Back to home</button>
      </div>
    )
  }
  const liked = s.votes[p.id] === 1
  return (
    <div className="learn">
      <div className="learn-top"><span>Question {r.i + 1} of {r.ids.length}</span></div>
      <div className="bar"><i style={{ width: `${((r.i + (r.result ? 1 : 0)) / r.ids.length) * 100}%` }} /></div>
      <div className="tile">
        <span className="chip">{topicName(p.topic)}</span>
        <p className="ask">How would you say…</p>
        <div className="q">{p.en}</div>
        <div className="votes">
          <button className={`btn ${liked ? 'on' : ''}`} aria-pressed={liked} onClick={() => { buzz(10); toggleRelevant(p.id) }}><Icon n="check" />Relevant</button>
          <button className="btn" onClick={() => { buzz(10); toast("Won't ask that again", notRelevant(p.id)) }}><Icon n="x" />Not relevant</button>
        </div>
        {!r.result && <Answer key={p.id} p={p} />}
      </div>
      {r.result && <Result p={p} r={r.result} last={r.i + 1 === r.ids.length} />}
    </div>
  )
}

function SaveButton({ p }: { p: Prompt }) {
  const s = useStore()
  const saved = s.book.includes(savedId(p.id))
  const save = () => { buzz(12); savePrompt(p); toast('Saved to your book', () => unsavePrompt(p)) }
  const unsave = () => { buzz(12); unsavePrompt(p); toast('Removed from your book', () => savePrompt(p)) }
  return <button className={`btn ${saved ? 'on' : ''}`} aria-pressed={saved} onClick={saved ? unsave : save}><Icon n={saved ? 'check' : 'book'} />{saved ? 'In my book' : 'Save to book'}</button>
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
      recorded: () => { setLive(false); setBusy(true) },
      end: (words, error) => {
        setLive(false)
        setBusy(false)
        if (error) setErr(error)
        else if (words) { setText(words); void rate([words], false) }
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
          <div className="live-text" lang="es-AR" aria-live="polite">{text || (live ? 'Listening…' : busy ? 'Got it' : 'Tap and say it in Spanish')}</div>
          {busy && <div className="mute">{text ? 'Rating how you said it…' : 'Writing down your Spanish…'}</div>}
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
        <h3>How an Argentine says it <span>· tap a word</span></h3>
        <div className="es"><Words es={p.es} en={p.en} /></div>
        <div className="mute">{p.tip}</div>
        <Play es={p.es} />
      </div>
      {r.heard && (
        <div className="said">
          <h3>What I heard you say</h3>
          <div><Words es={r.heard} /></div>
        </div>
      )}
      {r.fixed && r.fixed !== p.es && (
        <div className="said">
          <h3>Your version, put right</h3>
          <div className="es"><Words es={r.fixed} /></div>
          <Play es={r.fixed} />
        </div>
      )}
      <div className="row alts">
        <button className="btn" onClick={retryPrompt}><Icon n={canListen ? 'mic' : 'pen'} />Try again</button>
        <SaveButton p={p} />
      </div>
      <button className="btn pri wide big" onClick={nextPrompt}>{last ? 'Finish' : 'Next'}</button>
    </div>
  )
}
