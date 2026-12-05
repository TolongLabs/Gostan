# Gostan Product Requirements

**Release objective.** A first-time visitor with a desktop browser can turn a
parking problem into a three-step exercise, drive one step, inspect their own
turn, and retry without a presenter. The judge can see why a different note
changes the exercise. The team owns the Vercel release.

## Audience and Scope

The primary journey is a Malaysian learner rehearsing between lessons before a
JPJ test. A licensed driver who avoids a contested bay has the same need. An
instructor can write an observation for the driver to confirm. The
[product overview](PRODUCT.md) defines the outcomes and the evidence behind the
audience choice.

| Priority                      | Included in This Release                                                                                                                                                                                                                             | Reason                                                                                 |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Essential judge path          | Guest entry, editable note, two saved examples, confirm/correct, two three-step ladders, keyboard drive, counted contact, personal replay, comparable retry and instructor handoff                                                                   | Demonstrates personalisation and learning in a single visit                            |
| Required experience           | George Town parallel and reverse-bay courses, Myvi, compact sedan and family MPV, Training and Follow views, round Taiga portrait with still recovery, synthesised sound and captioned impact, optional paired phone, on-device journal and settings | Matches the agreed simulator experience while comparing like-for-like attempts         |
| Separate build-day validation | Fresh live OpenAI notes, hosted cross-device session, projector performance, first-time tester comprehension and venue AV                                                                                                                            | Each needs an account, hardware, deployment or a person in addition to the local build |
| Product follow-on             | Second clearance cue, richer cockpit/mirrors, additional courses and vehicles, instructor distribution                                                                                                                                               | Candidate/design directions that require dedicated acceptance before promotion         |
| Outside the product claim     | Official JPJ assessment, road-readiness certification, anxiety diagnosis, on-road navigation, clinical treatment, nationwide outcome estimates                                                                                                       | The synthetic street and its measurements cannot establish these claims                |

## The First Two Minutes

| Moment     | Person’s Action                                                                | Observable Result                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Recognise  | Open the URL cold and choose **Try the parking drill**                         | One clear guest action leads to an editable learner note. Sound and a phone are optional.                                                      |
| Understand | Read the note or select a saved example                                        | Fine names what works. Trigger quotes the difficulty. Three steps show what the driver will face.                                              |
| Drive      | Start practice, reverse the gold hatchback and steer into the marked bay       | The goal, key mappings, current condition, touch count and reset are visible. The street responds to held and released input.                  |
| Learn      | Release after a scrape, review a driven attempt or open the example correction | The personal replay is identifiable, the first turn is marked when known, and the retry proposes one adjustment. An example has its own label. |
| Compare    | Retry, or return and choose the other parking problem                          | The retry uses the identical start. Switching the reading changes the ladder. The handoff gives one sentence for the next lesson.              |

A clean first attempt should move the learner forward. An early or incomplete
attempt should still be reviewable. Nobody needs to deliberately crash to
discover the value. The two-minute target ends when a first-time tester can
identify the trigger, drive and find a correction. Completing all six steps
across both ladders is a separate test.

## Reading and Confirmation

| ID  | Requirement                                                                                                   | Acceptance                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Accept a guest note of 1–1,200 characters in English, Malay or Manglish. Preserve it while reading.           | Empty or oversized input receives an actionable error. Editing invalidates an earlier reading. A late response cannot replace the newer text.                                         |
| R2  | Show a supported trigger with exact excerpts for Fine and Trigger. Identify an absent Fine phrase explicitly. | Every nonempty quoted phrase occurs in the entered text. “Waiting cars are fine” must not, on its own, select traffic pressure.                                                       |
| R3  | Let the writer correct the interpretation before committing to the street.                                    | Change the selected condition or swap the two excerpts. The resulting practice carries the confirmed trigger and the reading’s provenance. Returning from practice restores the note. |
| R4  | Show a named out-of-scope state for a slope, basement pillar or other unsupported scenario.                   | Quote the relevant phrase, explain the flat street-parking boundary and allow a revised note or a labelled example.                                                                   |
| R5  | Keep local examples playable during a provider error, malformed output, absent key or five-second wait.       | The entered text remains available on failure. An exact authored fixture says _Saved example_. A fresh successful model response says _Live reading_.                                 |

