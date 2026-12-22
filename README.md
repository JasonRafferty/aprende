# Aprendé

A phone-first phrasebook PWA for learning **Argentinian (Rioplatense) Spanish**: voseo, lunfardo and everyday phrases.

- **La biblioteca:** 102 hand-picked Argentine phrases in 9 situations, each with the standard-Spanish version and a tip
- **My Book:** pick the phrases you want (tap, or swipe right); your own categories
- **How do Argentines say…?** ChatGPT gives the natural porteño way to say anything, not a literal translation
- **Check with ChatGPT** for phrases you add by hand; **Explain more** on any phrase (saved after the first time)
- **Audio** in an Argentine, Spain, Mexican or neutral accent with the phone's voices, normal or slow
- **Learn:** asks how you'd say everyday things in Spanish; say it out loud, Whisper on the server writes it down as Spanish, ChatGPT rates it out of 10, then play the answer back. Tap any Spanish word for its meaning. Mark questions relevant or not, save them to your book, make 10 more on any subject, and review what's due
- **Stats:** average score, streaks, mastered, strongest and weakest topics, last 14 days, most missed
- Your book lives on the server and on the phone: works offline, syncs when back online; JSON backup in Settings
- Conversation (Home): someone says something in Spanish, you reply out loud, and they may ask you something back
- Touch: swipe between tabs, edge-swipe back, hold a phrase for options, swipe left for the next question

AI runs through the **Codex CLI signed in with your ChatGPT account**: no API key needed.
`prototype/` holds the original single-file prototype.

After adding built-in phrases, run `npx tsx scripts/words.ts` and `npx tsx scripts/hints.ts` to look up their word meanings and hints.

## Run locally

```sh
codex login              # once, sign in with your ChatGPT account
cp .env.example .env
npm install
npm run build && npm start      # http://localhost:3710
npm run dev                     # Vite on :5174 with API proxy
```

## Deploy (Mac mini)

```sh
ssh macmini
git clone git@github.com:JasonRafferty/aprende.git ~/apps/aprende   # first time
cd ~/apps/aprende && git pull
docker compose -f compose.server.yml up -d --build
docker exec -it aprende codex login --device-auth   # once: sign in with ChatGPT
```

Then add a public hostname `aprende.jrapp.co.uk -> http://aprende:80` to the existing jrapp Cloudflare tunnel.

Stack: React + Vite PWA, Hono on Node 24, built-in `node:sqlite`, Codex CLI (ChatGPT sign-in).
