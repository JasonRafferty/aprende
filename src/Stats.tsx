import { useMemo } from 'react'
import { analytics } from '../shared/learn.ts'
import { topicName } from '../shared/prompts.ts'
import { Icon } from './icons.tsx'
import { say } from './phrase.tsx'
import { allPrompts, pool, startRound, streak, useStore, type Source } from './store.ts'
import { Words } from './Words.tsx'

const out10 = (x: number) => x.toFixed(1)

/** Your analytics: scores, streaks, strengths and weak spots. */
export function Stats({ go }: { go: (t: string) => void }) {
  const s = useStore()
  const a = useMemo(() => analytics(allPrompts(s), s.attempts, s.days), [s])
  const start = (src: Source) => { startRound(src); go('learn') }

  if (!a.answered)
    return (
      <>
        <div className="bar-row"><h2>Stats</h2></div>
        <div className="empty">
          <p>Answer some questions and your scores, streaks and weak spots will build up here.</p>
          <button className="btn pri" onClick={() => start('mix')}>Start learning</button>
        </div>
      </>
    )

  const src = (t: string): Source => (t === 'book' ? 'book' : `topic:${t}`)
  const enough = a.topics.filter((t) => t.count >= 3)
  const strongest = enough[0]
  const weakest = enough.length > 1 ? enough.at(-1) : undefined
  const max = Math.max(1, ...a.daily.map((d) => d.count))
  const n = streak(s)
  return (
    <div className="stats">
      <div className="bar-row"><h2>Stats</h2></div>
      <div className="kpis">
        <div className="tile"><b>{out10(a.average)}</b><small>Average / 10</small></div>
        <div className="tile"><b>{n}</b><small>Day streak</small></div>
        <div className="tile"><b>{a.mastered}</b><small>Mastered</small></div>
      </div>
      <p className="mute">{a.answered} answered · best streak {a.bestStreak} {a.bestStreak === 1 ? 'day' : 'days'}</p>

      {strongest && (
        <div className="cats">
          <div className="tile"><small>Strongest</small><b>{topicName(strongest.topic)}</b><small>{out10(strongest.average)} / 10</small></div>
          {weakest && (
            <button className="cat" disabled={!pool(src(weakest.topic), s).length} onClick={() => start(src(weakest.topic))}>
              <span>Needs work, tap to practise</span><b>{topicName(weakest.topic)}</b><span>{out10(weakest.average)} / 10</span>
            </button>
          )}
        </div>
      )}

      <h3 className="group">This week</h3>
      <div className="tile">
        <b>{a.week.answered}</b> answered{a.week.answered > 0 && <>, averaging <b>{out10(a.week.average)}</b></>}
        {a.week.change != null && <span className="mute"> ({a.week.change >= 0 ? '+' : ''}{out10(a.week.change)} on last week)</span>}
      </div>

      <h3 className="group">Last 14 days</h3>
      <div className="tile bars" role="img" aria-label={`Answers per day: ${a.daily.map((d) => `${d.day} ${d.count}`).join(', ')}`}>
        {a.daily.map((d) => (
          <div key={d.day}><small>{d.count || ''}</small><i style={{ height: `${(d.count / max) * 80}px` }} /><small>{d.label}</small></div>
        ))}
      </div>

      <h3 className="group">By topic</h3>
      <div className="tile by-topic">
        {a.topics.map((t) => (
          <div key={t.topic}>
            <span><b>{topicName(t.topic)}</b><small>{out10(t.average)} · {t.count} answered</small></span>
            <span className="track"><i style={{ width: `${t.average * 10}%` }} /></span>
          </div>
        ))}
      </div>

      {a.mostMissed.length > 0 && (
        <>
          <h3 className="group">Most missed</h3>
          {a.mostMissed.map(({ question: q, misses }) => (
            <div className="card" key={q.id}>
              <div className="line">
                <div className="txt"><div className="es"><Words es={q.es} en={q.en} /></div><div className="en">{q.en} · missed {misses}×</div></div>
                <button className="btn icon round" aria-label="Play" onClick={() => say(q.es)}><Icon n="play" /></button>
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
