import { useEffect, useState } from 'react'
import type { Explanation, Phrase } from '../shared/types.ts'
import { Icon } from './icons.tsx'
import { speak } from './speech.ts'
import { addBook, byId, deleteMine, explain, getState, inBook, isMine, removeBook, restoreAt, useStore } from './store.ts'
import { ask, buzz, closeSheet, openSheet, toast } from './ui.tsx'
import { Words } from './Words.tsx'

let warned = false
export function say(text: string, slow = false) {
  const r = speak(text, slow)
  if (r === 'unavailable') toast("Audio isn't available on this device")
  if (r === 'novoice' && !warned) { warned = true; toast('Your phone has no voice for this accent, so this is the closest one. See Settings') }
}

export function add(id: string) {
  if (inBook(id)) return
  buzz(12)
  addBook(id)
  toast('Added to your book', () => removeBook(id))
}

export function remove(id: string) {
  const p = byId(id)
  if (isMine(id)) {
    ask(`Delete "${p?.es}"? It's your own phrase, so it can't be brought back.`, 'Delete phrase', () => {
      buzz(12)
      deleteMine(id)
      toast('Phrase deleted')
    })
    return
  }
  const pos = getState().book.indexOf(id)
  buzz(12)
  removeBook(id)
  toast('Removed from your book', () => restoreAt(id, pos))
}

export const PlayButtons = ({ p }: { p: Phrase }) => (
  <>
    <button className="btn icon" aria-label="Play" onClick={() => say(p.es)}><Icon n="play" /></button>
    <button className="btn icon" aria-label="Play slowly" onClick={() => say(p.es, true)}><Icon n="slow" /></button>
  </>
)

export function BookButton({ id }: { id: string }) {
  const s = useStore()
  return s.book.includes(id) ? (
    <button className="btn add on" aria-pressed="true" onClick={() => remove(id)}><Icon n="check" />In my book</button>
  ) : (
    <button className="btn add" aria-pressed="false" onClick={() => add(id)}><Icon n="plus" />Add to book</button>
  )
}

export function Meta({ p }: { p: Partial<Phrase> }) {
  const rows = []
  if (p.std && p.std !== p.es) rows.push(<span key="s"><b>Standard:</b> {p.std}</span>)
  if (p.pr) rows.push(<span key="p"><b>Tip:</b> {p.pr}</span>)
  if (p.note) rows.push(<span key="n">{p.note}</span>)
  return rows.length ? <div className="meta">{rows}</div> : null
}

/** A phrase: Spanish and English only. Tap to open the details. */
export function PhraseCard({ p, lib }: { p: Phrase; lib?: boolean }) {
  const [open, setOpen] = useState(false)
  const s = useStore()
  const mine = isMine(p.id)
  const inB = s.book.includes(p.id)
  return (
    <div className={`card ${open ? 'open' : ''}`} data-card={p.id}>
      <div className="line" role="button" tabIndex={0} aria-expanded={open}
        onClick={() => setOpen(!open)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpen(!open))}>
        <div className="txt">
          <div className="es">{open ? <Words es={p.es} en={p.en} /> : p.es}</div>
          <div className="en">{p.en}</div>
        </div>
        <button className="btn icon round" aria-label="Play" onClick={(e) => { e.stopPropagation(); say(p.es) }}><Icon n="play" /></button>
        {lib && (
          <button className={`btn icon round ${inB ? 'on' : ''}`} aria-label={inB ? 'In my book' : 'Add to my book'} aria-pressed={inB}
            onClick={(e) => { e.stopPropagation(); inB ? remove(p.id) : add(p.id) }}><Icon n={inB ? 'check' : 'plus'} /></button>
        )}
      </div>
      {open && (
        <div className="more">
          <Meta p={p} />
          <div className="row">
            <button className="btn" onClick={() => say(p.es, true)}><Icon n="slow" />Slowly</button>
            <button className="btn" onClick={() => openSheet(<Explain p={p} />)} disabled={!s.aiReady && !s.explanations[p.id]}><Icon n="info" />Explain</button>
            {inB && !lib && (
              <button className="btn ghost" onClick={() => remove(p.id)}><Icon n={mine ? 'trash' : 'x'} />{mine ? 'Delete' : 'Remove'}</button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** Long-press menu for any phrase. */
export function phraseSheet(id: string) {
  const p = byId(id)
  if (!p) return
  buzz(20)
  openSheet(<PhraseActions p={p} />)
}

function PhraseActions({ p }: { p: Phrase }) {
  const s = useStore()
  const inB = s.book.includes(p.id)
  return (
    <>
      <h3>{p.es}</h3>
      <div className="mute">{p.en}</div>
      <div className="list">
        <button className="btn" onClick={() => say(p.es)}><Icon n="play" />Play</button>
        <button className="btn" onClick={() => say(p.es, true)}><Icon n="slow" />Play slowly</button>
        <button className="btn" onClick={() => openSheet(<Explain p={p} />)} disabled={!s.aiReady && !s.explanations[p.id]}>
          <Icon n="info" />Explain more{!s.aiReady && !s.explanations[p.id] ? ' (needs AI)' : ''}
        </button>
        {inB ? (
          <button className="btn" onClick={() => { closeSheet(); remove(p.id) }}><Icon n={isMine(p.id) ? 'trash' : 'x'} />{isMine(p.id) ? 'Delete phrase' : 'Remove from my book'}</button>
        ) : (
          <button className="btn" onClick={() => { closeSheet(); add(p.id) }}><Icon n="plus" />Add to my book</button>
        )}
        <button className="btn" onClick={() => { navigator.clipboard?.writeText(p.es).then(() => toast('Copied'), () => toast("Couldn't copy")); closeSheet() }}>
          <Icon n="copy" />Copy the Spanish
        </button>
      </div>
    </>
  )
}

function Explain({ p }: { p: Phrase }) {
  const cached = getState().explanations[p.id]
  const [e, setE] = useState<Explanation | null>(cached ?? null)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (e) return
    explain(p.id).then(setE, (x: Error) => setErr(x.message))
  }, [p.id])
  return (
    <>
      <h3>{p.es}</h3>
      <div className="mute">{p.en}</div>
      {!e && !err && <p className="loading"><span className="spin" />Asking for the full story…</p>}
      {err && <p className="hint err">{err}</p>}
      {e && (
        <div className="explain">
          <h4>What it means</h4><p>{e.meaning}</p>
          <h4>When to use it</h4><p>{e.usage}</p>
          {e.origin && <><h4>Where it comes from</h4><p>{e.origin}</p></>}
          {e.examples.length > 0 && <h4>Examples</h4>}
          {e.examples.map((x, i) => (
            <div className="example" key={i}>
              <button className="btn icon" aria-label="Play example" onClick={() => say(x.es)}><Icon n="play" /></button>
              <div><b><Words es={x.es} en={x.en} /></b><div className="mute">{x.en}</div></div>
            </div>
          ))}
        </div>
      )}
      <div className="list"><button className="btn" onClick={closeSheet}>Done</button></div>
    </>
  )
}
