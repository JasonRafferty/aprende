import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Cat, Explanation, Hint, Op, Phrase, Prompt, ServerState, Word } from '../shared/types.ts'

const path = process.env.DB_PATH ?? './data/aprende.db'
mkdirSync(dirname(path), { recursive: true })
const db = new DatabaseSync(path)
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS book (phrase_id TEXT PRIMARY KEY, added INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS mine (id TEXT PRIMARY KEY, json TEXT NOT NULL, created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS cats (id TEXT PRIMARY KEY, name TEXT NOT NULL, created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS explanations (phrase_id TEXT PRIMARY KEY, json TEXT NOT NULL, updated INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS attempts (question_id TEXT NOT NULL, ts INTEGER NOT NULL, score INTEGER NOT NULL, PRIMARY KEY (question_id, ts));
  CREATE TABLE IF NOT EXISTS votes (question_id TEXT PRIMARY KEY, v INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS words (es TEXT PRIMARY KEY, json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS hints (k TEXT PRIMARY KEY, json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS prompts (id TEXT PRIMARY KEY, json TEXT NOT NULL, created INTEGER NOT NULL);
`)

export function state(): ServerState {
  return {
    book: db.prepare('SELECT phrase_id FROM book ORDER BY added').all().map((r) => String(r.phrase_id)),
    mine: db.prepare('SELECT json FROM mine ORDER BY created').all().map((r) => JSON.parse(String(r.json)) as Phrase),
    cats: db.prepare('SELECT id, name FROM cats ORDER BY created').all().map((r) => ({ id: String(r.id), name: String(r.name) })),
    days: db.prepare('SELECT day FROM days ORDER BY day').all().map((r) => String(r.day)),
    attempts: db.prepare('SELECT question_id, ts, score FROM attempts ORDER BY ts').all().map((r) => ({ id: String(r.question_id), ts: Number(r.ts), score: Number(r.score) })),
    votes: Object.fromEntries(db.prepare('SELECT question_id, v FROM votes').all().map((r) => [String(r.question_id), Number(r.v)])),
    prompts: db.prepare('SELECT json FROM prompts ORDER BY created').all().map((r) => JSON.parse(String(r.json)) as Prompt),
  }
}

const addBook = (id: string, ts: number) => db.prepare('INSERT OR IGNORE INTO book (phrase_id, added) VALUES (?, ?)').run(id, ts)
/** Puts a phrase at a place in the book by renumbering it, still before anything added later. */
function addBookAt(id: string, at: number, ts: number) {
  const ids = db.prepare('SELECT phrase_id FROM book WHERE phrase_id <> ? ORDER BY added').all(id).map((r) => String(r.phrase_id))
  ids.splice(at, 0, id)
  const put = db.prepare('INSERT OR REPLACE INTO book (phrase_id, added) VALUES (?, ?)')
  ids.forEach((x, i) => put.run(x, ts - ids.length + i))
}
const saveMine = (p: Phrase, ts: number) => db.prepare('INSERT OR REPLACE INTO mine (id, json, created) VALUES (?, ?, ?)').run(p.id, JSON.stringify(p), ts)
const saveCat = (c: Cat, ts: number) => db.prepare('INSERT OR REPLACE INTO cats (id, name, created) VALUES (?, ?, ?)').run(c.id, c.name, ts)

/** Applies the phone's changes in order. Every op is safe to apply twice. */
export function apply(ops: Op[]) {
  db.exec('BEGIN')
  try {
    for (const o of ops) {
      switch (o.t) {
        case 'add': o.at == null ? addBook(o.id, o.ts) : addBookAt(o.id, o.at, o.ts); break
        case 'remove': db.prepare('DELETE FROM book WHERE phrase_id = ?').run(o.id); break
        case 'mine': saveMine(o.phrase, o.ts); addBook(o.phrase.id, o.ts); break
        case 'unmine':
          db.prepare('DELETE FROM mine WHERE id = ?').run(o.id)
          db.prepare('DELETE FROM book WHERE phrase_id = ?').run(o.id)
          db.prepare('DELETE FROM explanations WHERE phrase_id = ?').run(o.id)
          break
        case 'cat': saveCat(o.cat, o.ts); break
        case 'day': db.prepare('INSERT OR IGNORE INTO days (day) VALUES (?)').run(o.day); break
        case 'attempt': db.prepare('INSERT OR IGNORE INTO attempts (question_id, ts, score) VALUES (?, ?, ?)').run(o.id, o.ts, o.score); break
        case 'rescore': db.prepare('UPDATE attempts SET score = ? WHERE question_id = ? AND ts = ?').run(o.score, o.id, o.at); break
        case 'vote':
          if (o.v) db.prepare('INSERT OR REPLACE INTO votes (question_id, v) VALUES (?, ?)').run(o.id, o.v)
          else db.prepare('DELETE FROM votes WHERE question_id = ?').run(o.id)
          break
        case 'restore':
          db.exec('DELETE FROM book; DELETE FROM mine; DELETE FROM cats;')
          o.cats.forEach((c, i) => saveCat(c, o.ts + i))
          o.mine.forEach((p, i) => saveMine(p, o.ts + i))
          o.book.forEach((id, i) => addBook(id, o.ts + i))
          // older backups don't have these, so what's here stays
          if (o.days) {
            db.exec('DELETE FROM days')
            for (const d of o.days) db.prepare('INSERT OR IGNORE INTO days (day) VALUES (?)').run(d)
          }
          if (o.attempts) {
            db.exec('DELETE FROM attempts')
            for (const a of o.attempts) db.prepare('INSERT OR IGNORE INTO attempts (question_id, ts, score) VALUES (?, ?, ?)').run(a.id, a.ts, a.score)
          }
          if (o.votes) {
            db.exec('DELETE FROM votes')
            for (const [id, v] of Object.entries(o.votes)) if (v) db.prepare('INSERT INTO votes (question_id, v) VALUES (?, ?)').run(id, v)
          }
          if (o.prompts) {
            db.exec('DELETE FROM prompts')
            savePrompts(o.prompts)
          }
          break
      }
    }
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

export function getWords(es: string): Word[] | undefined {
  const r = db.prepare('SELECT json FROM words WHERE es = ?').get(es)
  return r ? (JSON.parse(String(r.json)) as Word[]) : undefined
}
export const saveWords = (es: string, w: Word[]) => db.prepare('INSERT OR REPLACE INTO words (es, json) VALUES (?, ?)').run(es, JSON.stringify(w))

export function getHints(k: string): Hint[] | undefined {
  const r = db.prepare('SELECT json FROM hints WHERE k = ?').get(k)
  return r ? (JSON.parse(String(r.json)) as Hint[]) : undefined
}
export const saveHints = (k: string, h: Hint[]) => db.prepare('INSERT OR REPLACE INTO hints (k, json) VALUES (?, ?)').run(k, JSON.stringify(h))

export function savePrompts(ps: Prompt[]) {
  const now = Date.now()
  ps.forEach((p, i) => db.prepare('INSERT OR IGNORE INTO prompts (id, json, created) VALUES (?, ?, ?)').run(p.id, JSON.stringify(p), now + i))
}

export function getExplanation(id: string): Explanation | undefined {
  const r = db.prepare('SELECT json FROM explanations WHERE phrase_id = ?').get(id)
  return r ? (JSON.parse(String(r.json)) as Explanation) : undefined
}

export function saveExplanation(e: Explanation) {
  db.prepare('INSERT OR REPLACE INTO explanations (phrase_id, json, updated) VALUES (?, ?, ?)').run(e.phraseId, JSON.stringify(e), e.updatedAt)
}
