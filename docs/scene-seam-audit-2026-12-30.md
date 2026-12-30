# Scene audit — bad frames, seams, beacon behaviour (2026-12-30)

Eric's orders: (1) find other instances of the captain's prototype-frame defect in
the other scenes and clean up the seams; (2) the captain scene's background
lighthouse beacon does not rotate 360; (3) the pirate ship scene doesn't have a
clean seam; (4) the lighthouse scene has frames where the scene doesn't line up.

Method (same as the captain fix): every live cut on `main` (`faff682a`) was
decoded frame-by-frame. Per frame: Laplacian-variance sharpness and mean
frame-to-frame difference, robust outlier detection (median/MAD), frozen-step
detection, wrap step (last→first) vs the cut's median internal step, and — for
the lighthouse scenes — sub-pixel phase-correlation registration of the tower,
static-region diffs (tower shaft, sky), background-object centroid tracking,
and a brightness-weighted beam-direction track around the lamp. All findings
below were confirmed on frame grabs (evidence sheets in the staging folder
`workspace/blackbeardgraphics/scene-seam-fix/evidence/`).

**Headline result: no further prototype/still frames exist in any scene, and no
honest frame surgery exists for the remaining defects — they are baked into the
masters at construction level (crossfade tails, conformed duplicate frames, a
pendulum beam). Cutting frames or duplicating neighbours cannot fix them
without manufacturing motion, which is the banned practice. The ship seam and
the beacon's rotation are regeneration-class; a staged brief is in
`docs/scene-regen-brief.md`. This PR therefore changes no video files and bumps
no version tokens — the audit table below is the deliverable, with a clean bill
spelled out where the data gives one.**

## Eric's three named defects — verdicts

### (a) Captain scene background beacon — CONFIRMED: no 360° rotation

In the captain wide and tablet cuts the background lighthouse (left of frame;
the phone crop does not contain the lighthouse at all — verified by crop
geometry and frame grabs) behaves in two phases over the 11.33 s loop:

- **Frames 0–132 (0–5.5 s):** the beam is a short, dim wedge aimed at the ship,
  essentially static.
- **Frames ~144–264 (6–11 s):** the beam swings out into a long bright shaft
  that sweeps the frontal sky — up-left (frames ~168–190), down-left
  (~192–216), up again (~228–240), down-left (~252) — and returns to the short
  wedge by frame 264.

At no point does the beam point **away** from the camera (no dark/occluded
lamp phase), and the sweep **reverses back along its own arc** instead of
continuing around. That is a frontal pendulum, not a rotation. The lighthouse
scene's own beam measures the same way (below): a ~134° projected arc,
out-and-back. Generation-class — see the regen brief. (Captain files are not
touched here; they are pending in PR #123.)

### (b) Ship scene seam — CONFIRMED, and the cause is the loop's construction

The wrap's raw pixel step looks innocent (2.72 vs median step 3.05, ratio
0.89) **because the loop was closed with a wrap crossfade that forces the last
frame onto the first**. The dirtiness is in the ~0.75 s before the wrap:

- Frame-to-frame motion **decays from ~3.6 to ~1.3** over frames ~222–239 —
  the picture visibly eases/sags into the seam, then restarts at full speed.
- Sharpness **craters from ~496 to 178** (Laplacian variance) over frames
  226–234 inside the blend zone, then recovers — the ghost/soften signature of
  blended frames.
- Separately, the whole cut carries **26 duplicate-frame steps** (steps
  7, 15, 24, 32, 41, …; diff ≈ 0.04–0.08 vs ≈ 3.0 for real steps) — a frozen
  1-frame stutter every ~0.36 s, baked into the v3 ship master itself (the
  master shows the identical pattern; the phone cut is a different native
  vertical edit and has no stutter, but has the same crossfade tail softening,
  sharpness dips at frames 198–211).

