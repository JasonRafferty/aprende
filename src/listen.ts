/** Listens in Argentine Spanish with the phone's own speech recognition (Chrome on Android, Safari). */
const Recognition = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition
export const canListen = Boolean(Recognition)

const ERRORS: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it for this site in your browser settings, or type it instead.',
  'service-not-allowed': "Speech recognition isn't allowed on this phone. Type it instead.",
  'audio-capture': 'No microphone was found. Type it instead.',
  network: 'Speech recognition needs the internet. Try again when you have signal.',
  'language-not-supported': "This phone can't recognise Argentine Spanish. Type it instead.",
}

/** Starts listening; stops by itself when you go quiet. `end` always fires once unless you cancel. */
export function listen(on: { text: (t: string) => void; end: (guesses: string[], error?: string) => void }) {
  speechSynthesis?.cancel()
  const r = new Recognition()
  let guesses: string[] = []
  let error: string | undefined
  let over = false
  const finish = () => {
    if (over) return
    over = true
    on.end(guesses, guesses.length ? undefined : error ?? "I didn't hear anything. Tap the mic and try again.")
  }
  r.lang = 'es-AR'
  r.interimResults = true
  r.maxAlternatives = 3
  r.onresult = (e: any) => {
    const res = [...e.results] as any[]
    if (res.length === 1) guesses = ([...res[0]] as any[]).map((a) => a.transcript.trim()).filter(Boolean)
    else guesses = [res.map((x) => x[0].transcript.trim()).join(' ').trim()].filter(Boolean)
    if (!over) on.text(guesses[0] ?? '')
  }
  r.onerror = (e: any) => { if (e.error !== 'no-speech' && e.error !== 'aborted') error = ERRORS[e.error] ?? 'Listening failed. Try again.' }
  r.onend = finish
  try { r.start() } catch { error = 'Listening failed. Try again.'; setTimeout(finish) }
  return {
    stop: () => r.stop(),
    cancel: () => { over = true; r.abort() },
  }
}
