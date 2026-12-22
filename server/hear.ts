/** Speech to text by a Whisper server (its own container), fixed to Spanish whatever the phone is set to. */
const URL = () => process.env.WHISPER_URL ?? 'http://localhost:8080'

/** Nudges spelling towards voseo. It must not give away the answers. */
const STYLE = 'Charla en español rioplatense, con voseo: vos tenés, sabés, vení, dale.'
/** What Whisper tends to write when there is only silence or noise */
const NOISE = /subt[ií]tulos|amara\.org|gracias por ver|suscr[ií]b|vos ten[eé]s, sab[eé]s/i

export async function hear(wav: ArrayBuffer): Promise<string> {
  const form = new FormData()
  form.set('file', new Blob([wav], { type: 'audio/wav' }), 'say.wav')
  form.set('language', 'es')
  form.set('prompt', STYLE)
  form.set('temperature', '0')
  form.set('response_format', 'json')
  // Listen to a 15 second window rather than Whisper's usual 30 when the answer fits in it: twice as fast.
  // Much shorter windows make it repeat itself on tiny phrases like "No sé".
  form.set('audio_ctx', wav.byteLength < 14.5 * 32_000 ? '768' : '1500')
  let res: Response
  try {
    res = await fetch(`${URL()}/inference`, { method: 'POST', body: form, signal: AbortSignal.timeout(30_000) })
  } catch (e) {
    console.error('whisper', e)
    throw new Error("The speech service isn't answering. Type it instead, or try again in a minute.")
  }
  const r = (await res.json().catch(() => ({}))) as { text?: string }
  if (!res.ok || typeof r.text !== 'string') throw new Error("Couldn't work out what you said. Try again.")
  const text = r.text.replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, ' ').replace(/\s+/g, ' ').trim()
  return NOISE.test(text) || !/\p{L}/u.test(text) ? '' : text
}