A loop-point search over the whole master (diff of every frame to frame 0/1)
finds **no interior frame where the ship's pitch/roll phase recurs** — the
distance-to-first-frame curve falls monotonically through the crossfade tail.
There is no whole-cycle boundary to re-trim to. Dropping the duplicate frames
was considered and rejected: it would change the cut's duration (10.0 s →
8.9 s, breaking the homepage's per-scene text choreography timing), leave the
crossfade tail untouched, and still not close the seam. **Regeneration-class**
— brief staged. (For reference, the Bay movie's ship master `loop2` measures
clean — wrap ratio 0.80, zero duplicate steps, no sharpness outliers — so the
generator can produce a proper loop when the take is constructed for it.)

### (c) Lighthouse scene "frames that don't line up" — no positional misalignment exists in the data

Registration was measured three independent ways on the beacon wide cut (the
tablet/phone/bg cuts are crops/re-encodes of the same master frames):

- **Tower tracking** (sub-pixel phase correlation on the tower shaft, every
  frame vs frame 0): median offset (−0.03, +0.09) px at 1280×720; outside one
  window (below) the tower never deviates more than 0.75 px.
- **Sky static-diff** (near-static region, gain-compensated): maximum step
  0.90 vs median 0.33 — no jumps anywhere in the 216 frames.
- **Background objects:** the distant ship's centroid moves smoothly (largest
  single step 3.2 px, during the flare) and sits 3.3 px from its start point
  at the wrap; the skull-fire glow centroid is 7.1 px from start at the wrap.
  Nothing teleports or shifts on any frame.

The one anomalous window, **frames ~24–42**, is the beam's **toward-camera
flare passage**: mean frame brightness peaks at 94.3 (median 63.6) as the beam
swings across the tower and washes it out. The beam visually detaches from the
lamp there — the most likely source of the "doesn't line up" impression — and
the other is the **wrap itself**: the last→first step is 12.95 vs a 2.54
median (5.1×), because at the wrap the beam's *intensity phase* snaps (beam
brightness is still rising at the last frame, 4.5 M vs 5.7 M energy units at
frame 0) and the water phase jumps, even though the beam's *angle* matches
(−153° vs −154°). There are no isolated misaligned frames to replace —
replacing neighbours would fake a fix. Both causes are generation-class (the
pendulum take itself), covered by the same regen brief.

## Full audit table (live cuts on main @ faff682a)

Seam ratio = wrap step ÷ median internal step (≈1.0 is a clean hard loop;
manufactured crossfades also read low — see the sharpness/motion columns).

