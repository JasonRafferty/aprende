import { useRef, useState } from 'react'
import type { Phrase } from '../shared/types.ts'
import { Icon } from './icons.tsx'
import { Meta, PhraseCard, say } from './phrase.tsx'
import { allCats, bookPhrases, checkPhrase, lookup, saveMine, useStore } from './store.ts'
import { buzz, toast } from './ui.tsx'

type Draft = Omit<Phrase, 'id'>

export function MyBook({ go }: { go: (t: string) => void }) {
  const s = useStore()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [found, setFound] = useState<Draft | null>(null)
  const [manual, setManual] = useState(false)
  const inp = useRef<HTMLInputElement>(null)

  const find = async () => {
    const t = text.trim()
    if (!t) { inp.current?.focus(); return toast('Type a phrase first') }
    if (busy) return
    setBusy(true); setFound(null); setManual(false)
    try {
      const { id: _id, ...r } = await lookup(t)
      setFound(r)
    } catch (e) {
      toast((e as Error).message.includes('fetch') ? "You're offline. Try again when connected" : "Couldn't look that up. Try again")
    } finally {
      setBusy(false)
    }
  }

  const list = bookPhrases(s)
  const groups = allCats(s).map((c) => [c.name, list.filter((p) => p.cat === c.id)] as const).filter(([, ps]) => ps.length)
  const aiOk = s.aiReady && s.online

  return (
    <>
      <h2>My Book</h2>
      <div className="panel">
        <b>How do Argentines say…?</b>
        <p className="mute" style={{ margin: 'var(--s1) 0 0' }}>Type it in English or Spanish. ChatGPT gives you the Rioplatense way to say it, not a word-for-word translation.</p>
        <input ref={inp} type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. I'm running late"
          autoComplete="off" enterKeyHint="go" aria-label="Phrase to look up" style={{ marginTop: 'var(--s3)' }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void find() } }} />
        <div className="row">
          <button className={`btn ${manual || found ? '' : 'pri'} ${busy ? 'busy' : ''}`} onClick={find} disabled={!aiOk}>
            {busy ? <><span className="spin" />Looking it up…</> : <><Icon n="spark" />Find the Argentine version</>}
          </button>
          <button className="btn" onClick={() => { setManual(true); setFound(null) }}><Icon n="pen" />Add by hand</button>
        </div>
        {!aiOk && <p className="hint">{s.online ? 'ChatGPT isn’t signed in on the server yet.' : 'You’re offline.'} You can still add phrases by hand.</p>}
        {found && <Found d={found} onDone={() => { setFound(null); setText('') }} />}
        {manual && <Manual aiOk={aiOk} onDone={() => setManual(false)} />}
      </div>
      {groups.length ? groups.map(([name, ps]) => (
        <section key={name}><h2>{name}</h2>{ps.map((p) => <PhraseCard key={p.id} p={p} />)}</section>
      )) : (
        <div className="empty">
          <h2>Your book is empty</h2>
          <p>Pick phrases from the Library, or look one up above.</p>
          <button className="btn pri" onClick={() => go('library')}>Browse the Library</button>
        </div>
      )}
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
      <div className="es">{d.es}</div>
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
