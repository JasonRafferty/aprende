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

/** A change made on the phone, sent to the server (idempotent, applied in order). */
export type Op =
  | { t: 'add'; id: string; ts: number }
  | { t: 'remove'; id: string; ts: number }
  | { t: 'mine'; phrase: Phrase; ts: number }
  | { t: 'unmine'; id: string; ts: number }
  | { t: 'cat'; cat: Cat; ts: number }
  | { t: 'day'; day: string; ts: number }
  | { t: 'restore'; book: string[]; mine: Phrase[]; cats: Cat[]; ts: number }

/** Everything the server keeps for you */
export interface ServerState {
  book: string[]
  mine: Phrase[]
  cats: Cat[]
  days: string[]
}

/** ChatGPT's rating of something you said out loud on the Home screen */
export interface Rating {
  /** 0 (didn't know) to 10 (like a local) */
  score: number
  feedback: string
  /** Your own sentence put right, when it needed it */
  fixed: string
  /** The words that were heard */
  heard: string
}
