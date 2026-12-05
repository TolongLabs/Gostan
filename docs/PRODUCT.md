# Gostan Product Overview

Gostan helps a driver rehearse the particular moment when parking breaks down,
on a parallel street bay or a perpendicular market stall. A learner who turns
too early when a car queues behind them needs traffic pressure they can increase
gradually. Someone who parks comfortably in traffic but loses their reference
point needs a cue they can gradually give up. Both people can describe their
difficulty in ordinary language, drive the same bay, see where they turned, and
take a specific request into their next lesson.

The name is familiar Malaysian shorthand for reversing. **GostanAI** is the
small coach beside the street. The product’s promise is a repeatable experiment
between real drives. The unit of progress is one manoeuvre under one named
condition.

[Problem and cost](#the-problem-and-its-cost) ·
[People and decisions](#who-uses-gostan) · [Worked example](#one-lesson-left) ·
[Outcomes and evidence](#outcomes-and-evidence) ·
[Pilot](#path-to-an-instructor-pilot)

## The Problem and Its Cost

A learner may know how to reverse, check the rear corner and straighten the
wheel. In a lesson, the instructor also supplies timing. On a busy street, a
waiting driver changes how long a learner feels able to pause. Saying “I’m bad
at parking” loses the distinction between a missing landmark and a rushed
decision. Repeating an entire lesson or playing a generic parking level gives
little evidence about which detail changed the result.

For a licensed driver, the cost may be an available space they regularly pass
up. For a trainee, the next opportunity to repeat the move may be a booked
lesson. One Malaysian academy lists RM300 for a refresher course and publishes
the applicable tax separately. That is a concrete example of what instructor
time can cost. It does not quantify what a Gostan user would save.
[Metro Driving Academy course](https://metrodriving.com.my/en/driving-refresher-course/)
· [Academy FAQ](https://metrodriving.com.my/en/faq/)

The motivating account comes from the teammate who proposed Gostan and holds a
licence. The opening story below is fictional. The team has neither a
representative survey nor a national estimate of people who avoid parking. A
fictional George Town shophouse street puts the learner near a plausible queue
and a visible kerb. Its location makes the scene recognisable without making
claims about Penang drivers.

## Who Uses Gostan

| Person                                     | Trigger to Open the Product                                   | What They Need to Do                                                                                            | What They Take Away                                                              |
| ------------------------------------------ | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Learner preparing for a JPJ lesson or test | Yesterday’s parallel park worked until another car approached | Describe the moment and repeat it before their next lesson, with the same starting geometry                     | A description of when their turn changed and a request for supervised practice   |
| Recently licensed or returning driver      | They leave a usable space when someone waits behind them      | Try a low-pressure version privately and increase the pressure after completing the step                        | A familiar manoeuvre they can discuss or practise with an experienced instructor |
| Driving instructor                         | “I can’t park” is too broad to choose an exercise             | Supply an observation in Malay or English, let the learner confirm it, and compare it with the next real lesson | A specific condition and a turn landmark to observe                              |
| Unaccompanied judge                        | They receive a link with no presenter or equipment            | Reach a working exercise, switch the trigger, see a fair comparison and understand its limits                   | Inspectable evidence of what the note changed and what the simulator measured    |

The learner is the primary decision-maker. An instructor can author a note
without opening an institutional account. The desktop operates as a guest.
Pupils do not have to pair a phone, be filmed, or supply a name. A school could
distribute the link between lessons. Paid enrolment, class administration and
instructor dashboards are business hypotheses outside the prototype.

## One Lesson Left

A learner has one lesson left before the JPJ test. The last parallel park went
well on an empty street. When a car rolled closer, the learner rushed the turn
and clipped the kerb. They open the desktop link and read the prefilled example.

> On a quiet street I can parallel park. When the car behind creeps closer, I
> rush the turn and clip the kerb.

1. **Read.** The app identifies the quiet street as fine and quotes “the car
   behind creeps closer” as the trigger. The learner can correct the reading. A
   built-in example says _Saved example_. A fresh supported note can use the
   configured OpenAI reader.
2. **Drive.** Step one starts with a silent waiting car at the easiest distance.
   The learner reverses the gold Myvi into the marked bay using the keyboard.
   The learner may switch to an exterior Follow view or pair a phone. Both
   control the same attempt.
3. **See the mistake.** A sustained scrape counts once. On release, the learner
   sees their own path, its first turn and the clean reference. A distance such
   as 0.21 m early describes a measured turn in this scene. The comparison
   explains which adjustment to try.
4. **Retry.** The car returns to the identical start. The display includes both
   contact counts, turn differences when available, and whether the car reached
   the bay. A zero-touch abandoned attempt is visibly unfinished. A clean
   completed park unlocks the next condition.
5. **Take it to the lesson.** The learner can ask, “Can we repeat the park with
   a car waiting behind me and check when I turn?” The instructor can observe
   the same named mistake from the passenger seat.

Someone who parallel parks comfortably can choose **Reverse Bay Parking** and
practise backing into a market stall between two cars. A learner switching from
a hatchback to a compact sedan or family MPV can rehearse the longer body with
its own reference turn. Opening the course map pauses the run and shows how far
the car is from the bay. The journal compares attempts only within a matching
setup.

An instructor can make the same traffic exercise in Malay. In “Boleh parkir
seorang tanpa tegur, tapi bila kereta belakang rapat terus gelabah,” the phrase
“kereta belakang rapat” identifies pressure from behind. The fact that the
learner can park alone matters just as much.

A judge who parks cleanly on the first attempt can open a labelled example
correction. It never enters the learner’s attempt comparison. A judge can also
choose the second note, where waiting traffic is fine and losing the marker
causes the error. Watching the cue change while the street stays fixed makes the
effect of the reading visible.

## What Changes Between Ladders

| Confirmed Trigger              | Step 1                                        | Step 2                                           | Step 3                                                                    | Controlled Conditions                                                                    |
| ------------------------------ | --------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| A waiting car makes me rush    | Silent waiting car, three nominal car lengths | Following car approaches the two-length setting  | Closest one-length setting, with a captioned horn under the pressure rule | Turn cues stay off. The bay, starting pose, vehicle and reference stay fixed.            |
| Without the marker I turn late | Automatic turn cue at the landmark            | Request the cue using H or the on-screen control | Complete the approach unaided                                             | The waiting car stays at its original setting. The geometry and reference are identical. |

The steps use a small library of designed conditions. “A car waiting behind me
is fine” must not generate a traffic-pressure drill merely because it mentions a
car. A request to learn a basement turn around a pillar has no corresponding
block. The product explains that limit and lets the learner change the note.

## Where AI Helps and People Decide

| Decision                               | Who Owns It                                                        | Evidence the Learner Can Inspect                                                                |
| -------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| What the driver meant                  | The model proposes a reading. The learner confirms or corrects it. | Fine and Trigger reproduce excerpts from the note. Unsupported requests receive an explanation. |
| What to practise next                  | The confirmed trigger selects a validated ladder in code.          | Three named conditions and a fixed bay make the change explicit.                                |
| When a cue fires or a collision occurs | The desktop simulation uses vehicle geometry and input.            | A position cue, caption, contact count and replay agree on the same attempt.                    |
| What the result means for a real drive | The learner and instructor discuss what to try and observe.        | One handoff sentence and the _Practice drill · Not official JPJ scoring_ label.                 |

GostanAI reacts to those events through a round portrait. The character gives
the learner a consistent place to look for a cue or acknowledgment. The captions
and replay carry the information if hearing, motion, graphics or connectivity is
limited. The reader has no authority over steering, contact counts, official
scores or advancement.

## Outcomes and Evidence

| Outcome                                     | How to Measure It                                                                                                                                                                 | How to Interpret It                                                                                        |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| The drill matches the stated difficulty     | For supported notes, compare the learner-confirmed cause with the selected ladder. Include notes with negation and unsupported scenes. Track corrections and refusals separately. | Twelve authored multilingual fixtures exercise the mapping. They do not estimate accuracy on unseen notes. |
| A learner can find and adjust one mistake   | Compare first turn position in metres and kerb entries on consecutive attempts at the same step. Record completion on both.                                                       | Improvement, no change and regression all count as observations. Missing turn onset has no numeric error.  |
| The activity stands on its own              | Time from opening the guest URL to driving and finding a correction or retry. Ask a fresh tester which phrase changed the drill.                                                  | Two minutes is a usability target. Automated walkthrough speed is supporting engineering evidence.         |
| The next real lesson has a specific purpose | Ask the learner what to request and the instructor whether the named fault recurs during a comparable supervised park.                                                            | This is a pilot endpoint. A simulated clean park establishes performance only in the simulator.            |

The primary pilot measure is the proportion of observed learners who can name
their trigger, complete a comparable retry and state one actionable request for
their instructor. The denominator includes everyone starting the pilot exercise.
Report abandonment and missing instructor observations separately. A change in a
JPJ pass rate, money saved, treatment benefit or lasting confidence would
require a different study.

## Evidence and Alternatives

Parking trainers can teach a sequence of reference points. Driving simulators
already model a street, collisions and steering. Lessons provide real traffic,
mirrors, instructor judgement and physical feedback. Gostan’s distinction is the
combination a judge can inspect in one session: the learner supplies the
condition, confirms the reading, drives that condition, then retries against
their own measured mistake. The team’s comparison of products is desk research.

A published pilot studied 14 patients in a therapist-led virtual-reality
intervention for driving fear. It motivates a research question about
progressively harder situations. Its clinical population, supervision and
intervention differ substantially from a browser parking exercise. Gostan makes
no clinical efficacy claim.
[Kaussner et al., PLOS ONE](https://doi.org/10.1371/journal.pone.0226937)

## Path to an Instructor Pilot

| Stage               | Product Decision                                                                                                                                                                          | Evidence Required to Proceed                                                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Prototype           | Offer parallel and reverse bay parking in George Town, a default Myvi, a compact sedan, a family MPV, two pressures and keyboard access. Offer a phone controller for people who want it. | Verify real inputs, deterministic replay, self-guided correction, offline examples and honest outcome labels.                                  |
| Venue demonstration | Host a guest URL on Vercel after clearance. Preserve the local laptop run.                                                                                                                | A first-time tester can explain their ladder, the physical phone stops on disconnect and the projector can show the street and coach together. |
| Instructor pilot    | Invite one willing school to try the exercise between lessons. Obtain consent before collecting individual observations.                                                                  | Compare the learner’s account with the instructor’s observation. Review cases where the reading, relative difficulty or cue was wrong.         |
| Return visits       | The prototype remembers reviewed outcomes on this device, with an explicit clear action. The journal can reopen the matching drill. The full replay stays in the mounted session.         | Establish that a second visit is useful and that a shared laptop cannot expose the previous learner’s note.                                    |
| Expansion           | Use observed demand to choose the next manoeuvre, vehicle or instructor workflow.                                                                                                         | Each vehicle needs its own geometry and verified clean path. Willingness to use or pay remains an open commercial question.                    |

The [product requirements](PRD.md) define what someone must be able to do. The
[technical requirements](TRD.md) define how the implementation preserves the
comparison. The [design system](DESIGN.md) defines the judge and learner
surfaces.
