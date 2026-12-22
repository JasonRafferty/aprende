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
/** start writing it down after this much, in case you have finished */
const EARLY_MS = 400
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
export function listen(on: { recorded: () => void; level: (loud: number) => void; end: (text: string, error?: string) => void }) {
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
      let lastLoud = 0
      /** words worked out during a pause; only good if you said nothing more after it */
      let early: { at: number; text: Promise<string> } | null = null
      let wantEarly = false
      let tries = 0
      rec.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data)
        if (!wantEarly || over || rec.state === 'inactive') return
        wantEarly = false
        const text = hear(new Blob(parts, { type: rec.mimeType }))
        text.catch(() => {}) // falls back to the full recording
        early = { at: Date.now(), text }
      }
      rec.onstop = async () => {
        release()
        if (over) return
        if (!spoke && !byHand) return end('', NOTHING)
        on.recorded()
        try {
          const full = () => hear(new Blob(parts, { type: rec.mimeType }))
          const text = early && early.at > lastLoud ? await early.text.catch(full) : await full()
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
      let floor = 0.01
      rec.start()
      timer = setInterval(() => {
        meter.getFloatTimeDomainData(buf)
        const level = Math.sqrt(buf.reduce((n, x) => n + x * x, 0) / buf.length)
        const now = Date.now()
        on.level(Math.min(1, level / (Math.max(0.012, floor * 3) * 4))) // 0 quiet, 1 loud; 0.25 counts as speaking
        if (level > Math.max(0.012, floor * 3)) { spoke = true; lastLoud = now }
        else floor = floor * 0.9 + level * 0.1
        // At most twice, so someone who pauses a lot doesn't queue up work on the server
        if (spoke && tries < 2 && now - lastLoud > EARLY_MS && !wantEarly && !(early && early.at > lastLoud)) {
          tries++
          wantEarly = true
          rec.requestData()
        }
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
