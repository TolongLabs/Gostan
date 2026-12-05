# Gostan

Gostan is a parking practice app for Malaysian learner drivers. It rehearses
parallel parking and reverse bay parking between real lessons. The learner
describes the hard part in English, Malay, or Manglish. The app turns the note
into a three-step drill on a George Town street. The learner drives each step,
inspects the attempt, and carries one request into the next lesson.

## Features

- **Note Reading:** A guest note returns Fine and Trigger excerpts or a named
  out-of-scope state. Saved examples play offline. A configured key enables live
  readings. See `src/app/api/reading/route.ts` and `src/lib/street/reading.ts`.
- **Two Courses and Three Cars:** A parallel shophouse street and a market
  reverse-bay court. A default Myvi, a compact sedan, and a family MPV. Keyboard
  driving with Training and Follow views. See `src/lib/street/courses.ts` and
  `src/app/practice/run-street.ts`.
- **Counted Contacts and Replay:** A sustained scrape counts once. The replay
  shows the learner path, the clean reference, and the first-turn offset in
  metres. Retry restarts from the identical pose. See `src/lib/street/replay.ts`
  and `src/app/practice/debrief.tsx`.
- **Phone Controller:** QR and six-digit code pairing turns a phone into a
  controller. Hold-to-move, brake, and tilt steering drive the same attempt.
  Keyboard driving stays available. See `src/app/controller/page.tsx` and
  `src/lib/controller/session.ts`.
- **Coach and Sound:** A round portrait reacts to cues, scrapes, and clean
  parks. Captions carry each event. Synthesised engine, scrape, and horn sounds
  play after a gesture. Pre-rendered voice lines cover English and Bahasa
  Melayu. See `src/app/practice/portrait.tsx` and `public/gostan/speech/`.
- **Journal and Settings:** The browser keeps reviewed attempts, history, and
  analytics. Settings cover coach speech, language, driving effects, and
  starting camera. See `src/app/journal/` and `src/app/settings/page.tsx`.

## Run It Locally

- **Prerequisites:** Bun 1.4+ and Node 22+.
- **Install:** `bun install`
- **Setup:** `bun run setup`
- **Start:** `bun dev`, then open http://localhost:3000
- **Keys:** Every key in `.env.example` is optional. A blank `DATABASE_URL` uses
  PGlite with no server. Blank social keys switch social login off. Blank
  `OPENAI_API_KEY` and `GOOGLE_GENERATIVE_AI_API_KEY` keep the offline fake
  model. The app runs offline with a fake AI model when no key is set (see
  `src/lib/ai.ts`).

## Tests

- **Full Check:** `bun run check` runs lint, typecheck, and unit tests.
- **Browser Tests:** `bun run test:e2e` runs the Playwright specs in `e2e/`.

## How It Works

```mermaid
flowchart LR
    Note["Note Input<br/>src/app/plan/plan.tsx"] --> Route["Reading Route<br/>src/app/api/reading/route.ts"]
    Route --> Reader["Reader<br/>src/lib/street/reading.ts"]
    Reader --> Sim["Vehicle Model<br/>src/lib/street/simulation.ts"]
    Sim --> Views["Street Views<br/>src/app/practice/street-view.ts"]
    Sim --> Score["Scoring<br/>src/lib/street/replay.ts"]
    Score --> Debrief["Debrief UI<br/>src/app/practice/debrief.tsx"]
    Sim --> Coach["Coach<br/>src/app/practice/portrait.tsx"]
    Views --> App["Practice UI<br/>src/app/practice/practice.tsx"]
    Debrief --> App
    Coach --> App
```

| Module        | Files                                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Input         | `src/app/plan/plan.tsx`, `src/app/api/reading/route.ts`, `src/lib/street/reading.ts`                                                 |
| Vehicle Model | `src/lib/street/simulation.ts`, `src/lib/street/courses.ts`, `src/app/practice/run-street.ts`, `src/app/practice/vehicle-model.ts`   |
| Scoring       | `src/lib/street/replay.ts`, `src/app/practice/debrief.tsx`                                                                           |
| Coach         | `src/app/practice/portrait.tsx`, `src/app/practice/driving-sound.ts`, `src/lib/gostan/speech.ts`                                     |
| Phone         | `src/app/controller/page.tsx`, `src/app/api/controller/route.ts`, `src/lib/controller/session.ts`, `src/app/practice/pair-phone.tsx` |
| UI            | `src/app/page.tsx`, `src/app/practice/practice.tsx`, `src/app/journal/`, `src/app/settings/page.tsx`                                 |

## Built With Codex

The team used OpenAI Codex agents to write modules and tests. Agents worked
under the repo rules in `AGENTS.md` and the skills in `.agents/skills`. Each
change passed checks before it shipped.

## Credits

- **Coach Stills:** `public/gostan/coach/` holds four stills (`relaxed.png`,
  `happy.png`, `determined.png`, `sheepish.png`). The app shows them when the
  live portrait cannot load.
- **Wordmark Font:** Unbounded, `public/gostan/last-light/unbounded.woff2`.
  Licence: `public/gostan/last-light/unbounded-LICENSE.txt` (SIL Open Font
  License 1.1).
- **Icon Set:** `public/gostan/last-light/icons/`. Licence:
  `public/gostan/last-light/icons/LICENSE` (MIT, Phosphor Icons).

## License

Gostan ships under the MIT License. See `LICENSE`.
