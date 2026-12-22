import type { Line } from './types.ts'

/** What someone says to start a conversation, with one easy way to reply. Add new ones anywhere, but keep the ids. */
export const TALKS: (Line & { id: string })[] = [
  { id: 'hi', es: 'Hola, ¿cómo andás?', en: 'Hi, how are you?', reply: { es: 'Todo bien, ¿y vos?', en: 'All good, and you?' } },
  { id: 'weather', es: '¿Cómo está el clima?', en: "How's the weather?", reply: { es: 'Hace demasiado calor', en: "It's too hot" } },
  { id: 'flight', es: '¿Fue largo el vuelo?', en: 'Was it a long flight?', reply: { es: 'Sí, estoy re cansado', en: "Yes, I'm really tired" } },
  { id: 'food', es: '¿Te gustó la comida?', en: 'Did you like the food?', reply: { es: 'Sí, estaba riquísima', en: 'Yes, it was delicious' } },
  { id: 'from', es: '¿De dónde sos?', en: 'Where are you from?', reply: { es: 'Soy de Inglaterra', en: "I'm from England" } },
  { id: 'first', es: '¿Es tu primera vez en Argentina?', en: 'Is it your first time in Argentina?', reply: { es: 'Sí, es mi primera vez', en: "Yes, it's my first time" } },
  { id: 'study', es: '¿Hace mucho que estudiás español?', en: 'Have you been studying Spanish for long?', reply: { es: 'No, hace unos meses', en: 'No, for a few months' } },
  { id: 'today', es: '¿Qué hiciste hoy?', en: 'What did you do today?', reply: { es: 'Fui a caminar por el centro', en: 'I went for a walk in the centre' } },
  { id: 'sleep', es: '¿Dormiste bien?', en: 'Did you sleep well?', reply: { es: 'Sí, dormí muy bien', en: 'Yes, I slept very well' } },
  { id: 'hungry', es: '¿Tenés hambre?', en: 'Are you hungry?', reply: { es: 'Sí, me muero de hambre', en: "Yes, I'm starving" } },
  { id: 'drink', es: '¿Qué querés tomar?', en: 'What do you want to drink?', reply: { es: 'Un café con leche, por favor', en: 'A white coffee, please' } },
  { id: 'bag', es: '¿Te ayudo con la valija?', en: 'Shall I help you with your suitcase?', reply: { es: 'Sí, gracias, es muy pesada', en: "Yes, thanks, it's very heavy" } },
  { id: 'stay', es: '¿Cuánto tiempo te quedás?', en: 'How long are you staying?', reply: { es: 'Me quedo dos semanas', en: "I'm staying for two weeks" } },
  { id: 'weekend', es: '¿Qué vas a hacer el fin de semana?', en: 'What are you going to do this weekend?', reply: { es: 'Voy a salir con amigos', en: "I'm going out with friends" } },
  { id: 'city', es: '¿Te gusta Buenos Aires?', en: 'Do you like Buenos Aires?', reply: { es: 'Me encanta, es muy linda', en: "I love it, it's very pretty" } },
  { id: 'mate', es: '¿Ya probaste el mate?', en: 'Have you tried mate yet?', reply: { es: 'Sí, pero es un poco amargo', en: "Yes, but it's a bit bitter" } },
  { id: 'job', es: '¿De qué trabajás?', en: 'What do you do for work?', reply: { es: 'Trabajo en una oficina', en: 'I work in an office' } },
  { id: 'family', es: '¿Tenés hermanos?', en: 'Do you have any brothers or sisters?', reply: { es: 'Sí, tengo una hermana', en: 'Yes, I have a sister' } },
  { id: 'order', es: '¿Pedimos algo para comer?', en: 'Shall we order something to eat?', reply: { es: 'Dale, pidamos una pizza', en: "Sure, let's order a pizza" } },
  { id: 'work', es: '¿Cómo te fue en el trabajo?', en: 'How was work?', reply: { es: 'Bien, pero fue un día largo', en: 'Good, but it was a long day' } },
  { id: 'match', es: '¿Viste el partido anoche?', en: 'Did you watch the match last night?', reply: { es: 'No, me lo perdí. ¿Quién ganó?', en: 'No, I missed it. Who won?' } },
  { id: 'meet', es: '¿Nos vemos mañana?', en: 'Shall we meet tomorrow?', reply: { es: 'Dale, ¿a qué hora?', en: 'Sure, what time?' } },
  { id: 'hobby', es: '¿Qué te gusta hacer en tu tiempo libre?', en: 'What do you like doing in your free time?', reply: { es: 'Me gusta leer y salir a correr', en: 'I like reading and going for a run' } },
  { id: 'shop', es: 'Voy al súper, ¿necesitás algo?', en: "I'm going to the supermarket, do you need anything?", reply: { es: 'Sí, ¿me traés leche?', en: 'Yes, can you get me some milk?' } },
]
