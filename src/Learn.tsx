import { useEffect, useRef, useState } from 'react'
import { level } from '../shared/learn.ts'
import { sameAnswer } from '../shared/match.ts'
import { topicName } from '../shared/prompts.ts'
import type { Prompt, Rating } from '../shared/types.ts'
import { Hints } from './Hints.tsx'
import { MakeMore } from './Home.tsx'
import { Icon } from './icons.tsx'
import { canListen, listen } from './listen.ts'
import { say } from './phrase.tsx'
import { answerPrompt, nextPrompt, notRelevant, promptById, rateAnswer, restoreAt, retryPrompt, saidIt, skipPrompt, savePrompt, savedId, startRound, submitAnswer, toggleRelevant, unsavePrompt, useStore, wordMeanings } from './store.ts'
import { buzz, openSheet, toast } from './ui.tsx'
import { Words } from './Words.tsx'

export const VERDICT = ['Not quite', 'Nearly there', '¡Muy bien!']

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
  const answered = Boolean(r.result || r.pending)
  const liked = s.votes[p.id] === 1
  return (
    <>
    <div className="learn">
      <div className="learn-top"><span>Question {r.i + 1} of {r.ids.length}</span></div>
      <div className="bar"><i style={{ width: `${((r.i + (answered ? 1 : 0)) / r.ids.length) * 100}%` }} /></div>
      <div className="tile" key={p.id}>
        <span className="chip">{topicName(p.topic)}</span>
        <p className="ask">How would you say… <span>· stuck? tap a word</span></p>
        <div className="q"><Hints en={p.en} es={p.es} /></div>
        <Votes liked={liked} like={() => toggleRelevant(p.id)} reject={() => toast("Won't ask that again", notRelevant(p.id))}
          next={answered ? undefined : skipPrompt} />
        {!answered && <Answer key={p.id} warm={p} submit={(text, typed) => submitAnswer(p, text, typed)}
          dontKnow={() => answerPrompt(p.id, { score: 0, feedback: "No problem, that's how you learn it. Play it, then say it back.", fixed: '', heard: '' })} />}
      </div>
    </div>
    {answered && <Result p={p} r={r.result} said={r.pending ?? null} last={r.i + 1 === r.ids.length} />}
    </>
  )
}

function SaveButton({ p }: { p: Prompt }) {
  const s = useStore()
  const saved = s.book.includes(savedId(p.id))
  const save = () => { buzz(12); savePrompt(p); toast('Saved to your book', () => unsavePrompt(p)) }
  const unsave = () => {
    const at = s.book.indexOf(savedId(p.id))
    buzz(12)
    unsavePrompt(p)
    toast('Removed from your book', () => { savePrompt(p); restoreAt(savedId(p.id), at) })
  }
  return <button className={`btn ${saved ? 'on' : ''}`} aria-pressed={saved} onClick={saved ? unsave : save}><Icon n={saved ? 'check' : 'book'} />{saved ? 'In my book' : 'Save to book'}</button>
}

/** Say it or type it. `warm` is the phrase shown afterwards, so its word meanings are ready. */
export function Answer({ warm, submit, dontKnow }: { warm: { es: string; en: string }; submit: (text: string, typed: boolean) => void; dontKnow: () => void }) {
  const s = useStore()
  const [typing, setTyping] = useState(!canListen)
  const [text, setText] = useState('')
  const [live, setLive] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const micBtn = useRef<HTMLButtonElement>(null)
  const rec = useRef<ReturnType<typeof listen> | null>(null)
  useEffect(() => () => rec.current?.cancel(), [])
  // have the answer's word meanings ready by the time it is shown
  useEffect(() => { wordMeanings(warm.es, warm.en).catch(() => {}) }, [warm.es])

  const mic = () => {
    if (live) return rec.current?.stop()
    setErr('')
    setText('')
    setLive(true)
    buzz(12)
    const loud = (n: number) => micBtn.current?.style.setProperty('--loud', n.toFixed(2))
    loud(0)
    rec.current = listen({
      level: loud, // straight to the button, so the screen isn't redrawn 16 times a second
      recorded: () => { setLive(false); setBusy(true) },
      end: (words, error) => {
        setLive(false)
        setBusy(false)
        if (error) setErr(error)
        else if (words) submit(words, false)
      },
    })
  }
  /** Throw the recording away: nothing is rated or counted, and you can go again. */
  const cancel = () => {
    rec.current?.cancel()
    setLive(false)
    setBusy(false)
    buzz(10)
  }

  return (
    <>
      {typing ? (
        <>
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Type it in Spanish" aria-label="Your answer in Spanish"
            lang="es-AR" autoComplete="off" autoCorrect="off" spellCheck={false} disabled={busy} />
          <div className="row">
            <button className="btn pri wide" disabled={busy || !text.trim() || !s.online} onClick={() => submit(text.trim(), true)}>
              Check my answer
            </button>
          </div>
        </>
      ) : (
        <div className="talk">
          <button ref={micBtn} className={`mic ${live ? 'live' : ''}`} aria-label={live ? 'Done' : 'Record your answer'} disabled={busy || !s.online} onClick={mic}>
            {busy ? <span className="spin" /> : <Icon n={live ? 'stop' : 'mic'} />}
          </button>
          <div className="live-text" lang="es-AR" aria-live="polite">{live ? 'Listening… tap when you\'re done' : busy ? 'Got it' : 'Tap and say it in Spanish'}</div>
          {busy && <div className="mute">Writing down your Spanish…</div>}
        </div>
      )}
      {!s.online && <p className="hint err">You're offline. Ratings need the internet.</p>}
      {err && <p className="hint err" role="alert">{err}</p>}
      {live || busy ? (
        <div className="row alts"><button className="btn" onClick={cancel}><Icon n="x" />Cancel</button></div>
      ) : <div className="row alts">
        <button className="btn" onClick={dontKnow}>I don't know</button>
        {canListen && (
          <button className="btn" onClick={() => { setText(''); setErr(''); setTyping(!typing) }}>
            <Icon n={typing ? 'mic' : 'pen'} />{typing ? 'Say it' : 'Type it'}
          </button>
        )}
      </div>}
    </>
  )
}

/** Next just moves on: nothing is scored or remembered. */
export const Votes = ({ liked, like, reject, next }: { liked: boolean; like: () => void; reject: () => void; next?: () => void }) => (
  <div className="votes">
    <button className={`btn ${liked ? 'on' : ''}`} aria-pressed={liked} onClick={() => { buzz(10); like() }}><Icon n="check" />Relevant</button>
    <button className="btn" onClick={() => { buzz(10); reject() }}><Icon n="x" />Not relevant</button>
    {next && <button className="btn" onClick={() => { buzz(10); next() }}>Next<Icon n="next" /></button>}
  </div>
)

/** For when you said it right but were misheard. */
export const SaidThis = ({ onClick }: { onClick: () => void }) => (
  <div className="row"><button className="btn" onClick={() => { buzz(12); onClick() }}><Icon n="check" />I said this</button></div>
)

const Play = ({ es }: { es: string }) => (
  <div className="row">
    <button className="btn" onClick={() => say(es)}><Icon n="play" />Play</button>
    <button className="btn" onClick={() => say(es, true)}><Icon n="slow" />Slowly</button>
  </div>
)

const bare = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '')
/** The English you were asked for, with the words your answer left out in bold. */
function Needed({ en, means }: { en: string; means: string }) {
  const had = new Set(means.split(/\s+/).map(bare))
  return <>{en.split(' ').map((w, i) => <span key={i}>{i > 0 && ' '}{had.has(bare(w)) ? w : <b>{w}</b>}</span>)}</>
}

