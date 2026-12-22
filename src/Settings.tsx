import { useEffect, useState } from 'react'
import type { Backup } from '../shared/types.ts'
import { Icon } from './icons.tsx'
import { say } from './phrase.tsx'
import { ACCENTS, TEST_LINE, onVoices, pickVoice } from './speech.ts'
import { addCat, backup, backupText, restoreBackup, setSettings, useStore, type Theme } from './store.ts'
import { toast } from './ui.tsx'

export function Settings() {
  const s = useStore()
  const [, bump] = useState(0)
  useEffect(() => { const off = onVoices(() => bump((n) => n + 1)); return () => { off() } }, [])
  const [cat, setCat] = useState('')
  const [imp, setImp] = useState('')
  let parsed: Backup | null = null
  try { const j = JSON.parse(imp); if (j.app === 'aprende') parsed = j } catch { /* not JSON yet */ }

  const copy = () => {
    const t = backupText()
    navigator.clipboard?.writeText(t).then(() => toast('Backup copied'), () => { setImp(t); toast('Copy the text in the box below') })
  }
  const restore = () => {
    if (!parsed) return
    const old = backup()
    restoreBackup(parsed)
    setImp('')
    toast('Backup restored', () => restoreBackup(old))
  }

  return (
    <>
      <label>Theme</label>
      <div className="seg">
        {([['auto', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']] as [Theme, string][]).map(([v, l]) => (
          <button key={v} className={`btn ${s.settings.theme === v ? 'on' : ''}`} aria-pressed={s.settings.theme === v} onClick={() => setSettings({ theme: v })}>{l}</button>
        ))}
      </div>
      <label>Playback accent</label>
      <div className="seg">
        {ACCENTS.map(([c, n]) => (
          <button key={c} className={`btn ${s.settings.accent === c ? 'on' : ''}`} aria-pressed={s.settings.accent === c}
            onClick={() => { setSettings({ accent: c }); say(TEST_LINE) }}>{n}</button>
        ))}
      </div>
      <label htmlFor="rate">Playback speed: {s.settings.rate.toFixed(1)}×</label>
      <input type="range" id="rate" min={0.6} max={1.4} step={0.1} value={s.settings.rate} onChange={(e) => setSettings({ rate: +e.target.value })} />
      <div className="row"><button className="btn" onClick={() => say(TEST_LINE)}><Icon n="play" />Test voice</button></div>
      <div className="meta">
        {ACCENTS.map(([c, n]) => <span key={c}><b>{n}:</b> {pickVoice(c)?.name ?? 'not on this phone (uses the closest)'}</span>)}
      </div>
      <p className="hint">On a Samsung, look in Settings → General management → Text-to-speech for more Spanish voices. If Spanish (Argentina) isn’t offered there, you’ll hear the closest Latin American voice.</p>

      <h2>Your categories</h2>
      <div className="row" style={{ marginTop: 0 }}>
        <input type="text" value={cat} onChange={(e) => setCat(e.target.value)} placeholder="e.g. Football" autoComplete="off" enterKeyHint="done"
          style={{ flex: 1 }} aria-label="New category name"
          onKeyDown={(e) => { if (e.key === 'Enter' && cat.trim()) { addCat(cat.trim()); toast(`"${cat.trim()}" added`); setCat('') } }} />
        <button className="btn" disabled={!cat.trim()} onClick={() => { addCat(cat.trim()); toast(`"${cat.trim()}" added`); setCat('') }}><Icon n="plus" />Add category</button>
      </div>
      <p className="hint">{s.cats.length ? s.cats.map((c) => c.name).join(', ') : 'None yet. Your own categories appear when you save a phrase.'}</p>

      <h2>Sync and backup</h2>
      <p className="mute sync"><Icon n="cloud" />
        {s.pending.length ? `${s.pending.length} change${s.pending.length > 1 ? 's' : ''} waiting to sync${s.online ? '…' : ' (offline)'}` : s.synced ? 'Your book is saved on the server.' : 'Not connected to the server yet.'}
        {' '}ChatGPT is {s.aiReady ? 'connected' : 'not connected'}.
      </p>
      <button className="btn" onClick={copy}>Copy backup</button>
      <label htmlFor="imp">Restore from a backup</label>
      <textarea id="imp" value={imp} onChange={(e) => setImp(e.target.value)} placeholder="Paste a backup here" autoComplete="off" />
      <p className={`hint ${imp.trim() && !parsed ? 'err' : ''}`}>
        {!imp.trim() ? 'Paste the text from "Copy backup". The prototype’s backups work too.' : parsed ? parsed.attempts ? 'Looks good. This replaces your current book, scores and history.' : 'Looks good. This replaces your current book. Your scores stay as they are.' : "That doesn't look like an Aprendé backup."}
      </p>
      <div className="row"><button className="btn" disabled={!parsed} onClick={restore}>Restore backup</button></div>
    </>
  )
}
