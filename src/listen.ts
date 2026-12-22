/**
 * Records your voice and has the server write down what you said, always as Spanish.
 * (The phone's own speech recognition ignored the language we asked for and heard English.)
 */
export const canListen = typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)

const RATE = 16_000
const MAX_MS = 12_000
/** give up if you haven't started speaking by now */
const START_MS = 6_000
/** finished speaking after this much quiet */
const QUIET_MS = 1_300
const NOTHING = "I didn't hear anything. Tap the mic and try again."

const micError = (e: unknown) => {
  const n = (e as DOMException)?.name
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'The microphone is blocked. Allow it for this site in your browser settings, or type it instead.'
  if (n === 'NotFoundError') return 'No microphone was found. Type it instead.'
  if (n === 'NotReadableError') return 'Another app is using the microphone. Close it and try again.'
  return "Couldn't record. Try again, or type it instead."
}

/** Turns the recording into the plain 16 kHz mono WAV the speech model needs. */
async function toWav(blob: Blob): Promise<Blob> {
  const ctx = new AudioContext()
  const audio = await ctx.decodeAudioData(await blob.arrayBuffer()).finally(() => void ctx.close())
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(audio.duration * RATE)), RATE)
  const src = off.createBufferSource()
  src.buffer = audio
  src.connect(off.destination)
  src.start()
  const pcm = (await off.startRendering()).getChannelData(0)
  const v = new DataView(new ArrayBuffer(44 + pcm.length * 2))
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  text(36, 'data'); v.setUint32(40, pcm.length * 2, true)
  pcm.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 0x7fff, true))
  return new Blob([v.buffer], { type: 'audio/wav' })
}

async function hear(blob: Blob): Promise<string> {
  const res = await fetch('/api/hear', { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: await toWav(blob) })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? "Couldn't work out what you said. Try again.")
  return body.text
}

/** Starts recording; stops by itself when you go quiet. `end` fires once with the words or an error, unless you cancel. */
export function listen(on: { recorded: () => void; end: (text: string, error?: string) => void }) {
  let over = false
  let finish = () => { over = true; on.end('') }
  let release = () => {}
  const end = (text: string, error?: string) => { if (!over) { over = true; on.end(text, error) } }
  try { speechSynthesis.cancel() } catch { /* no voices */ }

  void (async () => {
    // Made before waiting for permission, while the tap still counts, or the phone may keep it paused
    const ctx = new AudioContext()
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    } catch (e) {
      void ctx.close()
      return end('', micError(e))
    }
    let timer: ReturnType<typeof setInterval> | undefined
    release = () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); if (ctx.state !== 'closed') void ctx.close() }
    if (over) return release()
    try {
      const rec = new MediaRecorder(stream)
      const parts: Blob[] = []
      let spoke = false
      let byHand = false
      rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }
      rec.onstop = async () => {
        release()
        if (over) return
        if (!spoke && !byHand) return end('', NOTHING)
        on.recorded()
        try {
          const text = await hear(new Blob(parts, { type: rec.mimeType }))
          end(text, text ? undefined : NOTHING)
        } catch (e) {
          end('', navigator.onLine ? (e as Error).message : "You're offline. Try again when you have signal.")
        }
      }
      const stop = () => { clearInterval(timer); if (rec.state !== 'inactive') rec.stop() }
      finish = () => { byHand = true; stop() }

      const meter = ctx.createAnalyser()
      meter.fftSize = 1024
      ctx.createMediaStreamSource(stream).connect(meter)
      void ctx.resume()
      const buf = new Float32Array(meter.fftSize)
      const t0 = Date.now()
      let lastLoud = 0
      let floor = 0.01
      rec.start()
      timer = setInterval(() => {
        meter.getFloatTimeDomainData(buf)
        const level = Math.sqrt(buf.reduce((n, x) => n + x * x, 0) / buf.length)
        const now = Date.now()
        if (level > Math.max(0.012, floor * 3)) { spoke = true; lastLoud = now }
        else floor = floor * 0.9 + level * 0.1
        if (now - t0 > MAX_MS || (spoke ? now - lastLoud > QUIET_MS : now - t0 > START_MS)) stop()
      }, 60)
    } catch (e) {
      release()
      end('', micError(e))
    }
  })()

  return {
    stop: () => finish(),
    cancel: () => { over = true; release() },
  }
}
