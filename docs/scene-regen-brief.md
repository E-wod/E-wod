# Regeneration brief — ship seam + true-360° beacon (staged 2026-12-30)

Staged from the scene audit in `docs/scene-seam-audit-2026-12-30.md`. These
defects are baked into the current masters at take level; no frame surgery can
fix them honestly. **Generation is currently blocked by the account's video
limit** — this brief is ready to fire the moment budget returns. Nothing here
has been generated yet, and no placeholder footage has been substituted.

Standing rules for every take below (Eric's, non-negotiable):

- Construct the take to seam to its own beginning: first and last frames match
  by phase, ambient motion (waves, rain) stays live through the seam.
- No post-manufactured loops: no crossfades, no optical-flow tweens, no easing
  to a target frame, no reverse/ping-pong, no conformed duplicate frames.
- Native frame rate end-to-end (24 fps); if a take comes back at another
  rate, re-generate — do not pad it with duplicate frames.
- Portrait cuts: native vertical generation, zoomed out with foreground,
  never a balloon crop of the wide.

---

## Take 1 — Lighthouse/beacon: one true 360° rotation per loop (PRIORITY)

Replaces: `video/beacon.mp4`, `beacon-tablet.mp4`, `beacon-phone.mp4`,
`beacon-bg.mp4` (all four derive from the one master). Current master is a
pendulum: beam sweeps left → toward-camera flare → right → back along the
same arc (measured −154° → −20° → −153°), dwells ~1.1 s at the right extreme,
and its intensity phase doesn't match at the wrap (seam step 5.1× median).

**Choreography (phase-locked, constant angular speed, one rotation = one
loop, 9 s / 216 frames at 24 fps, same two-islands composition as the current
scene — lighthouse island foreground, skull island behind, ship in the
middle water):**

| Loop point | Beam azimuth | What the camera sees |
|---|---|---|
| 0 (frame 0) | pointing LEFT, at the ship | full wedge raking left across the water |
| ¼ (frame ~54) | pointing AWAY from camera | wedge collapses behind the tower; lamp seen from behind, dimmed/occluded — **the away phase** |
| ½ (frame ~108) | pointing RIGHT | full wedge raking right |
| ¾ (frame ~162) | pointing TOWARD camera | full flare, lamp blooming at the lens |
| end (frame 216 = frame 0) | pointing LEFT again | identical phase to frame 0, waves/rain live through the wrap |

**Pass/fail gates (measure with the audit scripts before accepting):**

1. **Away phase present** — at ≈¼ loop there must be frames where the beam
   wedge is behind the tower and the lamp is visibly dimmer. Absence of an
   away phase = automatic reject (this is exactly how the current take
   fails).
2. Beam-direction track (brightness-weighted angle around the lamp) advances
   **monotonically** through the full circle at roughly constant rate; no
   reversal, no dwell longer than ~0.3 s at any azimuth.
3. Wrap step ≤ ~1.5× the loop's median internal step, with beam angle AND
   beam energy matched at the wrap (the current take fails on energy:
   4.5 M vs 5.7 M units).
4. Registration: tower offset vs frame 0 within ±1 px all loop (the current
   take passes this — keep it that way).
5. Zero duplicate-frame steps; zero sharpness outliers.

Prompt skeleton (adapt to the generator's dialect, keep the phase language
explicit): "Locked-off wide shot, lighthouse on its rocky islet, skull island
behind, tall ship in the middle water, night storm, rain. The lighthouse beam
rotates one full 360-degree turn at constant speed over the shot: starts
pointing left toward the ship, rotates away from camera so the light passes
behind the tower and dims at the quarter point, points right at the halfway
point, sweeps toward the camera in full flare at three-quarters, and returns
to pointing left at the ship exactly as the shot ends, waves and rain moving
continuously throughout."

## Take 2 — Pirate ship: a loop that closes by phase, not by crossfade

Replaces: `video/ship.mp4`, `ship-tablet.mp4`, `ship-phone.mp4`. Current
master (v3 forever loop) was closed with a wrap crossfade: motion decays
3.6 → 1.3 and sharpness craters 496 → 178 over the last ~18 frames, and the
take was conformed with 26 duplicate frames (a 1-frame stutter every
~0.36 s). Its pitch/roll phase never recurs inside the 10 s, so there is no
honest re-trim.

**Spec:** same composition/grade as the current homepage ship (Eric approved
this scene; only its loop mechanics fail). Generate 10 s at native 24 fps
timed to **whole pitch/roll cycles**: the ship must complete an integer
number of full pitch-and-roll periods inside the take so the last frame is
the first frame's phase with motion still live. Prompt for the cycle
explicitly ("the ship rises and falls through exactly two full pitching
cycles, ending in the same attitude and motion as it begins, waves breaking
continuously, no slow-down at the end").

**Pass/fail gates:** wrap step ≤ ~1.5× median internal step with NO
crossfade (verify: last-18-frames motion and sharpness stay within ±25% of
the take's medians — no sag, no crater); zero duplicate-frame steps; a
diff-to-first-frame curve with a genuine interior minimum at the cycle
boundary (≈ the wrap), not a monotone crossfade descent.

**Interim option (Eric's call, not taken here):** the Bay movie's ship
master (`loop2-pirate-ship.mp4`) already measures clean — wrap ratio 0.80,
zero duplicate steps, zero sharpness outliers. Encoding it as the homepage
ship would fix the seam today, but it changes the homepage scene, so it
stays an option for Eric to order, not a repair to slip in.

## Take 3 — Captain background beacon + head hold (next captain generation)

Not a standalone take — requirements to fold into the next captain
generation (the current captain files are pending PR #123 and were not
touched by the audit):

- The background lighthouse in the captain scene must run the **same
  phase-choreographed 360° rotation** as Take 1 (it currently idles ~5.5 s
  as a short wedge, then pendulums across the frontal sky and back — no away
  phase). If the captain take can't carry a full rotation at its 11.33 s
  length, the beam must at minimum be mid-rotation with an away phase inside
  the loop, phase-matched at the wrap.
- **Head hold:** the current loop's frames 0–2 are near-identical with
  still-grade sharpness (+23% wide, +69% tablet vs the film's baseline) —
  the same defect family as PR #123's tail frame, at the opposite end. The
  next captain take must be live from frame 0 (verify: first three internal
  steps within normal motion range, head sharpness within ±15% of the take
  median).

## Island (no take staged — note only)

The island seam measures the cleanest on the site (wrap 0.54–0.60× median)
and Eric has not flagged it. Its master carries the same construction
artifacts as the ship's (31 duplicate steps, gentle crossfade tail) — if the
ship is ever regenerated, regenerating the island in the same pass, under
the same gates, would retire the stutter; it is not worth a generation
budget on its own.
