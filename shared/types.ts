export interface Cat {
  id: string
  name: string
  /** English subtitle (built-in situations only) */
  en?: string
}

export interface Phrase {
  id: string
  cat: string
  /** Argentine Spanish */
  es: string
  en: string
  /** How standard / Spain Spanish would say it */
  std?: string
  /** Pronunciation or usage tip */
  pr?: string
  note?: string
}

/** A phrase AI suggested for some text you typed */
export interface Lookup extends Phrase {}

/** AI's verdict on a phrase you typed in yourself */
export interface Check {
  natural: boolean
  /** The way an Argentine would say it (same as input if already natural) */
  es: string
  comment: string
}

export interface Explanation {
  phraseId: string
  /** Short plain-text sections */
  meaning: string
  usage: string
  origin: string
  examples: { es: string; en: string }[]
  updatedAt: number
}

/** Something to say in Spanish, asked in English */
export interface Prompt {
  id: string
  topic: string
  en: string
  /** A natural Argentine way to say it (other ways are accepted too) */
  es: string
  tip: string
}

/** One word of a phrase and what it means there */
export interface Word {
  w: string
  en: string
  note: string
}

/** An English word of a question and the Spanish for it there */
export interface Hint { w: string; es: string; note: string }

/** One answered question: score 0-10 */
export interface Attempt {
  id: string
  score: number
  ts: number
}

/** A change made on the phone, sent to the server (idempotent, applied in order). */
export type Op =
  /** `at` is its place in the book (used by undo); without it, it goes at the end */
  | { t: 'add'; id: string; ts: number; at?: number }
  | { t: 'remove'; id: string; ts: number }
  | { t: 'mine'; phrase: Phrase; ts: number }
  | { t: 'unmine'; id: string; ts: number }
  | { t: 'cat'; cat: Cat; ts: number }
  | { t: 'day'; day: string; ts: number }
  | { t: 'attempt'; id: string; score: number; ts: number }
  /** changes the score of an answer already given (it was misheard) */
  | { t: 'rescore'; id: string; at: number; score: number; ts: number }
  /** 1 relevant, -1 not relevant (never asked again), 0 cleared */
  | { t: 'vote'; id: string; v: number; ts: number }
  | ({ t: 'restore'; ts: number } & Backup)

/** Everything the server keeps for you */
export interface ServerState {
  book: string[]
  mine: Phrase[]
  cats: Cat[]
  days: string[]
  attempts: Attempt[]
  votes: Record<string, number>
  /** questions ChatGPT has written for you */
  prompts: Prompt[]
}

/** Older backups only have your book, phrases and categories; restoring one leaves everything else alone. */
export type Backup = Pick<ServerState, 'book' | 'mine' | 'cats'> & Partial<ServerState>

/** Something said to you in a conversation, with one way to reply */
export interface Line { es: string; en: string; reply: { es: string; en: string } }
/** `next` is what they say back, if the conversation carries on */
export interface TalkRating extends Rating { next: Line | null }

/** ChatGPT's rating of something you said out loud on the Home screen */
export interface Rating {
  /** 0 (didn't know) to 10 (like a local) */
  score: number
  feedback: string
  /** Your own sentence put right, when it needed it */
  fixed: string
  /** What their words really mean in English, when that isn't what was asked for */
  means?: string
  /** The words that were heard */
  heard: string
}
