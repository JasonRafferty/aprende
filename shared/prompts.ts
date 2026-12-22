import type { Prompt } from './types.ts'

/** Learn topics. `cat` is the My Book situation a saved phrase goes under. */
export const TOPICS = [
  { id: 'me', name: 'About me', cat: 'saludos' },
  { id: 'feel', name: 'Feelings', cat: 'familia' },
  { id: 'food', name: 'Food', cat: 'cafe' },
  { id: 'plans', name: 'Plans', cat: 'familia' },
  { id: 'home', name: 'At home', cat: 'familia' },
  { id: 'chat', name: 'Talking to people', cat: 'saludos' },
  { id: 'out', name: 'Out and about', cat: 'transporte' },
]
export const BOOK_TOPIC = 'book'
export const topicName = (id: string) => (id === BOOK_TOPIC ? 'My Book' : TOPICS.find((t) => t.id === id)?.name ?? 'Other')

/** Everyday things to say: [topic, [English, Argentine Spanish, tip][]]. Ids come from the position, so only add to the end of a topic. */
const RAW: [string, [string, string, string][]][] = [
  ['me', [
    ["I'm learning Spanish", 'Estoy aprendiendo español', 'estoy + -ando/-iendo = doing it right now'],
    ["I'm from England", 'Soy de Inglaterra', 'soy for where you are from'],
    ['I speak a little Spanish', 'Hablo un poco de español', 'un poco de = a little'],
    ["I don't understand", 'No entiendo', 'No comprendo is correct too, but sounds formal'],
    ['I live with my family', 'Vivo con mi familia', 'v sounds like a soft b'],
    ['I work from home', 'Trabajo desde casa', 'No need for mi: casa already means home'],
    ["I've been learning for a month", 'Hace un mes que estoy aprendiendo', 'hace + time + que = for how long'],
    ['I like Argentine music', 'Me gusta la música argentina', 'Literally "it pleases me", and you need la'],
  ]],
  ['feel', [
    ["I'm feeling tired", 'Estoy cansado', 'cansada if you are a woman'],
    ["I'm hungry", 'Tengo hambre', 'In Spanish you have hunger'],
    ["I'm really thirsty", 'Tengo mucha sed', 'mucha, because sed is feminine'],
    ["I'm cold", 'Tengo frío', 'You have cold, you are not cold'],
    ["I don't feel well", 'No me siento bien', 'me siento, from sentirse'],
    ['My head hurts', 'Me duele la cabeza', 'la cabeza, not mi cabeza'],
    ["I'm really happy", 'Estoy re contento', 're = really, very Argentine. contenta if you are a woman'],
    ["I'm bored", 'Estoy aburrido', 'aburrida if you are a woman. soy aburrido = I am boring!'],
    ['I slept badly', 'Dormí mal', 'Stress the end: dorMÍ'],
  ]],
  ['food', [
    ['When are we eating?', '¿Cuándo comemos?', 'The simple present works fine for plans'],
    ['What are we having for dinner?', '¿Qué cenamos?', 'cenar = to have dinner'],
    ['Do you want something to drink?', '¿Querés tomar algo?', 'querés, not quieres. tomar = to drink'],
    ['This is delicious', 'Está riquísimo', 'rico → riquísimo'],
    ["I'm full", 'Estoy lleno', 'll sounds like "sh". llena if you are a woman'],
    ['Shall I cook tonight?', '¿Cocino yo esta noche?', 'yo stresses that it is you'],
    ['Can you pass me the water?', '¿Me pasás el agua?', 'pasás, stress on the end'],
    ["I don't eat meat", 'No como carne', 'Brave thing to say in Argentina'],
    ['Do you want a coffee?', '¿Querés un café?', 'querés, not quieres'],
  ]],
  ['plans', [
    ['What are you doing today?', '¿Qué hacés hoy?', 'hacés, not haces'],
    ["Let's go out for a walk", 'Vamos a caminar', 'vamos a = let us, or we are going to'],
    ['What time are we leaving?', '¿A qué hora salimos?', 'Start with a: at what time'],
    ["I'm on my way", 'Estoy yendo', 'yendo starts with the "sh" sound'],
    ["I'm running late", 'Estoy llegando tarde', 'll sounds like "sh"'],
    ['See you tomorrow', 'Nos vemos mañana', 'Literally "we see each other"'],
    ["I can't today", 'Hoy no puedo', 'hoy first sounds most natural'],
    ['Do you want to come with me?', '¿Querés venir conmigo?', 'conmigo = with me, one word'],
    ["I'm going to bed", 'Me voy a dormir', 'Literally "I am off to sleep"'],
    ['What do you want to do this weekend?', '¿Qué querés hacer el fin de semana?', 'People also say el finde'],
  ]],
  ['home', [
    ['Where are my keys?', '¿Dónde están mis llaves?', 'llaves → "SHA-bes"'],
    ["I'm going to have a shower", 'Me voy a bañar', 'bañarse covers baths and showers'],
    ['Can you help me?', '¿Me ayudás?', 'ayudás → "a-shu-DAS"'],
    ['Turn off the light', 'Apagá la luz', 'Voseo command: apagÁ'],
    ['Close the door, please', 'Cerrá la puerta, por favor', 'cerrá, not cierra'],
    ['What are you watching?', '¿Qué estás mirando?', 'Argentines mirar the telly, not ver so much'],
    ["I'll be right back", 'Ya vuelvo', 'ya starts with the "sh" sound'],
    ['We need to buy milk', 'Tenemos que comprar leche', 'tener que = to have to'],
  ]],
  ['chat', [
    ['How was your day?', '¿Cómo te fue hoy?', 'Literally "how did it go for you today"'],
    ['Can you repeat that?', '¿Me lo repetís?', 'repetís, stress on the end'],
    ['Can you speak more slowly?', '¿Podés hablar más despacio?', 'podés, not puedes'],
    ['How do you say this in Spanish?', '¿Cómo se dice esto en español?', 'se dice = one says'],
    ['What does that mean?', '¿Qué significa eso?', '¿Qué quiere decir? works too'],
    ["What's your name?", '¿Cómo te llamás?', 'llamás, with the "sh" sound'],
    ['Nice to meet you', 'Mucho gusto', 'Un gusto is common too'],
    ["I don't know", 'No sé', 'Add "ni idea" for no idea'],
    ["You're right", 'Tenés razón', 'You have reason'],
    ['Sorry, I forgot', 'Perdón, me olvidé', 'olvidarse, so you need me'],
    ["Don't worry", 'No te preocupes', 'No hay drama is the casual version'],
    ['I miss you', 'Te extraño', 'extrañar, not echar de menos'],
  ]],
  ['out', [
    ['Where is the toilet?', '¿Dónde está el baño?', 'está for where something is'],
    ['How much is it?', '¿Cuánto sale?', 'Argentines ask what it "comes out at"'],
    ["I'm just looking, thanks", 'Estoy mirando, gracias', 'What to say to shop staff'],
    ["I'm lost", 'Estoy perdido', 'perdida if you are a woman'],
    ['Is it far from here?', '¿Queda lejos de acá?', 'acá, not aquí. quedar = to be located'],
    ['Can I pay by card?', '¿Puedo pagar con tarjeta?', 'con tarjeta = with card'],
    ["I'd like a coffee, please", 'Quiero un café, por favor', 'quiero is not rude here'],
    ["It's raining", 'Está lloviendo', 'll sounds like "sh"'],
    ["It's really hot today", 'Hoy hace mucho calor', 'Weather uses hace, it makes heat'],
  ]],
]

export const PROMPTS: Prompt[] = RAW.flatMap(([topic, list]) => list.map(([en, es, tip], i) => ({ id: `${topic}${i + 1}`, topic, en, es, tip })))
