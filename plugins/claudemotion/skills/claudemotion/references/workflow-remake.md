# Remake: a reference video, shot by shot, with the user's product

The user sends a video they like (an ad, a launch film, a promo) and wants the same film for their own product: the same rhythm, shot sizes, camera moves, compositions and transitions, with their product, their words and their colors.

## What is copied and what never is

Copied (the blueprint): cut times and shot lengths, shot types and framing, camera moves and their speed, composition, transitions, text rhythm (when a title appears, how long it holds, how big it is), the light mood, the pacing curve.

Never copied: the reference's footage or frames, its logos and brand names, its product design, its slogans and copy, its music and voice, its characters. Write new titles for the user's product, design the user's product, pick music with a similar tempo and mood (royalty-free, or the user's own track). If the user asks to reuse the reference's music or footage, say it belongs to someone else and that platforms will claim or block it.

## Steps

1. **Setup**: `check_env.py`, then `init_project.py . --format <edit|3d|long>` for the output (3D for product films, long for 2D motion graphics, edit when the user also has their own footage).
2. **Analyze the reference**:
   `python <skill>/scripts/remake.py analyze <reference.mp4>`
   It finds every cut (also in motion graphics with one background color), keyframes every 0.5 s, contact strips, colors and the camera motion per shot, and extracts the sound. Look at `remake/overview.jpg` and every `remake/strips/sNN.jpg`. For a fast or tricky moment (a transition, a whip, a morph) look frame by frame: `remake.py frames <t0> <t1> --every 0.05`.
   Analyze the sound too: `python <skill>/scripts/analyze.py remake/audio.wav remake/beats.json` gives tempo and beats; check whether the cuts sit on beats.
3. **Write the shot list** from what you saw, and show it as a table:
   `# | time | length | what we see (reference) | camera | text | transition | our version (product, words) | engine`
   Fill `notes` and `remake` per shot in `remake/ref.json` as well. Mark every shot whose content the user must supply (screen UI, a fact, a feature name).
4. **Ask** (AskUserQuestion) only what the reference and the brief leave open: the product and its look (or a model), names and facts for every title, colors, music, which shots to drop or add, length (same as the reference by default).
5. **Build** with the matching workflow: products in 3D (`workflow-3d.md`, one Blender shot per reference shot with the same length, lens feel and move), motion graphics in a long page (`workflow-long.md`), footage in edit mode. Keep the reference's shot boundaries exactly: copy `start`/`end` from `ref.json` into the EDL or the scene table.
6. **Compare**: `python <skill>/scripts/remake.py compare out/video.mp4` writes `remake/compare.mp4` (side by side) and `remake/compare.jpg` (both at the middle of every shot). Check timing, framing and move direction per shot; fix what drifts. The remake should feel like the reference with a different product, not like a copy of its pixels.
7. **Sound and delivery** as usual: music with a similar tempo, the sound bank on cuts and titles, `mix.py`, `mux.py`, deliver, `history.py add` (archetype: remake), report placeholders.

## Reading the analysis

- `motion.label`: static, pan left/right, tilt up/down, push in, pull out, fast, or "content moves in a still frame" (motion graphics, a turning product with a locked camera). The numbers are percent of the frame per second: 5-15 is a slow move, 30+ is fast.
- `cuts_per_minute`: 20-40 calm, 40-80 energetic, 80+ montage.
- `brightness` and `colors`: the light mood per shot (dark film or light film, where the accent color lives).
- Two cuts closer than 0.25 s are merged; flashes and glitches can show as very short shots: check them in the strips.
