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
- **Drill Composer:** A note that names more than one worry becomes one drill.
  AI composes it from tested building blocks: a waiting car (1 to 3 car lengths
  back), the turn cue (automatic, on request or off) and people walking behind
  the car (up to 3). Each block sits next to the exact words it came from. The
  AI writes the three stages; code checks every value and requires each stage to
  be harder than the last, or plays fixed rising stages and says why. A
  ready-made drill plays while the AI works and after a failed call. See
  `src/app/api/compose/route.ts` and `src/lib/street/compose.ts`.
- **Two Courses and Three Cars:** A parallel shophouse street and a market
  reverse-bay court. A default Myvi, a compact sedan, and a family MPV. Keyboard
  driving with Training, Follow, and Driver’s Seat views. See
  `src/lib/street/courses.ts` and `src/app/practice/run-street.ts`.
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

![Module map of the practice plan, note reader, driving controls, simulation, replay and local journal](docs/diagrams/practice-modules.svg)

The plan sends a note to the reader or opens a saved drill. The learner confirms
the trigger and drives with the keyboard or a paired phone. The browser updates
the street and records the path from the same simulation tick. Review draws the
actual and reference paths. The journal saves the reviewed attempt’s summary.

| Module        | Files                                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Input         | `src/app/plan/plan.tsx`, `src/app/api/reading/route.ts`, `src/lib/street/reading.ts`                                                 |
| Vehicle Model | `src/lib/street/simulation.ts`, `src/lib/street/courses.ts`, `src/app/practice/run-street.ts`, `src/app/practice/vehicle-model.ts`   |
| Scoring       | `src/lib/street/replay.ts`, `src/app/practice/debrief.tsx`                                                                           |
| Coach         | `src/app/practice/portrait.tsx`, `src/app/practice/driving-sound.ts`, `src/lib/gostan/speech.ts`                                     |
| Phone         | `src/app/controller/page.tsx`, `src/app/api/controller/route.ts`, `src/lib/controller/session.ts`, `src/app/practice/pair-phone.tsx` |
| UI            | `src/app/page.tsx`, `src/app/practice/practice.tsx`, `src/app/journal/`, `src/app/settings/page.tsx`                                 |

## Built With Codex

**Build plan.** Turn a learner’s note into a drill, give the street one
simulation clock, then compare the measured path with a reference on the same
course. The demo runs with saved examples and keyboard input. The test suite
also exercises the live-reader fallback, phone pairing, and the learner’s
journal. [Product requirements](docs/PRD.md) · [Technical design](docs/TRD.md).

A tester found it hard to tell how to start parking practice. The Codex product
session opened the landing page at handset and desktop widths, reproduced the
missing first-screen action, and linked the hero directly to the guest plan.
[Navigation fix and test results](https://github.com/TolongLabs/Gostan/pull/17).

![How a tester report became a Codex change, a worker-written browser test and a checked pull request](docs/diagrams/codex-workflow.svg)

**What the agents did.** Codex implemented the navigation change and reviewed a
worker’s Playwright test. A Muse worker drafted the test. Its first version
tried to inspect a menu that closed as soon as the visitor chose a destination.
A Codex worker corrected the test. Codex ran it at 390 × 844 and 1280 × 800 and
checked the complete suite.
[Implementation and browser test](https://github.com/TolongLabs/Gostan/commit/1f4e2069cf2c3cdacf1aa058ca20f469a9be4e36).

**See the regression.** A first-screen check on the earlier landing page failed
with `element(s) not found` for “Start parking practice.” The replacement link
opens the plan without scrolling. Both viewport tests now visit History, return
to Practice Plan, and check which link is active. The change passed 171 unit
tests and 21 browser tests. To repeat the navigation checks locally, run
`bun run test:e2e e2e/navigation.spec.ts`.
[Earlier landing page](https://github.com/TolongLabs/Gostan/blob/a9af67e2a67daefc5479ac0923fcecf00852fbfe/src/app/page.tsx)
· [Navigation tests](e2e/navigation.spec.ts).

**Other product checks.** The replay test drives a kerb touch, retries the same
step and checks the personal result changes from one touch to zero. A separate
phone fix measured the time a scripted desktop held usable phone input under
latency, then tested pairing, driving and disconnect. The measured phone runs
are documented in the pull request. [Replay test](e2e/retry.spec.ts) ·
[Phone measurements and fix](https://github.com/TolongLabs/Gostan/pull/12).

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
