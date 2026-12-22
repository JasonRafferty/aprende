import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { Phrase } from '../shared/types.ts'
import { Icon } from './icons.tsx'
import { Meta, PhraseCard, say } from './phrase.tsx'
import { allCats, bookPhrases, checkPhrase, lookup, pool, saveMine, startRound, useStore } from './store.ts'
import { buzz, closeSheet, openSheet, toast } from './ui.tsx'
import { Words } from './Words.tsx'

type Draft = Omit<Phrase, 'id'>

/** Your phrases. Adding new ones lives behind the floating + button. */
export function MyBook({ go }: { go: (t: string) => void }) {
  const s = useStore()
  const list = bookPhrases(s)
  const groups = allCats(s).map((c) => [c.name, list.filter((p) => p.cat === c.id)] as const).filter(([, ps]) => ps.length)
  return (
    <>
      <div className="bar-row">
        <h2>My Book</h2>
        {pool('book', s).length > 0 && <button className="btn ghost" onClick={() => { startRound('book'); go('learn') }}>Practise</button>}
      </div>
      {groups.length ? groups.map(([name, ps]) => (
        <section key={name}><h3 className="group">{name}</h3>{ps.map((p) => <PhraseCard key={p.id} p={p} />)}</section>
      )) : (
        <div className="empty">
          <p>Nothing here yet.</p>
          <button className="btn pri" onClick={() => go('library')}>Browse the Library</button>
        </div>
      )}
      {createPortal(<button className="fab" aria-label="Add a phrase" onClick={() => openSheet(<AddSheet />)}><Icon n="plus" /></button>, document.body)}
      <div className="fab-space" />
    </>
  )
}

/** "How do Argentines say...?" plus adding by hand, in a bottom sheet. */
function AddSheet() {
  const s = useStore()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [found, setFound] = useState<Draft | null>(null)
  const [manual, setManual] = useState(false)
  const aiOk = s.aiReady && s.online
  const find = async () => {
    const t = text.trim()
    if (!t || busy) return
    setBusy(true); setFound(null)
    try {
      const { id: _id, ...r } = await lookup(t)
      setFound(r)
    } catch (e) {
      toast((e as Error).message.includes('fetch') ? "You're offline" : "Couldn't look that up. Try again")
    } finally {
      setBusy(false)
    }
  }
  if (manual) return <><h3>Add your own</h3><Manual aiOk={aiOk} onDone={closeSheet} /></>
  return (
    <>
      <h3>How do Argentines say…?</h3>
      <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type it in English"
        autoComplete="off" enterKeyHint="go" aria-label="Phrase to look up" autoFocus
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void find() } }} style={{ marginTop: 'var(--s3)' }} />
      {!found && (
        <div className="list">
          <button className={`btn pri ${busy ? 'busy' : ''}`} onClick={find} disabled={!aiOk || !text.trim()}>
            {busy ? <><span className="spin" />Asking ChatGPT…</> : <><Icon n="spark" />Find it</>}
          </button>
          <button className="btn ghost" onClick={() => setManual(true)}>I'll type it myself</button>
        </div>
      )}
      {!aiOk && <p className="hint">{s.online ? 'ChatGPT isn’t connected right now.' : 'You’re offline.'}</p>}
      {found && <Found d={found} onDone={() => { setFound(null); setText(''); closeSheet() }} />}
    </>
  )
}

function CatSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const s = useStore()
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      {allCats(s).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  )
}

function Found({ d, onDone }: { d: Draft; onDone: () => void }) {
  const [cat, setCat] = useState(d.cat)
  return (
    <div className="card inset">
      <div className="es"><Words es={d.es} en={d.en} /></div>
      <div className="en">{d.en}</div>
      <Meta p={d} />
      <label htmlFor="aicat">Situation</label>
      <CatSelect id="aicat" value={cat} onChange={setCat} />
      <div className="row">
        <button className="btn icon" aria-label="Play" onClick={() => say(d.es)}><Icon n="play" /></button>
        <button className="btn pri" onClick={() => { buzz(12); saveMine({ ...d, cat }); toast('Saved to your book'); onDone() }}><Icon n="plus" />Save to my book</button>
        <button className="btn ghost" onClick={onDone}>Discard</button>
      </div>
    </div>
  )
}

function Manual({ aiOk, onDone }: { aiOk: boolean; onDone: () => void }) {
  const [es, setEs] = useState('')
  const [en, setEn] = useState('')
  const [cat, setCat] = useState('saludos')
  const [note, setNote] = useState('')
  const [checking, setChecking] = useState(false)
  const [verdict, setVerdict] = useState<{ natural: boolean; es: string; comment: string } | null>(null)
  const ok = es.trim() && en.trim()
  const hint = ok ? 'Ready to save.' : !es.trim() && !en.trim() ? 'Spanish and English are both needed.' : !es.trim() ? 'Add the Argentine Spanish.' : 'Add the English meaning.'

  const check = async () => {
    setChecking(true); setVerdict(null)
    try { setVerdict(await checkPhrase(es.trim(), en.trim())) } catch { toast("Couldn't check that. Try again") }
    setChecking(false)
  }
  const save = () => {
    buzz(12)
    saveMine({ es: es.trim(), en: en.trim(), cat, note: note.trim() || undefined, std: '', pr: '' })
    toast('Saved to your book')
    onDone()
  }

  return (
    <div className="card inset">
      <b>Add a phrase by hand</b>
      <label htmlFor="f_es">Argentine Spanish</label>
      <input id="f_es" type="text" autoComplete="off" value={es} onChange={(e) => { setEs(e.target.value); setVerdict(null) }} placeholder="e.g. Llego tarde, boludo" />
      <label htmlFor="f_en">English meaning</label>
      <input id="f_en" type="text" autoComplete="off" value={en} onChange={(e) => setEn(e.target.value)} placeholder="e.g. I'm running late, mate" />
      <label htmlFor="f_cat">Situation</label>
      <CatSelect id="f_cat" value={cat} onChange={setCat} />
      <label htmlFor="f_note">Note <span className="mute">(optional)</span></label>
      <input id="f_note" type="text" autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} placeholder="When to use it" />
      <p className="hint">{hint}</p>
      {verdict && (
        <div className={`verdict ${verdict.natural && verdict.es === es.trim() ? 'good' : ''}`}>
          <b>{verdict.natural && verdict.es === es.trim() ? 'Sounds Argentine' : 'An Argentine would say:'}</b>
          {verdict.es !== es.trim() && <div className="es">{verdict.es}</div>}
          <div className="mute">{verdict.comment}</div>
          {verdict.es !== es.trim() && <button className="btn" onClick={() => { setEs(verdict.es); setVerdict(null) }}>Use this version</button>}
        </div>
      )}
      <div className="row">
        <button className="btn pri" onClick={save} disabled={!ok}>Save phrase</button>
        {aiOk && <button className={`btn ${checking ? 'busy' : ''}`} onClick={check} disabled={!ok}>{checking ? <><span className="spin" />Checking…</> : <><Icon n="spark" />Check with ChatGPT</>}</button>}
        <button className="btn ghost" onClick={onDone}>Cancel</button>
      </div>
    </div>
  )
}
