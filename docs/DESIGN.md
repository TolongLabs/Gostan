# Gostan Frontend Design System

**Last Light is the approved design system for Gostan.** Gostan helps a driver
rehearse the part of parking that makes them hesitate. The website explains the
idea. The dashboard turns the driver’s own words into a practice plan and
records attempts. During practice, the desktop displays the street and the phone
controls the car.

Use the
[Design System index](https://www.figma.com/design/weik0A1t0KbeBTsSQq4TU8?node-id=3-17)
for tokens, main components and interaction states. Use the
[approved Last Light screens](https://www.figma.com/design/weik0A1t0KbeBTsSQq4TU8?node-id=13-2)
for composition, cropping and placement. The screen data and pairing code are
illustrative.

## Brand, Voice and Imagery

| Element            | Specification                                                                                                                                                                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Mark               | Returning Lane is a single-colour folded lane marking. Keep clear space of at least one quarter of its height. Use the transparent [light-theme SVG](sources/design/last-light/gostan-glyph-light.svg) or [dark-theme SVG](sources/design/last-light/gostan-glyph-dark.svg).                                             |
| Wordmark           | Set Gostan in Unbounded Bold with −5% tracking in the standard lockup. Use the brand master for scale and alignment. The oversized footer wordmark has its own crop.                                                                                                                                                     |
| Photography        | George Town between rushes: repeated five-foot-way arches, timber shutters, an open bay and a small parked car. Day uses [morning light](sources/design/last-light/george-town-day.webp). Night uses [blue hour](sources/design/last-light/george-town-night.webp). Preserve recognisable street geometry when cropping. |
| Voice              | Calm, specific and encouraging. Preserve the driver’s wording, including mixed-language input. The coach describes an observable event and offers one adjustment: “The rear wheel touched the kerb. Start the turn a little later.”                                                                                      |
| Case and hierarchy | Headings, subheadings and lead text use Title Case. Body copy uses sentence case. Preserve names, quoted input and units. Give each action, status and navigation destination one owner within the view.                                                                                                                 |

Group content using space, alignment, changes of surface or bento cards.
Horizontal divider lines are banned. Icons and CTAs use solid ink, a sharp
outline or a pressed edge. Glow, bloom and blurred halos on these elements are
banned.
[Brand and Voice](https://www.figma.com/design/weik0A1t0KbeBTsSQq4TU8?node-id=3-50)

## Colour and Material Tokens

Choose the role first. Resolve its value from the active theme. Keep the active
route, session, form values and scroll context when switching. Use the saved
preference when present, otherwise use the system colour scheme. The switch’s
accessible name describes the destination, such as “Switch to Night Theme” or
“Switch to Dark Theme”.

| Semantic Role        | Day                   | Night                 | Use                                                     |
| -------------------- | --------------------- | --------------------- | ------------------------------------------------------- |
| Canvas               | `#DADED3`             | `#1D282C`             | Background behind the workspace                         |
| Glass Surface        | `#F9F8ED`             | `#263133`             | Shell panels, tinted before blur                        |
| Card Surface         | `#FFFEF4`             | `#334041`             | General cards and neutral feedback                      |
| Text                 | `#24291F`             | `#F5F2E6`             | Headings, readings and body copy                        |
| Text Secondary       | `#535E50`             | `#BDC8BA`             | Captions, units and secondary navigation                |
| Selection            | `#D3DAB0`             | `#445344`             | Selected destination or option                          |
| Stipple Highlight    | `#929634`             | `#EADF85`             | Background dots near a fine pointer                     |
| Ready Ink / Surface  | `#24392C` / `#D1DEC0` | `#E3F2DE` / `#33463B` | Readiness or successful recovery, with a text label     |
| Error Ink / Surface  | `#6C3023` / `#F2DED2` | `#FFDCCB` / `#4D322B` | Invalid input, failed work or an interrupted connection |
| Action Ink / Surface | `#F4F0E5` / `#23261F` | `#23261F` / `#F4F0E5` | High-emphasis action on an ordinary surface             |
| Focus Ring           | `#24291F`             | `#F5F2E6`             | Keyboard focus against the surrounding theme surface    |

The primitive palette also includes Paper `#F4F0E5`, Asphalt `#23261F`, Signal
`#F5EA4C`, Surface `#E6E2D4` and Ready `#D1DEC0`. Signal yellow identifies the
active control or an important reading, especially against asphalt. Pair it with
text or a symbol so colour never carries the meaning alone.

### Surface Composition

1. **Canvas.** Start with the canvas colour and a quiet 16 px stipple grid. On a
   fine pointer, brighten only nearby dots. The live study uses a 160 px radius.
   Touch and reduced motion keep the pattern still.
2. **Shell.** Tint the reading surface and give it about 6 px backdrop blur. The
   rail, drawer and mobile masthead use about 10 px. Let the background show
   through without competing with labels.
3. **Cards.** Use a stronger tint, an 8 px backdrop blur and one fine inside
   edge. The material study uses 80% day and 82% night opacity for standard
   tiles. Use a local scrim beneath text on a photographic card.
4. **Overlays.** Opening a drawer, modal or raised picker dims and slightly
   blurs the obscured context. Use a 5 px backdrop blur. The modal study uses a
   39% day scrim and a 54% night scrim. Keep the active panel sharp; dismissing
   it restores the underlying view.
5. **Fallback.** If backdrop filtering is unavailable, use a sufficiently opaque
   theme surface. Preserve the hierarchy and readable text at both extremes of
   the background image.

Measured ratios on **opaque fills** are 10.89:1 day and 13.45:1 night for body
text on canvas, 8.79:1 and 8.66:1 for ready feedback, and 7.75:1 and 9.05:1 for
error feedback. Check the rendered composite over a photograph or glass. Use at
least 4.5:1 for normal text and 3:1 for large text and meaningful non-text
indicators.
[Semantic Token Reference](https://www.figma.com/design/weik0A1t0KbeBTsSQq4TU8?node-id=38-238)

## Type, Icons and Geometry

| Role                       | Face               | Approved Size                                                                             | Leading and Tracking  |
| -------------------------- | ------------------ | ----------------------------------------------------------------------------------------- | --------------------- |
| Website hero               | DM Sans Bold       | 103 px desktop, 63 px phone                                                               | 104%, −3%             |
| Editorial heading          | DM Sans Bold       | 48 px desktop, 39 px on the phone landing                                                 | 104%, −3%             |
| Workspace overview heading | DM Sans Bold       | 39 px desktop                                                                             | Auto, normal tracking |
| Editorial body             | DM Sans Regular    | 22 px desktop, 19 px phone                                                                | Auto, normal tracking |
| Captions and readings      | Geist Mono Regular | 14 px reference caption; enlarge critical speed or angle readings to fit their instrument | Auto, normal tracking |
| Standard wordmark          | Unbounded Bold     | 22 px reference lockup                                                                    | Auto, −5%             |

Use the
[named Figma text styles](https://www.figma.com/design/weik0A1t0KbeBTsSQq4TU8?node-id=35-245)
for their matching roles. Let editorial text wrap at intermediate widths. Keep
values with their units, including `3 km/h`, `−8°` and `2 car lengths`. Put long
driver quotes in a wrapping text region.

Use **Phosphor Regular** at 18–24 px in navigation and actions. Reserve
Returning Lane for identity. Aim for at least 44 × 44 px of interactive area
around an icon, even when the visible glyph is smaller. Controller thumb targets
are at least 56 px high. General controls use 8–12 px corner radii; cards use
16–20 px. Use the Figma collection **Gostan / Geometry** for the named
measurements.
[Iconography](https://www.figma.com/design/weik0A1t0KbeBTsSQq4TU8?node-id=3-65)

## Controls and Interaction

Use the Gostan masters and their text properties. A semantic HTML element or
shadcn/ui primitive can supply behavior; apply Gostan styling to every visible
CTA, field, picker, dropdown and scrollbar.

| Control              | Behavior                                                                                                                                                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primary action       | Default, focus, hover, pressed, busy and disabled are distinct variants. Enter or Space activates. Pressed uses a subtle inset or displacement. Busy keeps its width, communicates progress and suppresses duplicate submission. Disabled has a nearby explanation. |
| Text field           | Keep the visible label when content is entered. Focus has a sharp outline. On validation failure, retain the value and associate the error text with the field. For a pairing code, preserve leading zeros and allow paste.                                         |
| Dropdown or picker   | Show the current selection on the trigger and distinguish it with a check in the open menu. Arrow keys move among options; Enter commits. Esc closes and restores focus to the trigger.                                                                             |
| Drawer or modal      | Move focus inside, contain Tab and Shift+Tab, expose a close action and make the obscured context inert. Restore focus to the invoker after dismissal. Use the dim-and-blur treatment in both themes.                                                               |
| Scrollbar            | Use a custom track and thumb with idle and active states. Keep the effective pointer target larger than the thumb. Preserve wheel, touch, keyboard and ordinary content scrolling.                                                                                  |
| Navigation and theme | Expose the current page and accessible names for icon-only buttons. Theme switching preserves the location and updates imagery, surfaces, chart ink and controls together.                                                                                          |
| Controller           | A held pedal changes the command only while engaged. Release, pointer cancellation, focus loss or disconnection clears the movement command. Keep brake, gear and pause distinguishable by placement and label.                                                     |

Hover must have a keyboard or touch equivalent. Maintain a visible focus
indicator against its immediate neighbour. Use a polite status announcement
after normal operations; communicate connection loss once and leave its recovery
action available.
[Interaction States](https://www.figma.com/design/weik0A1t0KbeBTsSQq4TU8?node-id=38-218)
·
[Input and Accessibility](https://www.figma.com/design/weik0A1t0KbeBTsSQq4TU8?node-id=38-230)

## Website

**Landing.** Give the street one clear focal point and keep enough quiet image
area behind “Own the Last Metre.” Follow with the driver’s own words, the
coach’s interpretation of the trigger, three practice conditions and the
explanation of how the phone controls the car. Preserve a single primary entry
into the workspace. Fill the current viewport with the day or blue-hour
photograph. Preserve the street vanishing point and the two-line headline on
wide and short screens. On scroll, a local, textured mist mask rises into the
next section’s paper colour. Reduced motion keeps a fixed soft edge. The Explore
link reaches the first section through ordinary page navigation.

**Masthead.** Start transparent over the hero. Across the first 240 px of
scroll, ease the asphalt fill from 0% to 96%; at 120 px it is 48%. The brand,
journal link and theme control keep their position. In reduced motion, use a
solid masthead.

**Footer.** Place the brand, grouped links and bottom wordmark over one
continuous George Town illustration. Use paper mist at the top and an asphalt
scrim near the bottom. Fade the upper strokes of the large Gostan wordmark and
crop approximately 5.5% of its ink height at the viewport edge, around 12 px in
the reference desktop view and 3 px on the phone. Preserve the link contrast
independently of the decorative wordmark.
[Website Patterns](https://www.figma.com/design/weik0A1t0KbeBTsSQq4TU8?node-id=34-179)
·
[Footer Reference](sources/designs-from-x/studies/yasirahmadnoori/2112951780938313992.md)
· [Working Masthead Study](sources/design/last-light/masthead-scroll-study.html)

## Workspace and Data

| Layout                    | Navigation and Reading Surface                                                                                                                                                                             |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop above 760 px      | 248 px expanded sidebar or 80 px compact rail. Keep an 8 px outer inset and gap. On hover or focus, crossfade the brand glyph to the panel icon over 160 ms. Clicking the brand toggles the rail.          |
| Phone at 760 px and below | A 56 px masthead owns the page title. A custom drawer up to 280 px wide opens from the leading edge. Closing, choosing a destination or returning to desktop restores a usable focus location.             |
| Overview                  | Use a six-column board with two wide cards above three secondary cards and 12 px between cards. On phones, stack current practice, recent attempts, controller, next condition and activity in that order. |
| Plan and history          | Plan creation preserves the driver’s exact words and shows how they map to the practice conditions. History lists the latest attempt first, with date, condition and kerb-touch count.                     |

**Analytics.** Display chronological chart values oldest first. In the reference
series `2, 0, 1, 0, 1, 0`, six attempts produced four touches and three clean
runs. A recorded zero remains visible; a missing reading displays a dash and is
excluded from the denominator. Provide a text equivalent with the unit, order
and values. Compare like attempts on the same street and condition before
offering a coaching conclusion.
[Charts and Session Records](https://www.figma.com/design/weik0A1t0KbeBTsSQq4TU8?node-id=39-327)

**Overflow.** Let wide and compact navigation change independently of the
reading area. Wrap long copy and translated labels. At the mobile breakpoint,
reflow content into one column; chart labels, units and actions must remain
reachable.
[Responsive Anatomy](https://www.figma.com/design/weik0A1t0KbeBTsSQq4TU8?node-id=38-226)
· [Working Workspace Study](sources/design/last-light/shell-material-study.html)

## Paired Practice

During driving, frame GostanAI like a round headcam at the side of the street
view. Crop the live model to the head and upper shoulders. Keep the eyes and
mouth visible throughout all four reactions. Use the same framing for the
fallback still. Reserve space at the edge so the portrait never covers the
parking gap, approaching car, ghost path or controls. Put the cue caption beside
the portrait, outside the circular crop.

| State           | Desktop                                                                                           | Phone                                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Pairing         | Display the six-digit code for the current session.                                               | Accept the code and identify invalid or expired input inline.                                                              |
| Calibration     | Keep the session in setup.                                                                        | Rotate to landscape, hold level and set the centre point.                                                                  |
| Active          | Keep the street clear. Pin step identity, connection, speed, gear and one coach cue at the edges. | Tilt to steer. Hold Move to travel; release to stop. Keep brake and direction within thumb reach.                          |
| User pause      | Stop the car and preserve the current attempt.                                                    | Suspend movement. Offer an explicit resume or finish action.                                                               |
| Connection loss | Stop immediately, dim and blur the street, and explain how to recover.                            | Lock driving input. Pair again, centre and explicitly resume. A recovered network connection alone never restarts the car. |
| Debrief         | Show the result, a comparable previous attempt when available and one correction.                 | Confirm that the attempt was saved and link to history.                                                                    |

Use words together with state colours. Keep readings legible over both street
images. If only one attempt exists, show that result and explain when comparison
becomes available.
[Session Lifecycle](https://www.figma.com/design/weik0A1t0KbeBTsSQq4TU8?node-id=38-234)
·
[Paired-Device Patterns](https://www.figma.com/design/weik0A1t0KbeBTsSQq4TU8?node-id=34-187)

## Feedback and Recovery

| Situation           | Show                                                          | Preserve or Restore                                                   |
| ------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------- |
| First visit         | “No Sessions Yet” and an entry into the practice plan.        | Keep history empty until an attempt exists.                           |
| Preparing a plan    | “Preparing Your Street” and an in-place progress treatment.   | Retain the driver’s description. Reduced motion uses a static status. |
| Partial results     | “One Attempt Recorded” with the available result.             | Wait for a second comparable attempt before showing a delta.          |
| Invalid input       | A specific inline correction, such as “Enter all six digits.” | Preserve the entered digits and focus the invalid field.              |
| Recoverable failure | “Practice Couldn’t Load” with one retry action.               | Reuse the original input and avoid creating a duplicate plan.         |
| Interrupted session | “Phone Disconnected” with an explicit recovery action.        | Keep the attempt paused through pairing and recalibration.            |

The
[Feedback and Recovery component](https://www.figma.com/design/weik0A1t0KbeBTsSQq4TU8?node-id=38-222)
includes editable headings and descriptions. The
[Product Components shelf](https://www.figma.com/design/weik0A1t0KbeBTsSQq4TU8?node-id=36-598)
holds reusable cards, theme switches, the mobile masthead, HUD instruments,
telemetry and the driver-response field.

## Playable Street

Use [Three.js](sources/design/parking-street.md) for the shophouse street and
the market parking court. Use the morning George Town reference for warm
directional light, shaded five-foot ways, painted shutters and quiet asphalt.
Keep the parking gap readable at the playing camera angle. A plan view uses the
same positions if WebGL is unavailable. The cinematic approach view remains an
art reference.

### Simulator Camera References

The default **Training** view uses the elevated Crossy Road-style framing of the
localhost demo. **Follow** is an exterior third-person camera trailing the
selected car, with the open-world camera feel requested by the team. Both views
share the same attempt. Switching must preserve pose, steering, practice step
and contact count. The round coach portrait stays clear of the bay and cues.

Use chaosiris’s
[overhead training reference](sources/design/parking-views/overhead.png) for bay
markings and turn-in landmarks. Preserve the
[cockpit reference](sources/design/parking-views/cockpit.png) for mirror
visibility and a later driver-seat view.

### George Town, Vehicle and Feedback

Build two fictional George Town practice locations in morning and blue-hour
light. Use shaded five-foot ways, shophouse shutters, local shop signs and kerb
drains. Show the approaching car clearly at every pressure step. Use the
currently listed Myvi 1.5 AV as the default vehicle reference. The optional blue
compact sedan has a long boot and a lower roof. The burgundy family MPV has a
high roof, rails and a third side window. The HUD map opens a full-street plan
with a ring around the learner’s car, a marked bay and the actual distance to
its centre. On the market court, perpendicular stall lines, market awnings and
the signed hall distinguish the course at a glance. Use the active course’s
actual image on its selection card.

Pair each contact with a caption, local sound and a short damped shake of the
street viewport. Keep text and controls still. Mute and reduced motion work
independently. One sustained contact produces one reaction.

## Simulator Settings

Use the journal rail and reading surface for the settings page. Group coach
speech, English or Bahasa Melayu, and the spoken preview in the first card.
Group driving effects and the starting camera in the second. The simulator gear
opens the same controls without losing the attempt. The portrait, captions and
driving effects remain available with coach speech muted. The product owner
delegated this composition and approved Hana as the coach voice.
