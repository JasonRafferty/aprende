/** What speech recognition writes when you say the vos form */
const VOS: Record<string, string> = {
  quieres: 'queres', tienes: 'tenes', puedes: 'podes', repites: 'repetis', cierra: 'cerra', vienes: 'venis', eres: 'sos', sabes: 'sabes', recomiendas: 'recomendas',
}

const plain = (t: string, spoken: boolean) =>
  (t.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC').match(/[\p{L}\p{N}]+/gu) ?? [])
    // cansado/cansada: either is right, depending on who is speaking
    .map((w) => (spoken ? VOS[w] ?? w : w).replace(/^(\p{L}+[ai]d|content|llen)a$/u, '$1o'))
    .join(' ')

/** Did they say exactly the answer? Ignores capitals, punctuation, accents and the speaker's gender. */
export const sameAnswer = (said: string, answer: string, spoken: boolean) => plain(said, spoken) !== '' && plain(said, spoken) === plain(answer, spoken)

/** Words of an English sentence; "don't" and "I'm" are one word each. */
export const ENGLISH_WORD = /(\p{L}+(?:['’]\p{L}+)*)/u
export const englishWords = (en: string) => en.split(ENGLISH_WORD).filter((_, i) => i % 2)
export const hintKey = (en: string, es: string) => `${en}|${es}`
