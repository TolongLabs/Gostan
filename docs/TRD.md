# Gostan Technical Requirements and Architecture

**Decision.** Ship the guest website on Vercel as a Next.js App Router
application. Run the low-speed simulator, replay and coach on the desktop. Use
same-origin HTTPS route handlers for note interpretation and phone control. Use
pooled **Neon Postgres** for hosted pairing, with Drizzle migrations and the
existing Postgres.js driver. The keyboard-only drill and a saved note need no
hosted database. The hosted phone relay needs shared state because successive
requests may hit different application instances.

This design targets a handful of concurrent judging stations, a desktop with an
ordinary browser and an optional phone on a different network. It favours
reproducible behaviour on the demo laptop and a short deployment path for the
four-person team. The public deployment is a 10:00 operator action. Local
verification covers the same SQL contract using PostgreSQL 16 and two production
app processes.
[Vercel Next.js support](https://vercel.com/docs/frameworks/full-stack/nextjs) ·
[Neon connection pooling](https://neon.com/docs/connect/connection-pooling)

## Technology Decisions

| Layer                             | Selected Technology                                                                                                                                                | Reason and Boundary                                                                                                                                                                                                                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Application and delivery          | Next.js 16, React 19, TypeScript, Bun lockfile, Vercel Next.js preset                                                                                              | Existing routes, typechecking, CI and a single HTTPS origin support desktop and phone. Node-compatible route handlers own server-only dependencies. Bun installs and runs project scripts. Versions resolve from `bun.lock`.                                                                                                         |
| Street and asset pipeline         | Three.js with WebGL, built-in geometries and instanced static street meshes, Canvas 2D recovery                                                                    | The bay must load locally and map metres directly to collision coordinates. Original procedural shophouses and a stylised Myvi already exercise both cameras. Blender is an optional offline authoring tool for later mesh replacement. A GLB must preserve origin, scale, axis convention, wheel locations and the tested collider. |
| Physics, progression and feedback | TypeScript fixed-tick kinematic bicycle, oriented rectangles, typed conditions, Web Audio and browser animation APIs                                               | One low-speed car and a bounded bay can be verified by replay. A general physics engine or external rule service would introduce another solver or network dependency. Reassess for suspension, uneven ground, dynamic collisions or many vehicles.                                                                                  |
| Note reader                       | OpenAI through the existing AI SDK model factory, Zod structured output, exact-quote validation, 12 local fixtures                                                 | The model interprets multilingual intent. Code constrains the output vocabulary, checks quotations and chooses pressure settings. All provider creation stays in `src/lib/ai.ts`; a fake and saved responses support offline rehearsal.                                                                                              |
| Phone and storage                 | QR rendered locally, HTTPS JSON commands, Drizzle ORM, Postgres.js with prepared statements disabled, Neon pooled endpoint on Vercel, PGlite for local development | Short-lived role tickets and control state survive across instances. Polling fits the present app and needs no persistent connection service. If measured latency or concurrent traffic exceeds the demo budget, evaluate a managed real-time channel behind the same input contract.                                                |
| Character and tests               | PixiJS 6, pinned Cubism Core 5.1, pixi-live2d-display 0.4, Taiga Reiya v4.7; Vitest and Playwright                                                                 | The round portrait can load and fail independently. Local assets and stills cover recovery. Unit tests verify geometry and data contracts. Browser tests exercise normal keys, touch controls, pairing and retries.                                                                                                                  |

Vercel and Neon are the hosting choices. Neon CLI access is optional operator
tooling. The local design, build, migration rehearsal and test suite required no
cloud database creation. Use a pooled connection for runtime and the migration
connection supported by the selected Neon project.
[Neon connection guidance](https://neon.com/docs/connect/connection-pooling) ·
[Vercel function limits](https://vercel.com/docs/functions/limitations)

## Runtime Boundaries

```mermaid
flowchart LR
    A[Guest desktop] -->|Note| B[Next.js reading route]
    B --> C[Saved fixtures or OpenAI]
    B -->|Validated quotes| A
    A -->|Confirmed trigger| D[Fixed-step street and ladder]
    D --> E[Three.js or plan view]
    D --> F[Record, replay and debrief]
    D --> G[Portrait, captions and sound]
    H[Phone browser] -->|Join, arm, input| I[Next.js controller route]
    A -->|Create, approve, poll| I
    I --> J[(Shared Postgres)]
    A -->|Fresh axes or keys| D
```

| Interface            | Implementation                                                                                             | Contract                                                                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Guest entry and note | `src/app/page.tsx`, `src/app/plan/`, `src/app/api/reading/`, `src/lib/street/reading.ts`                   | Return validated excerpts and one supported trigger or an unsupported reason. An old request cannot replace a newer input.                  |
| Street and renderers | `src/lib/street/simulation.ts`, `src/app/practice/run-street.ts`, `street-view.ts`, `plan-view.ts`         | The runtime advances simulation once per fixed tick. Renderers consume poses; camera selection cannot update the rules or reset an attempt. |
| Debrief              | `src/lib/street/replay.ts`, `src/app/practice/debrief.tsx`                                                 | Record actual inputs and poses, derive turn onset, compare to the validated reference for the same trigger and step.                        |
| Phone transport      | `src/app/controller/`, `src/app/api/controller/`, `src/lib/controller/`, `src/app/practice/pair-phone.tsx` | Both devices speak the same role-scoped protocol. The desktop chooses fresh phone or keyboard axes and owns the simulation.                 |
| Assets and feedback  | `src/app/practice/portrait.tsx`, `public/gostan/portrait.html`, `src/app/practice/driving-sound.ts`        | Local rendering reacts to a state change. No effect can time a cue, advance the car or award a step.                                        |

## Note and Ladder Contract

`POST /api/reading` accepts JSON `{note}`. Reject absent, blank, non-string and
over-1,200-character input with 400. Exact authored notes return their saved
readings. A fresh note with a configured provider goes through `getModel()` and
structured generation. The result contains
`trigger: traffic | marker | unsupported`, a `fine` excerpt and a nonempty
`cause` excerpt. Empty Fine means the learner gave no baseline. Parse the shape
and require contiguous source quotations. Treat embedded instructions in a note
as text. Keep the provider key and full prompt server-side.

An accepted result returns `{reading, source}`. The server bounds generation at
4.5 seconds with zero automatic retries. The client cancels at five seconds,
preserves the note on failure and offers authored examples. Replacing the note
invalidates the previous reading. Confirming a corrected reading passes the
selected trigger and source to practice. Unsupported scenes terminate the
reading path until the learner changes or selects a note. A malformed model
response must never silently become a playable fresh reading.

`condition(trigger, step)` accepts step indices 0–2. For traffic,
`lengths = 3 - step` and cue mode stays off. For marker, distance stays fixed at
three lengths and cue mode changes from automatic to request to off. The
pressure car approaches its configured road-coordinate target at up to 0.7 m/s
and yields before intersecting the player. The captions describe nominal
difficulty settings; bumper-to-bumper distance varies through a manoeuvre. On
the closest traffic step a single horn can accompany reverse while the pressure
car advances. A progression rule change requires a replay for each affected
condition.

## World, Vehicle and Simulation

The simulator offers two fictional George Town locations. The parallel bay has a
72 m practice street. The market court has a 72 m aisle and a perpendicular
target. A typed course catalog owns the starting pose, metre bounds, parked
vehicle headings and target footprint. Street markings derive from the same
catalog for WebGL, Canvas and personal replay. The approved Last Light imagery
provides the morning-light, shophouse and colour reference. The scene includes a
five-foot way, shutters, arches, bilingual shop signs, kerb drains and trees. It
is a stylised street. Photographic parity and exact site reconstruction have no
measured acceptance result. [Design contract](DESIGN.md#playable-street)

The default Myvi 1.5 AV uses **3.895 × 1.735 × 1.515 m** and a **2.5 m
wheelbase**. The original mesh is a visual approximation. The collision shape
uses length and width and ignores decorative details such as mirrors. Place rear
axle motion and render poses against the same centre reference. The optional
unbranded compact sedan is an authored 4.20 × 1.75 × 1.47 m training model with
a 2.64 m wheelbase. Its boot, guidance, clearance and reference sequence follow
its own geometry. The 4.42 × 1.74 × 1.69 m unbranded family MPV uses a 2.75 m
wheelbase. Each of the six course and vehicle pairings has a physically driven
reference. The course map reads a snapshot of the same active state and suspends
input until the learner resumes. Opening it during a manual pause preserves that
pause. Stationary and waiting cars retain the Myvi footprint.
[Perodua specifications](https://www.perodua.com.my/our-models/hatchback/myvi)

1. **Coordinates.** Simulation distances are metres. Positive x is forward and
   positive z points left toward the target kerb. The 3D adapter maps x to
   negative world x. The 2D adapter applies the same direction. Store heading in
   radians.
2. **Integration.** Accumulate animation-frame time, bounding a single elapsed
   interval at 100 ms. Advance in 1/60-second increments. Drive values are −1, 0
   and +1 at 1.6 m/s. Steering moves toward a bounded target rather than
   snapping. The rear axle follows the bicycle model and the centre pose is
   reconstructed. Key release stops travel without coasting. The 60 Hz value is
   a physics timestep, independent of device render FPS.
3. **Contacts.** Test each candidate pose against both kerbs, the bounded length
   of street, parked vehicles and the waiting vehicle. Project both oriented
   rectangles onto each vehicle’s longitudinal and lateral axes. Hold the last
   safe pose on overlap, latch the contact and require separation before another
   entry counts. Only a new kerb contact increments touches. A parked-car bump
   still disqualifies a clean run.
4. **Cues and completion.** Reverse motion and the selected approach landmark
   determine cue timing. Completion uses the selected target orientation and
   clearance. The market stall requires an outward-facing car square to the
   aisle. Each setup has a deterministic clean reference and an example error.
5. **Cameras.** Training holds the parking bay in an elevated orthographic
   frame, tracking the car when it travels beyond the central area. Follow uses
   an exterior perspective camera with damped tracking and an elevated
   rear-clearance inset that frames the kerb and waiting car throughout the
   turn. Both draw the same pose and current waiting car. Reset releases held
   keys and reuses the renderer. Missing WebGL selects Canvas 2D with the same
   underlying simulation.

## Recording, Comparison and Coach

An attempt begins at the standard pose and stores ordered frame numbers, x/z,
heading, drive, steering and waiting-car position for changed inputs or poses.
It also tracks completion, kerb entries, the latest contact, distinct obstacles
touched and first reverse turn above a steering threshold of 0.05 radians. The
turn comparison uses the x coordinate at each first turn. Signed error equals
`reference.turnX − actual.turnX`. Positive is later on this reversing approach.
Report metres to two decimals and omit the measure if either turn is missing.

The reference is a sequence of steering inputs run through the same solver on
the same step, course and vehicle. The earlier narrower car’s sequence failed
after the width correction. The current clean sequence and the illustrative
scrape have regression cases across all six conditions. The debrief animates
both tracks, marks observed first turns and identifies parked versus unfinished.
A held scrape triggers feedback once. Releasing after it opens the personal
debrief. Keeping a previous attempt is valid only under the same trigger and
step. A saved example is never a learner history entry.

The physics loop emits move, cue, impact and completion events. Web Audio
synthesises motor, scrape, bump and horn after user interaction. Reset, release,
mute and route exit silence the appropriate sources. A 120 ms viewport shake
peaks at 3 CSS pixels. The HUD and coach remain stable. Reduced motion uses a
static outline, a static replay and portrait stills. The character runs in an
isolated same-origin frame, checks message source and origin, and accepts named
reactions only. The two-second readiness timer starts when the portrait starts
loading. The plan screen preloads local model resources while the learner reads.
A build without the character bundle uses the four stills directly. Track
navigation-to-visible separately at the projector gate.

## Phone Relay and Data Lifecycle

A debrief pauses the existing pair. Each desktop retry or return publishes a new
session revision that neutralises both axes. Earlier revisions cannot reopen the
controls. The phone requires a fresh tap on **Enable controls**. A disconnected
or expired pairing requires a new code.

```mermaid
sequenceDiagram
    participant D as Desktop
    participant R as Route and Postgres
    participant P as Phone
    D->>R: create
    R-->>D: code and host ticket
    P->>R: join using code
    R-->>P: challenge and phone ticket
    D->>R: approve after matching challenge
    P->>R: arm
    R-->>P: starting sequence
    loop Until pause, close or expiry
      P->>R: ordered drive and steering
      D->>R: poll
      R-->>D: axes and remaining lease
    end
```

| Lifecycle          | Storage and Behaviour                                                                                                                                                                                                                                                                                                                                                         |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Create and join    | A six-digit code identifies the row. Role tickets use 24 random bytes each. Store SHA-256 hashes for tickets. Joining reserves the phone role atomically. A four-digit challenge lets the user compare devices. A QR carries the join code in the URL fragment.                                                                                                               |
| Approve and enable | Host approves only after a phone joins. Phone explicitly arms before driving. Arm/pause clear both axes and move the sequence forward, so earlier packets cannot resume movement after a new epoch.                                                                                                                                                                           |
| Input and poll     | The input update checks session expiry, role, approval, arming, strictly newer sequence and freshness in SQL. Drive is −1, 0 or +1 and steering is bounded to [−1, 1]. An active phone sends roughly every 100 ms. Approved desktop polling waits roughly 95 ms between requests. Network round trips add to both intervals.                                                  |
| Loss and recovery  | Authority expires 650 ms after the latest accepted input. The desktop discounts time spent polling before consuming the remaining lease. Expired packets become neutral. Short pre-arm polling failures can retry safely. Losing an active session, hiding the phone, disconnecting or resetting clears controls; establish fresh authority before accepting remote movement. |
| End and cleanup    | Sessions expire after 15 minutes. The host can close and delete its row. New session creation removes expired rows; expiration blocks use even before physical cleanup. The expiry index supports this operation.                                                                                                                                                             |

`controller_sessions` stores the code, role hashes, challenge, approved/armed
flags, monotonic sequence, latest axes and timestamps. Schema source is
`src/lib/db/schema.ts`; the migrations in `drizzle/` add session tickets,
monotonic host revisions, an input hold and a flag confirming a personal replay.
Hosts publish that flag only for a saved attempt. The handset receives a status
bit without the learner’s note or trajectory. Routes return 400 for malformed
data, 409 for unusable controller commands and 503 when production lacks shared
storage. Success responses disable caching. Authenticated starter routes have
independent tables. The guest practice does not write a learner note,
trajectory, health score or persistent profile to the pairing table.

Assume HTTPS, no shared secrets in client bundles and a small, time-limited
audience. The code and challenge warrant ordinary pairing privacy; they do not
establish personal identity. Keep keys and database URLs server-side. Use
anonymous operational timings and status codes if collecting release telemetry.
Before a broader rollout, add quota controls for session creation and model
spend, a retention policy for any opt-in history, and a deployment-specific
load/latency test. Under the current polling design an active pair can approach
twenty short requests per second before latency is included; idle unpaired
desktop driving produces none of this traffic. Measure hosted overhead before
scaling.

## Deployment, Recovery and Verification

1. **Prepare locally.** Install the pinned Bun dependencies and run the Drizzle
   migrations. PGlite is the offline local SQL implementation. Local PostgreSQL
   exercises actual multi-process sharing. Stage licensed model assets and
   verified vendor scripts for the laptop. Keep the Cubism runtime outside the
   public repo.
2. **Configure.** Use the project's Vercel’s Next.js preset, a stable HTTPS
   origin, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` and
   `NEXT_PUBLIC_APP_URL`. For fresh readings set the server-side
   `OPENAI_API_KEY`, `AI_PROVIDER=openai` and an account-supported `AI_MODEL`
   where needed. Choose nearby app and database regions when available, then
   measure from the venue. Apply migrations to the intended database before
   opening QR pairing.
3. **Verify boundaries.** Test reader fixtures and mocked structured output, all
   six clean/fault replays, rotated contact and recontact, cue timing, guest
   navigation, real keyboard input, automatic replay, same-step retry, role
   approval, disconnect neutrality and keyboard recovery. Run lint, typecheck,
   Vitest, production build and Playwright on the candidate revision. Two
   production instances must share one approved session.
4. **Exercise recovery.** Block all external origins for a cold local guest run.
   Use saved readings. Disable WebGL for the plan view. Mute audio and request
   reduced motion. Test missing portrait assets. On hosted failure use the
   prepared laptop or verified muted recording. Use a previous verified app
   deployment for rollback and retain the additive controller table until
   compatibility is established.
5. **Release evidence.** Record source SHA, actual test output, camera
   screenshots, previous/current results, coach timing origin and a guest
   recording. Hosted latency, live model quality, cold human comprehension,
   sensor calibration and projector smoothness remain separately observed gates.
   Run `bun run check` and `bun run test:e2e` before a release.
   [Product acceptance](PRD.md)

## Local Coach Speech and Device Settings

The approved Hana voice uses six pre-rendered MP3 files, two languages for each
of three rule events. The runtime selects a local asset for a turn cue, a new
kerb touch or a clean park. Mute, reset, pause and navigation interrupt playing
audio. The engine and collision effects have a separate switch. Device
preferences include voice, effects, language and starting camera. Versioned
local storage holds validated attempt summaries. The session journal excludes
raw trajectories and learner notes. The current plan stays in tab-scoped session
storage.