An instructor can enter “Boleh parkir seorang tanpa tegur, tapi bila kereta
belakang rapat terus gelabah.” The expected cause is “kereta belakang rapat” and
the practice changes following distance. In the contrasting marker note, “A car
waiting behind me is fine” belongs under Fine. These are regression cases for
meaning, not simple keyword matches.

The regression set contains 12 authored examples, including negation,
unsupported requests and the instructor’s Malay observation. All must match
their expected classification and spans. Live-reader acceptance adds previously
unseen paraphrases for both ladders. A fixture pass and a model-provider call
answer different questions.

## Practice Rules

| ID  | Requirement                                                                                                                                                                                                             | Acceptance                                                                                                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | A confirmed reading selects one ordered three-step ladder. Keep car, bay, starting pose, road and reference constant.                                                                                                   | Compare the two notes below. Verify that only the designed pressure condition varies within each ladder.                                                                             |
| D2  | Keep WASD and arrows active from entry. Forward/reverse and left/right may be held together. Releasing drive stops travel.                                                                                              | Press S or ↓ without pairing, steer into the bay, release, reset and repeat. Typing into a text field must not move the car.                                                         |
| D3  | Offer parallel parking on the shophouse street and reverse bay parking on the market court. Offer the default Myvi, a compact sedan and a family MPV. Let learners locate the target on a map and resume their attempt. | Kerb, bay and parked vehicles agree with visible collisions. Training shows the full approach. Follow tracks the car and shows the rear scene. Switching view preserves the attempt. |
| D4  | Give feedback once when contact begins. Distinguish kerb, parked or waiting vehicle and street boundary.                                                                                                                | A continuous kerb scrape counts once. Separating and touching again counts twice. A body contact leaves the kerb count alone and prevents a clean advance.                           |
| D5  | Use position and step settings to control cues.                                                                                                                                                                         | Marker step one fires _Turn in now_ once at the landmark, step two requires H or the cue button, and step three suppresses it. Traffic steps suppress the turn cue.                  |
| D6  | Completion requires a parked pose inside the target and appropriate alignment.                                                                                                                                          | Only completing without recorded contact unlocks the next step. Returning to the same step restores the original conditions. At the last step the debrief remains available.         |

**Traffic example.** The learner can park on a quiet street but turns early when
the vehicle behind approaches. Steps use three, two and one nominal car lengths.
The closest step can deliver one captioned horn as the waiting car advances.
Audio adds pressure within that step. It has no effect on collision math or
scoring.

**Course and car selection.** The learner chooses the manoeuvre independently of
the pressure ladder. Reverse bay parking finishes with the vehicle inside a
perpendicular stall and facing the aisle. Changing course or car starts a new
attempt at step one. Earlier journal records reopen as Myvi parallel parks. Only
the same course, vehicle, trigger and step qualify as a measured retry.

**Marker example.** The waiting vehicle is fine. The learner turns late when the
landmark disappears. The waiting car is stationary at the easiest distance
throughout. The trained variable is cue assistance. The current release has one
position-triggered turn cue. The proposed second “centre the wheel” cue needs
independent geometry and a one-shot regression case.

## Replay, Retry and Handoff

| ID  | Requirement                                                                        | Acceptance                                                                                                                                                                                          |
| --- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | Identify the learner’s path, clean reference and first turn on a common plan view. | Use a solid learner path, dashed reference and markers. A missed turn onset produces no invented offset. Reduced motion shows the completed paths.                                                  |
| F2  | Express the first turn difference in metres along the approach.                    | Earlier and later are labelled. The correction suggests one adjustment. Touch count, vehicle contact and parked/unfinished state remain visible alongside the offset.                               |
| F3  | Compare only actual attempts on the same trigger, step, course and vehicle.        | Display previous and current kerb counts and offsets when available. Preserve ties and regressions. An empty start cannot be reviewed. A labelled example never replaces the prior personal result. |
| F4  | Give the learner a statement they can take into a real lesson.                     | State the trigger and the next thing to observe. Display the practice-only JPJ label. A clean park does not imply exam readiness.                                                                   |

