import { getState, type Accent } from './store.ts'

export const ACCENTS: [Accent, string][] = [['es-AR', 'Argentina'], ['es-ES', 'Spain'], ['es-MX', 'Mexico'], ['es-US', 'Neutral']]
export const TEST_LINE = '¿Cómo andás? Vengo de la calle Yrigoyen, ¿y vos?'

const synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null
let voices: SpeechSynthesisVoice[] = []
const load = () => { try { voices = synth?.getVoices() ?? [] } catch { voices = [] } }
load()
const voiceListeners = new Set<() => void>()
if (synth) synth.onvoiceschanged = () => { load(); voiceListeners.forEach((l) => l()) }
export const onVoices = (l: () => void) => (voiceListeners.add(l), () => voiceListeners.delete(l))

const norm = (l: string) => l.toLowerCase().replace('_', '-')
export function pickVoice(lang: Accent): SpeechSynthesisVoice | null {
  const l = lang.toLowerCase()
  return voices.find((v) => norm(v.lang) === l) ?? (l === 'es-us' ? voices.find((v) => /es-(419|us)/.test(norm(v.lang))) ?? null : null)
}

/**
 * Speak a phrase. Kept behind one function so natural AI voices can replace the
 * phone's built-in ones later without touching the screens.
 */
export function speak(text: string, slow = false): 'ok' | 'novoice' | 'unavailable' {
  if (!synth) return 'unavailable'
  const { accent, rate } = getState().settings
  try {
    synth.cancel()
    const u = new SpeechSynthesisUtterance(text)
    const v = pickVoice(accent)
    u.lang = accent
    if (v) u.voice = v
    u.rate = (slow ? 0.6 : 1) * rate
    synth.speak(u)
    return v ? 'ok' : 'novoice'
  } catch {
    return 'unavailable'
  }
}
