import { useEffect, useState } from 'react'
import { level } from '../shared/learn.ts'
import { sameAnswer } from '../shared/match.ts'
import type { Line, TalkRating } from '../shared/types.ts'
import { Hints } from './Hints.tsx'
import { Icon } from './icons.tsx'
import { Answer, Rate, SaidThis, VERDICT, Votes } from './Learn.tsx'
import { canListen } from './listen.ts'
import { say } from './phrase.tsx'
import { carryOnTalk, nextTalk, notRelevantTalk, rateTalk, retryTalk, saidItInTalk, sayInTalk, startTalk, talkId, talkRated, toggleRelevant, useStore, type Turn } from './store.ts'
import { hush } from './speech.ts'
import { buzz, toast } from './ui.tsx'
import { Words } from './Words.tsx'

const HELP: TalkRating = { score: 0, feedback: 'No problem. Here is one way to reply: play it, then say it back.', fixed: '', heard: '', next: null }

/** Someone says something in Spanish, you reply, and they may ask you something back. */
export function Talk({ home }: { home: () => void }) {
  const { talk: t, votes } = useStore()
  const [stuck, setStuck] = useState(false)
  const turn = t?.turns.at(-1)
  if (!t || !turn) {
    const good = t?.scores.filter((n) => level(n) === 2).length ?? 0
    return (
      <div className="learn">
        <div className="tile done">
          {t?.scores.length ? <><div className="es">{good} / {t.scores.length}</div><p>replies said well.</p></> : <p>Ready for a chat?</p>}
        </div>
        <button className="btn pri wide big" onClick={startTalk}>¡Dale! {t ? 'More conversations' : 'Start talking'}</button>
        <button className="btn ghost wide" onClick={home}>Back to home</button>
      </div>
    )
  }
  const { said, result: r } = turn
  const lv = level(r?.score ?? 0)
  const last = t.i + 1 === t.ids.length
  return (
    <>
      <div className="learn">
        <div className="learn-top"><span>Conversation {t.i + 1} of {t.ids.length}</span></div>
        <div className="bar"><i style={{ width: `${((t.i + (r && !r.next ? 1 : 0)) / t.ids.length) * 100}%` }} /></div>
        <Votes liked={votes[talkId(t.ids[t.i])] === 1} like={() => toggleRelevant(talkId(t.ids[t.i]))}
          reject={() => toast("Won't ask that again", notRelevantTalk())} next={nextTalk} />
        <div className="chat">
          {t.turns.slice(0, -1).map((x, i) => <Past key={i} turn={x} />)}
          <Bubble key={`${t.i}-${t.turns.length}`} line={turn.line} aloud={!said && !r} />
          {said && <div className="bubble me now"><Words es={said.heard} /></div>}
        </div>
        {!said && !r && (
          <div className="tile">
            <Answer key={`${t.i}-${t.turns.length}`} warm={turn.line.reply} submit={sayInTalk} dontKnow={() => talkRated(null, HELP)} />
          </div>
        )}
      </div>
      {(said || r) && (
        <>
          <div className="tile result">
            {!r ? said && <Rate said={said} stuck={setStuck} ask={rateTalk} done={(x) => { buzz(level(x.score) === 2 ? 15 : [30, 50, 30]); talkRated(said, x) }} /> : (
              <div className="mark" role="status">
                {r.score > 0 && <span className={`badge s${lv}`}><span>{r.score}<small>/10</small></span></span>}
                <b>{r.score > 0 ? VERDICT[lv] : "Here's how"}</b>
              </div>
            )}
            {r?.feedback && <p>{r.feedback}</p>}
            {r?.means && <dl className="means first"><dt>You said</dt><dd>{r.means}</dd></dl>}
            {r && !sameAnswer(r.heard, turn.line.reply.es, true) && <Say title={r.score > 0 ? 'Another way to reply' : 'One way to reply'} es={turn.line.reply.es} en={turn.line.reply.en} misheard={said && lv < 2 ? saidItInTalk : undefined} />}
            <div className="row alts">
              <button className="btn" onClick={retryTalk}><Icon n={canListen ? 'mic' : 'pen'} />Try again</button>
            </div>
          </div>
          <div className="next-bar">
            {!r && stuck ? <button className="btn wide big" onClick={nextTalk}>Skip, don't count it</button>
              : r?.next ? <button className="btn pri wide big" onClick={carryOnTalk}>Hear their reply</button>
              : <button className="btn pri wide big" disabled={!r} onClick={nextTalk}>{last ? 'Finish' : 'Next conversation'}</button>}
          </div>
        </>
      )}
    </>
  )
}

/** What they said. The English stays hidden until you ask for it. */
function Bubble({ line, aloud }: { line: Line; aloud: boolean }) {
  const [en, setEn] = useState(false)
  // They speak as soon as they appear, unless you've already replied. Leaving stops them.
  useEffect(() => {
    if (!aloud) return
    const t = setTimeout(() => say(line.es), 300)
    return () => { clearTimeout(t); hush() }
  }, [])
  return (
    <div className="bubble now">
      <div className="es"><Words es={line.es} en={line.en} /></div>
      {en ? <div className="mute"><Hints en={line.en} es={line.es} /></div> : <div className="mute">Tap a word to see what it means</div>}
      <div className="row">
        <button className="btn" onClick={() => say(line.es)}><Icon n="play" />Play</button>
        <button className="btn" onClick={() => say(line.es, true)}><Icon n="slow" />Slowly</button>
        <button className="btn ghost" aria-pressed={en} onClick={() => setEn(!en)}>{en ? 'Hide English' : 'English'}</button>
      </div>
    </div>
  )
}

const Past = ({ turn: { line, said, result } }: { turn: Turn }) => (
  <>
    <div className="bubble"><Words es={line.es} en={line.en} /></div>
    {said && <div className="bubble me">{said.heard}{result && <small>{result.score}/10</small>}</div>}
  </>
)

const Say = ({ title, es, en, misheard }: { title: string; es: string; en?: string; misheard?: () => void }) => (
  <div className="said">
    <h3>{title} <span>· tap a word</span></h3>
    <div className="es"><Words es={es} en={en} /></div>
    {en && <div className="mute">{en}</div>}
    <div className="row">
      <button className="btn" onClick={() => say(es)}><Icon n="play" />Play</button>
      <button className="btn" onClick={() => say(es, true)}><Icon n="slow" />Slowly</button>
    </div>
    {misheard && <SaidThis onClick={misheard} />}
  </div>
)
