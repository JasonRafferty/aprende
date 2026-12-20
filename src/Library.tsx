import { CATS, LIBRARY } from '../shared/phrases.ts'
import { Icon } from './icons.tsx'
import { PhraseCard } from './phrase.tsx'
import { addBook, catName, getState, removeBook, useStore } from './store.ts'
import { buzz, toast } from './ui.tsx'

export function Library({ query, setQuery, cat, setCat, go }: {
  query: string; setQuery: (q: string) => void; cat: string | null; setCat: (c: string | null) => void; go: (t: string) => void
}) {
  const s = useStore()
  const q = query.trim().toLowerCase()
  let list = cat ? LIBRARY.filter((p) => p.cat === cat) : LIBRARY
  if (q) list = list.filter((p) => `${p.es} ${p.en} ${p.std}`.toLowerCase().includes(q))
  const missing = list.filter((p) => !s.book.includes(p.id)).map((p) => p.id)

  const toggleAll = () => {
    buzz(12)
    if (missing.length) {
      missing.forEach(addBook)
      toast(`Added ${missing.length} to your book`, () => missing.forEach(removeBook))
    } else {
      const before = getState().book.filter((id) => list.some((p) => p.id === id))
      before.forEach(removeBook)
      toast('Removed from your book', () => before.forEach(addBook))
    }
  }

  return (
    <>
      <h2>La biblioteca</h2>
      <p className="mute">Frases de todos los días, como se dicen en Argentina. Everyday phrases, the way Argentines say them.</p>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search English or Spanish"
        aria-label="Search phrases" enterKeyHint="search" autoComplete="off" onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      <div className="chips" role="tablist">
        <button className={`btn ${cat ? '' : 'on'}`} role="tab" aria-selected={!cat} onClick={() => setCat(null)}>All</button>
        {CATS.map((c) => (
          <button key={c.id} className={`btn ${cat === c.id ? 'on' : ''}`} role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</button>
        ))}
      </div>
      <p className="swipe-tip">Swipe a phrase right to add it. Hold it for more options.</p>
      <div className="top-row">
        <span className="mute">{list.length} phrase{list.length === 1 ? '' : 's'}{cat ? ` in ${catName(cat)}` : ''}</span>
        {cat && !q && list.length > 0 && (
          <button className="btn" onClick={toggleAll}>{missing.length ? <><Icon n="plus" />Add all {missing.length}</> : 'Remove all'}</button>
        )}
      </div>
      {list.map((p) => <PhraseCard key={p.id} p={p} lib />)}
      {!list.length && (
        <div className="empty">
          <p>No phrases match "{query}".</p>
          <p className="mute">Try another word, or ask AI how an Argentine would say it.</p>
          <button className="btn pri" onClick={() => go('mybook')}>Look it up with AI</button>
        </div>
      )}
    </>
  )
}
