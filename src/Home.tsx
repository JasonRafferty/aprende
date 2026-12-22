import { useMemo, useState } from 'react'
import { cardStates } from '../shared/learn.ts'
import { TOPICS } from '../shared/prompts.ts'
import { Icon } from './icons.tsx'
import { generatePrompts, pool, roundOpen, startRound, startTalk, talkOpen, useStore, type Source } from './store.ts'
import { closeSheet, openSheet } from './ui.tsx'

/** Start learning, pick up where you left off, review what's due, or choose a topic. */
export function Home({ go }: { go: (t: string) => void }) {
  const s = useStore()
  const open = roundOpen(s)
  const due = useMemo(() => pool('due', s).length, [s])
  const talk = talkOpen(s)
  const seen = useMemo(() => cardStates(s.attempts), [s.attempts])
  const start = (src: Source) => { startRound(src); go('learn') }
  return (
    <div className="hub">
      {open && (
        <button className="resume" onClick={() => go('learn')}>
          <Icon n="play" />
          <span><b>Carry on</b><small>Question {open.i + 1} of {open.ids.length}</small></span>
        </button>
      )}
      <button className="start" onClick={() => start('mix')}>
        <span className="ico"><Icon n="mic" /></span>
        <span><b>Start learning</b><small>10 everyday phrases to say out loud</small></span>
      </button>
      <div className="cats">
        <button className="cat" disabled={!due} onClick={() => start('due')}><b>Review</b><span>{due ? `${due} due again` : 'Nothing due yet'}</span></button>
        <button className="cat" onClick={() => { if (!talk) startTalk(); go('talk') }}><b>Conversation</b><span>{talk ? `Carry on, ${talk.i + 1} of ${talk.ids.length}` : 'Chat back and forth'}</span></button>
      </div>
      <button className="btn wide big" disabled={!s.online} onClick={() => openSheet(<MakeMore started={() => go('learn')} />)}><Icon n="spark" />Make 10 more with ChatGPT</button>
      <h3 className="group">Topics</h3>
      <div className="topic-list">
        {TOPICS.map((t) => {
          const qs = pool(`topic:${t.id}`, s)
          const done = qs.filter((p) => seen.has(p.id)).length
          return (
            <button className="topic" key={t.id} disabled={!qs.length} onClick={() => start(`topic:${t.id}`)}>
              <span><b>{t.name}</b><small>{done} of {qs.length} tried</small></span>
              <span className="track"><i style={{ width: `${qs.length ? (done / qs.length) * 100 : 0}%` }} /></span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Ask ChatGPT for ten more, about anything you like. */
export function MakeMore({ started }: { started: () => void }) {
  const s = useStore()
  const [about, setAbout] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const make = async () => {
    if (busy) return
    setBusy(true); setErr('')
    try {
      await generatePrompts(about.trim())
      closeSheet()
      started()
    } catch (e) {
      setErr(`Couldn't make new phrases: ${(e as Error).message}`)
      setBusy(false)
    }
  }
  return (
    <>
      <h3>Make 10 more</h3>
      <label htmlFor="about">What about? <span className="mute">(optional)</span></label>
      <input id="about" type="text" value={about} onChange={(e) => setAbout(e.target.value)} placeholder="e.g. football, at the airport"
        autoComplete="off" enterKeyHint="go" disabled={busy} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void make() } }} />
      <p className="hint">Leave it empty for a mix, based on what you mark relevant and what you find hard.</p>
      {err && <p className="hint err" role="alert">{err}</p>}
      <div className="list">
        <button className={`btn pri ${busy ? 'busy' : ''}`} disabled={!s.online} onClick={make}>{busy ? <><span className="spin" />Writing them…</> : <><Icon n="spark" />Make them</>}</button>
      </div>
    </>
  )
}
