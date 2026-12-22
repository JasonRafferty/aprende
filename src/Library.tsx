import { useEffect, useRef } from 'react'
import { CATS, LIBRARY } from '../shared/phrases.ts'
import { Icon } from './icons.tsx'
import { PhraseCard } from './phrase.tsx'
import { addBook, getState, removeBook, restoreAt, useStore } from './store.ts'
import { buzz, toast } from './ui.tsx'

/** Lower case without accents, so "cafe" finds "café" */
const fold = (t: string) => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
const SEARCH = LIBRARY.map((p) => ({ p, text: fold(`${p.es} ${p.en} ${p.std}`) }))

/** Nine situation tiles; tap one to see its phrases. Search sits behind an icon. */
export function Library({ query, setQuery, cat, setCat, searching, setSearching, go }: {
  query: string; setQuery: (q: string) => void; cat: string | null; setCat: (c: string | null) => void
  searching: boolean; setSearching: (b: boolean) => void; go: (t: string) => void
}) {
  const s = useStore()
  const inp = useRef<HTMLInputElement>(null)
  const q = fold(query.trim())
  useEffect(() => {
    if (!cat) return
    try {
      if (localStorage.getItem('ap.hint')) return
      localStorage.setItem('ap.hint', '1')
    } catch { return }
    setTimeout(() => toast('Tip: tap a phrase for more, swipe right to add it'), 600)
  }, [cat])

  if (searching) {
    const list = q ? SEARCH.filter((x) => x.text.includes(q)).map((x) => x.p) : []
    return (
      <>
        <div className="bar-row">
          <input ref={inp} autoFocus type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search English or Spanish"
            aria-label="Search phrases" enterKeyHint="search" autoComplete="off" onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          <button className="btn ghost" onClick={() => { setSearching(false); setQuery('') }}>Cancel</button>
        </div>
        {list.map((p) => <PhraseCard key={p.id} p={p} lib />)}
        {q && !list.length && (
          <div className="empty">
            <p>Nothing for "{query}".</p>
            <button className="btn pri" onClick={() => go('mybook')}>Ask ChatGPT instead</button>
          </div>
        )}
      </>
    )
  }

  if (cat) {
    const c = CATS.find((x) => x.id === cat)!
    const list = LIBRARY.filter((p) => p.cat === cat)
    const missing = list.filter((p) => !s.book.includes(p.id)).map((p) => p.id)
    const toggleAll = () => {
      buzz(12)
      if (missing.length) {
        missing.forEach(addBook)
        toast(`Added ${missing.length}`, () => missing.forEach(removeBook))
      } else {
        const old = getState().book.map((id, at) => ({ id, at })).filter(({ id }) => list.some((p) => p.id === id))
        old.forEach(({ id }) => removeBook(id))
        toast('Removed', () => old.forEach(({ id, at }) => restoreAt(id, at)))
      }
    }
    return (
      <>
        <div className="bar-row">
          <button className="btn ghost back" onClick={() => setCat(null)} aria-label="Back to situations"><Icon n="back" /></button>
          <h2>{c.name}</h2>
          <button className="btn ghost" onClick={toggleAll}>{missing.length ? 'Add all' : 'Remove all'}</button>
        </div>
        {list.map((p) => <PhraseCard key={p.id} p={p} lib />)}
      </>
    )
  }

  return (
    <>
      <div className="bar-row">
        <h2>Library</h2>
        <button className="btn ghost icon" aria-label="Search" onClick={() => setSearching(true)}><Icon n="search" /></button>
      </div>
      <div className="cats">
        {CATS.map((c) => {
          const all = LIBRARY.filter((p) => p.cat === c.id)
          const m = all.filter((p) => s.book.includes(p.id)).length
          return (
            <button className="cat" key={c.id} onClick={() => { setCat(c.id); scrollTo(0, 0) }}>
              <b>{c.name}</b>
              <span>{c.en}</span>
              {m > 0 && <i className="count">{m}/{all.length}</i>}
            </button>
          )
        })}
      </div>
    </>
  )
}