| Cut | Frames | Median step | Wrap | Ratio | Bad/still frames | Other findings | Verdict |
|---|---|---|---|---|---|---|---|
| ship.mp4 | 240 @24 | 3.05 | 2.72 | 0.89 | none | 26 duplicate steps; crossfade tail f~222–239 (motion 3.6→1.3, sharpness 496→178) | **Seam defective — regeneration-class** |
| ship-tablet.mp4 | 240 @24 | 4.10 | 3.57 | 0.87 | none | same master: 26 duplicate steps; tail sharpness dips f224–235 | **Seam defective — regeneration-class** |
| ship-phone.mp4 | 216 @24 | 4.95 | 5.35 | 1.08 | none | native vertical edit; no stutter; tail sharpness dips f198–211 (crossfade) | **Seam defective — regeneration-class** |
| island.mp4 | 240 @24 | 3.60 | 2.16 | 0.60 | none | 31 duplicate steps; gentle crossfade tail (sharpness 654→250 over f214–234) | Seam acceptable as measured; construction artifacts noted, no surgery applies |
| island-tablet.mp4 | 240 @24 | 5.09 | 2.77 | 0.54 | none | same master: 31 duplicate steps; same tail | Seam acceptable as measured; no surgery applies |
| island-phone.mp4 | 216 @24 | 2.88 | 3.99 | 1.38 | none | native vertical; mild tail sharpness dips f200–206 | Seam acceptable; highest island ratio, still no isolated-frame defect |
| beacon.mp4 | 216 @24 | 2.54 | 12.95 | 5.10 | none | beam = pendulum (see below); flare window f24–42; registration clean | **Seam + rotation defective — regeneration-class** |
| beacon-tablet.mp4 | 216 @24 | 2.88 | 14.83 | 5.14 | none | same master frames as wide | **Regeneration-class** |
| beacon-phone.mp4 | 216 @24 | 4.96 | 15.10 | 3.05 | none | same master frames | **Regeneration-class** |
| beacon-bg.mp4 | 216 @24 | 2.41 | 12.99 | 5.40 | none | same master as wide (subpage background) | **Regeneration-class** |
| captain.mp4 | 272 @24 | 3.13 | 2.66 | 0.85 | last frame (→ PR #123) | **NEW: head hold** — frames 0–2 near-identical (steps 0.095/0.090), sharpness 904 vs 734 baseline; background beacon pendulum (above) | Audit only — tail already in PR #123; head hold is a new finding for the next captain pass |
| captain-tablet.mp4 | 272 @24 | 4.01 | 3.70 | 0.92 | last frame (→ PR #123) | head hold sharper still: 1186 vs 703 baseline (+69%) | Audit only |
| captain-phone.mp4 | 272 @24 | 6.16 | 5.97 | 0.97 | last frame (→ PR #123) | head frames 0–7 sharpness outliers (z +6.1…+6.9); no lighthouse in crop | Audit only |
| splash-desktop.mp4 | 316 @24 | 5.82 | n/a | n/a | none | not a loop: held end frame f252–315 (by design, PR #121 — fade completes before the freeze); internal montage cut at step 193 (diff 63.3) is the scene change, by design | No defect |
| splash-tablet.mp4 | 316 @24 | 6.77 | n/a | n/a | none | same construction (montage cut diff 69.6 at step 193) | No defect |
| splash-mobile.mp4 | 316 @24 | 8.81 | n/a | n/a | none | same construction | No defect |

### Beacon beam track (all four beacon cuts agree; wide values shown)

Brightness-weighted beam direction in the picture plane, sampled every 2
frames: starts at **−154°** (pointing left, at the ship) → sweeps steadily to
**−89°** at frame ~32 (beam toward camera; beam energy peaks 1.32×10⁷ — the
flare) → continues to **−20°** (pointing right) by frame ~72 → **dwells**
~1.1 s at the right extreme (frames 72–98) → **returns along the same arc** to
−153° at frame 214. One full out-and-back oscillation per loop; the beam never
points away from the camera. **Pendulum — not a 360° rotation.** This is the
same behaviour previously flagged on the Bay lighthouse loop5, now measured
end-to-end.

### What was NOT done, and why

- **No frames were replaced in any scene.** The captain defect was a single
  isolated prototype frame; no equivalent isolated bad/still/baked frame
  exists in ship, island, beacon, or splash (zero sharpness outliers, zero
  diff spikes, zero mid-loop freezes other than the documented duplicate-step
  pattern). The remaining defects live in whole segments (crossfade tails) or
  whole takes (pendulum beam, non-recurring ship phase). Duplicating
  neighbours over a segment, or interpolating the duplicate steps away, would
  manufacture motion — the practice Eric banned after bundles v4–v7.
- **No re-trims.** Neither the ship nor the island master contains an interior
  whole-cycle loop point (verified by full diff-to-first-frame search).
- **No scene swaps.** The Bay ship master measures clean, but swapping the
  homepage ship scene is a creative decision for Eric, not a seam repair; it
  is noted as an option in the regen brief.
- **Captain files untouched** (PR #123 is open with the tail-frame fix; the
  head-hold finding above is reported for a future captain pass, and the
  background-beacon behaviour is generation-class in any case).
- **No img/ or video/ files deleted** (standing rule). No version tokens
  bumped — no video changed, so there is nothing to bump. Token locations, for
  the record: ship/island/captain/beacon `?v=` tokens live in `index.html`
  (hyper3/hyper3/hyper4/hyper5); beacon-bg (`hyper5`) and splash (`splash27`)
  tokens live in `main.js`.

### Verification

Full build from current main (`tools/build-site.cjs`) succeeds; all rendered
routes contain the expanded header and zero `{{` placeholders; logic tests
**37/37 pass** (apparel 8, gmail-invoice 12, kits 3, portrait 10, render-page
4). This PR adds documentation only.
