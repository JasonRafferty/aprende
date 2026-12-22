import type { Attempt, Prompt } from './types.ts'

const DAY = 86_400_000
/** Days until a question is due again, by how many times in a row you've got it right (same as Stackwise) */
const INTERVALS = [0, 1, 3, 7, 16, 35]

/** 2 = said well, 1 = nearly, 0 = missed */
export const level = (score: number) => (score >= 8 ? 2 : score >= 5 ? 1 : 0)
export const dayKey = (ts: number) => new Date(ts).toLocaleDateString('en-CA') // YYYY-MM-DD local

export interface CardState { box: number; due: number }

/** Replays answers in time order to get each question's spaced-repetition state. */
export function cardStates(attempts: Attempt[]): Map<string, CardState> {
  const map = new Map<string, CardState>()
  for (const a of [...attempts].sort((x, y) => x.ts - y.ts)) {
    const c = map.get(a.id) ?? { box: 0, due: 0 }
    const l = level(a.score)
    if (l === 2) c.box = Math.min(c.box + 1, INTERVALS.length - 1)
    else if (l === 1) c.box = Math.max(1, c.box - 1)
    else c.box = 0
    c.due = a.ts + (c.box === 0 ? 10 * 60_000 : INTERVALS[c.box] * DAY)
    map.set(a.id, c)
  }
  return map
}

export function dueQuestions(pool: Prompt[], attempts: Attempt[], now = Date.now()): Prompt[] {
  const st = cardStates(attempts)
  return pool.filter((p) => st.has(p.id) && st.get(p.id)!.due <= now).sort((a, b) => st.get(a.id)!.due - st.get(b.id)!.due)
}

/**
 * Unseen questions first, then the weakest, shuffled a little.
 * Ones you marked relevant, and topics you mostly mark relevant, move up; topics you mostly reject move down.
 */
export function pickQuestions(pool: Prompt[], attempts: Attempt[], votes: Record<string, number>, topicOf: (id: string) => string | undefined, n: number): Prompt[] {
  const st = cardStates(attempts)
  const tally: Record<string, { sum: number; n: number }> = {}
  for (const [id, v] of Object.entries(votes)) {
    const t = topicOf(id)
    if (!t || !v) continue
    const x = (tally[t] ??= { sum: 0, n: 0 })
    x.sum += v
    x.n++
  }
  const liking = (t: string) => (tally[t] ? tally[t].sum / (tally[t].n + 2) : 0)
  return pool
    .map((p) => ({ p, rank: (st.get(p.id)?.box ?? -1) + Math.random() * 0.9 - liking(p.topic) - (votes[p.id] === 1 ? 0.6 : 0) }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, n)
    .map((x) => x.p)
}

const avg = (xs: Attempt[]) => (xs.length ? xs.reduce((n, a) => n + a.score, 0) / xs.length : 0)

/** Everything the Stats screen shows. Averages are out of 10. */
export function analytics(questions: Prompt[], attempts: Attempt[], days: string[], now = Date.now()) {
  const byId = new Map(questions.map((q) => [q.id, q]))
  const week = attempts.filter((a) => a.ts > now - 7 * DAY)
  const lastWeek = attempts.filter((a) => a.ts <= now - 7 * DAY && a.ts > now - 14 * DAY)

  let bestStreak = 0, run = 0, prev = ''
  for (const d of [...days].sort()) {
    run = prev && d === dayKey(new Date(prev + 'T12:00').getTime() + DAY) ? run + 1 : 1
    bestStreak = Math.max(bestStreak, run)
    prev = d
  }

  const groups = new Map<string, Attempt[]>()
  const misses = new Map<string, number>()
  for (const a of attempts) {
    const q = byId.get(a.id)
    if (!q) continue
    groups.set(q.topic, [...(groups.get(q.topic) ?? []), a])
    if (level(a.score) === 0) misses.set(a.id, (misses.get(a.id) ?? 0) + 1)
  }

  return {
    answered: attempts.length,
    average: avg(attempts),
    bestStreak,
    mastered: [...cardStates(attempts).values()].filter((c) => c.box >= 3).length,
    week: { answered: week.length, average: avg(week), change: week.length && lastWeek.length ? avg(week) - avg(lastWeek) : null },
    daily: Array.from({ length: 14 }, (_, i) => {
      const t = now - (13 - i) * DAY
      const day = dayKey(t)
      return { day, label: new Date(t).toLocaleDateString('en-GB', { weekday: 'narrow' }), count: attempts.filter((a) => dayKey(a.ts) === day).length }
    }),
    topics: [...groups].map(([topic, xs]) => ({ topic, count: xs.length, average: avg(xs) })).sort((a, b) => b.average - a.average),
    mostMissed: [...misses].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ question: byId.get(id)!, misses: n })),
  }
}