/** Offer to skip once a rating has taken this long */
const SLOW_MS = 10_000

/** Asks ChatGPT for the rating while you already have the answer. Also picks up where it left off if you closed the app. */
export function Rate<T extends Rating>({ said, stuck, ask, done }: { said: { heard: string; typed: boolean }; stuck: (yes: boolean) => void; ask: () => Promise<T>; done: (r: T) => void }) {
  const [err, setErr] = useState('')
  const [n, setN] = useState(0)
  useEffect(() => {
    let here = true
    setErr('')
    stuck(false)
    const slow = setTimeout(() => stuck(true), SLOW_MS)
    ask().then((r) => {
      if (!here) return
      done(r)
    }, (e: Error) => {
      if (!here) return
      stuck(true)
      setErr(navigator.onLine ? `Couldn't get a rating: ${e.message}` : "You're offline, so it can't be rated yet.")
    })
    return () => { here = false; clearTimeout(slow) }
  }, [said, n])
  return err ? (
    <div role="alert"><p className="hint err">{err}</p><button className="btn wide" onClick={() => setN(n + 1)}>Try the rating again</button></div>
  ) : <div className="mark" role="status"><span className="badge wait"><span className="spin" /></span><b>Rating it…</b></div>
}

function Result({ p, r, said, last }: { p: Prompt; r: Rating | null; said: { heard: string; typed: boolean } | null; last: boolean }) {
  const [stuck, setStuck] = useState(false)
  const lv = level(r?.score ?? 0)
  const heard = r?.heard ?? said?.heard
  // right, but not word for word the app's version
  const another = r && lv === 2 && !r.fixed && !sameAnswer(r.heard, p.es, true)
  const mine = heard && (
    <div className="said">
      <h3>What I heard you say</h3>
      <div><Words es={heard} like={p.es} /></div>
      {r?.means && lv < 2 && (
        <dl className="means">
          <dt>That means</dt><dd>{r.means}</dd>
          <dt>You needed</dt><dd><Needed en={p.en} means={r.means} /></dd>
        </dl>
      )}
    </div>
  )
  return (
    <>
    <div className="tile result">
      {!r ? said && <Rate said={said} stuck={setStuck} ask={() => rateAnswer(p.id, [said.heard], said.typed)}
        done={(x) => { buzz(level(x.score) === 2 ? 15 : [30, 50, 30]); answerPrompt(p.id, x) }} /> : <div className="mark" role="status">
        {r.score > 0 && <span className={`badge s${lv}`}><span>{r.score}<small>/10</small></span></span>}
        <b>{r.score > 0 ? VERDICT[lv] : "Here's how"}</b>
      </div>}
      {r?.feedback && <p>{r.feedback}</p>}
      {r?.means && mine /* first when it explains what went wrong */}
      <div className="said model">
        <h3>{another ? <><b className="yours">Yours is right.</b> Another way to say it</> : 'One way to say it'} <span>· tap a word</span></h3>
        <div className="es"><Words es={p.es} en={p.en} /></div>
        <div className="mute">{p.tip}</div>
        <Play es={p.es} />
        {r && r.heard && lv < 2 && <SaidThis onClick={() => toast('Counted as right', saidIt(p))} />}
      </div>
      {!r?.means && mine}
      <div className="row alts">
        <button className="btn" onClick={retryPrompt}><Icon n={canListen ? 'mic' : 'pen'} />Try again</button>
        <SaveButton p={p} />
      </div>
    </div>
    <div className="next-bar">
      {!r && stuck
        ? <button className="btn wide big" onClick={skipPrompt}>Skip, don't count it</button>
        : <button className="btn pri wide big" disabled={!r} onClick={nextPrompt}>{last ? 'Finish' : 'Next'}</button>}
    </div>
    </>
  )
}