The learner can close the debrief, replay the path, retry the same step or
advance when eligible. Reloading ends the active simulation. A compact journal
on this browser retains reviewed attempts until the learner clears it. A draft
note and its reading stay in the current browser tab. Raw trajectories stay in
the active session.

## Phone, Coach and Accessibility

1. **Pair and approve.** Desktop offers a QR and code. The phone joins, both
   devices display a challenge, the desktop approves, and the learner explicitly
   enables controls. On local Wi-Fi the code or QR must resolve to a reachable
   desktop address. The hosted path uses the same HTTPS origin.
2. **Drive and recover.** Phone offers direction, hold-to-move, brake, touch
   steering and optional tilt with centring. Sensor denial leaves touch controls
   available. Lost control input expires within its 650 ms lease. Blur,
   disconnect and reset neutralise inputs. Fresh motion requires explicit enable
   or a fresh pairing. Keyboard driving remains available.
3. **Read feedback.** Taiga idles, reacts to a cue, reacts to a scrape and
   acknowledges clean completion in a round side crop. The viewport gives a
   short damped impact. Captions, contact counts and labels remain readable when
   muted. Reduced motion suppresses shake and portrait animation. Audio begins
   on an intentional gesture and loops stop on release, mute, reset and exit.
4. **Recover graphics.** A failed WebGL initialisation offers a planar street
   using the same dimensions, rules and keys. Slow or missing portrait assets
   select local stills. The scene stays playable independently of the coach’s
   renderer.
5. **Operate unaided.** Buttons have text or accessible names. Show status
   changes in words. Preserve keyboard focus when retrying and bring the
   personal debrief into view. Verify legibility on the venue projector and
   layout on an actual phone.

## Measurement and Release Decisions

| Gate                    | Owner                                    | Required Observation                                                                                                                                              | Decision on a Miss                                                                                                         |
| ----------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Functional candidate    | Engineering lead, supported by QA        | Typecheck and tests pass, a real guest drive exercises both ladders, keyboard fallbacks and two-browser pairing, and production build runs with a shared database | Fix the failing path or hand off the last verified candidate with the missing capability identified                        |
| Hosted guest journey    | User as Vercel operator                  | Fresh session on public HTTPS opens practice without login. One real handset drives, brakes, loses its connection and recovers.                                   | Keep the local laptop and keyboard ready. Keep hosted pairing labelled unavailable while its gate is open.                 |
| First-use comprehension | lama-67, with DrxgClanPC as backup       | Give an unexposed tester the URL and no instructions. Record time, first help request, selected trigger, retry discovery and what they would ask the instructor.  | Change the first unclear prompt or action and repeat with another unexposed tester.                                        |
| Product claim           | Learner and instructor in a future pilot | Compare consecutive attempts under identical conditions, including incomplete attempts, and record what the instructor sees at the next supervised lesson         | Report simulator effects and missing observations separately. Keep road transfer, lesson savings and pass rates unclaimed. |

Record note-submit to first controllable street in seconds, with reading source,
success, fallback and timeout recorded separately. QA can time the exercise
locally without uploading the note. Count completed steps separately from kerb
touches. Joining a drill and abandoning it before a turn remains an incomplete
observation.

For criterion 06, the evidence owner preserves the genuine Myvi reference-path
regression, the test that exposed it, and the corrected result. The repository
history and tests carry that evidence. The learner can revisit their local
journal. An in-app developer evidence drawer remains a follow-on surface.

The 11:00 steering gate, 12:00 fresh-note gate, 13:00 projector/portrait gate
and 15:00 cold rehearsals have different evidence. A local browser automation
result cannot close a human or venue gate. Run `bun run check` and
`bun run test:e2e` before a release. The [technical design](TRD.md) and
[Last Light design system](DESIGN.md) define the detailed handoffs.

## Simulator Settings and Coaching Access

A learner can mute the coach from the driving HUD or Settings. Muting interrupts
the current cue and leaves captions visible. Driving effects, spoken language
and starting camera are separate choices, remembered on this browser. Settings
offers a preview of the approved Hana voice in English or Bahasa Melayu.
In-session settings pause the simulation and preserve the current turn. The
paired handset confirms when the desktop saves a personal attempt.
