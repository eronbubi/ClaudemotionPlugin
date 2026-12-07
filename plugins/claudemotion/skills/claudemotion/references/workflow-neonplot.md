# NeonPlot packages as videos

NeonPlot Studio is the user's chart app. Its "Für Claude" button saves `<Title>.neonplot.json` (format `neonplot-claude`). "Als Text kopieren" puts the same JSON on the clipboard, but without the engine. The package holds:

- `summary`: chart type, format (`wide` 16:9 or `tall` 9:16), chart seconds, value range, series with absolute values, and events (`at` in chart seconds, `text`, `fx`).
- `brief`: the user's direction.
  - `goal`: what the video should say.
  - `hook`, `outro`.
  - `script`: the voiceover; a line may start with `[m:ss]`.
  - `voice`: a Qwen speaker, or empty for no voice.
  - `language`, `tone`: the speaking style, passed to Qwen as `instruct`.
  - `music`: epic, hype, cinematic, tech, chill, lofi or none.
  - `look`: motion, neon, glass, clean, retro or news.
  - `fx`: 0-100.
  - `sfx`, `captions`, `counters`.
- `project`: the full NeonPlot document.

**The chart is always pure code.** It is drawn from `summary` by `engine/npchart.js`, which is copied into the project and adapted to each video's concept. NeonPlot's own renderer is never used. Older packages may carry `engine.source`; `load` ignores it.

## Looks (`brief.look`)

Each look restyles the chart itself, not just the overlays: background art, typefaces, strokes, bars, labels, the title treatment, and the tokens for the overlay cards (`ST.ui`).

| Look | Background | Type | Chart |
| --- | --- | --- | --- |
| motion (default; "Normal" in the app) | Claudemotion standard: warm-gray dotted canvas, the chart on a white card with a soft shadow | Geist | the user's colours exactly as chosen, black ink, white card labels with a colour dot, solid rounded bars, no glow or grain |
| neon | black with a colour haze; white if the app chart was white | Geist | glowing gradient strokes, bloom, dark pill labels |
| glass | deep navy with drifting colour orbs and a frosted panel | Geist | soft glow, frosted labels, glossy glass bars and slices, dashed grid |
| clean | editorial paper with a fine rule texture | Instrument Serif headline with a kicker, Geist UI | deepened colours, hairline grid, point markers, plain coloured labels |
| retro | synthwave: sunset gradient, striped sun, moving perspective grid | Orbitron, upper case | chrome bars, neon strokes, gradient title, scanlines |
| news | broadcast navy with diagonal stripes | Oswald, upper case | red title banner, block labels, yellow value tabs, LIVE ticker |

Lines are monotone cubic curves (smooth, never overshooting the data). Every look except motion adds a fine animated film grain. New looks are added in `STYLES` in `npchart.js`, with `ui` tokens for the overlays.

The package already answers most questions, so do not ask them again. **Always ask the video length** (for example 30 s, 45 s, 60 s); the package's chart seconds are not the video length. Then ask only about what is missing or contradictory:

- a script that is far longer than the chart, which then needs a longer chart phase or a shorter text;
- facts the voiceover claims but the data does not show;
- no music mood chosen.

## Steps

1. **Setup**:
   - Run `python <skill>/scripts/check_env.py`.
   - When the brief has a voice, the Qwen3-TTS environment must exist. `neonplot.py voice` says so when it is missing. Ask before `python <skill>/scripts/neonplot.py setup-tts`; it downloads about 3 GB of PyTorch plus a 4 GB model on first use.
2. **Project**:
   - Folder: `motion-video-projects/<slug>/`, set up with `init_project.py . --format long`.
   - Copy `templates/engine/` (with `npchart.js`) next to the page, and `templates/neonplot.html` as `video.html`.
3. **Load**: `python <skill>/scripts/neonplot.py load <package>`, or `-` for pasted text on stdin.
   - It writes `neonplot/data.js`, `neonplot/package.json` and a first `neonplot/voice.json`.
   - Read the printed summary.
4. **Voiceover lines**:
   - Edit `neonplot/voice.json`: one entry per sentence or phrase, `at` in chart seconds for lines tied to a moment (`null` follows on), the speaker in lower case.
   - Speakers: aiden, dylan, eric, ono_anna, ryan, serena, sohee, uncle_fu, vivian.
   - Languages: German, English, French, Spanish, Italian, Portuguese, Russian, Japanese, Korean, Chinese.
   - Keep the user's words. Only split, and fix obvious typos.
   - If the user wrote no script but chose a voice, write a short one from the data and the goal, and show it before speaking it.
5. **Timing**:
   - Run `python <skill>/scripts/neonplot.py voice --start <CFG.intro>`; add `--stretch <CFG.chart / chart seconds>` when you lengthen the chart.
   - It prints where each line lands and when the voice ends.
   - If the voice runs past the chart end plus the hold, raise `CFG.chart` in `video.html` and run `voice` again with the new `--stretch`.
6. **Concept**:
   - Even here, read `structures.md` and `history.py show`.
   - Settle the opener (the hook card is the default), the camera moments (the events), and an ending that differs from the last two videos.
   - Show the plan as a short timeline table: intro, every event with its effect, voice lines, outro. Then build, without waiting, unless something was unclear.
7. **Page**: `video.html` already does the work.
   - The chart is pure code from the data (`npchart.js`), drawn at 2× resolution every frame, in the chosen look.
   - A slow push-in.
   - Event effects: zoom to the action, flash, shake, confetti, glitch, spotlight, slow motion; `auto` picks a mix.
   - Event callouts: on line charts a bubble pinned to the data point with a connector; on other charts a card in the top row (16:9) or under the chart (9:16).
   - Captions with a word highlight, the leader counter, and the hook and outro cards, all styled by the look.
   - `CFG.unit` (e.g. `' CHF'`) adds the unit to labels; `CFG.autoY = { pad: 1.2, min: 500 }` lets the y axis grow with the data on line charts. Use it when early values are tiny against the final range.
   - Moments the package lacks can be read from the data (peaks, crashes, lead changes, overtakes) and set in `SUM.events` at the top of the page, each with `who` (the series the callout points at). Say so in the plan.
   - Voice timing: `neonplot.py voice` places lines on a linear stretch. With slow motion or a long intro, compute the video times yourself and re-place the lines without re-speaking them (`neonplot.build_track`).
   - Tune `CFG`, `TEXT` and `FOCUS`. `FOCUS[i] = [x, y]` moves the zoom target of event i when the automatic target misses.
   - Make every video its own: adapt the chart motion in the project's `npchart.js` to the concept (how lines draw, how bars enter, a reveal per series, a camera path along the data). Keep every value from the package data. Add custom moments the brief's `goal` asks for.
8. **Review**:
   - `render.py --page video.html at <times>`: the intro, every event at its peak (`window.NP_TIMES` lists them), the chart end and the outro.
   - Check that callouts, the counter and captions do not cover the data that matters at that moment.
   - Check that the zoom target is the right spot.
9. **Music**:
   - Map the brief's mood to a royalty-free track, for example from Mixkit; downloading needs the user's OK as always.
   - With `music: none`, skip music.
   - Analyze the track and pick the segment.
10. **Render and sound**:
    - `render.py full --sub 1 --workers 8 --fast` (60 fps; no motion-blur subframes, JPEG frames over a fast CDP capture, x264 veryfast; a 60 s video renders in about 2 minutes. The user finds slow renders unacceptable; more than 8 workers runs the 16 GB machine out of memory). Then `render.py events`.
    - Build the bed: `edit_audio.py --events out/events.json --out out/bed.wav --voice neonplot/voice.wav --music <song> --music-start <s> --music-level 0.18`. Leave out `--voice` without a voice. Music ducks under the voice.
    - Mix: `mix.py --song out/bed.wav --start 0 --events out/events.json --out out/mix.wav --snap none --ui-gain 0.7 --music-gain 1.0`.
    - Mux: `mux.py ... --loudnorm -16`.
11. **Deliver**:
    - Output: `Downloads/<Title>.mp4`.
    - Check it with ffprobe and a few frames.
    - Record it with `history.py add`, then ask the YouTube publish questions.

## Camera

The viewer must always see what happens overall: the whole chart stays in frame. No follow-cam that crops the chart, no strong punch-ins. Event zooms are gentle nudges (5-7 %). The user rejected a version with a follow-cam and 20-50 % zooms as showing too little.

## Gotchas

- `qwen-tts` pulls a CPU-only torch from PyPI on Windows; `setup-tts` reinstalls the CUDA build (torch 2.8.0, cu128). If `voice` is slow or says "Torch not compiled with CUDA enabled", run that reinstall.
- NeonPlot's chart seconds are not video seconds: events are placed with `videoAt()`, which includes the intro and the slow-motion stretch. Never hard-code event times in the page.
- Values come from `summary.series[].points` (`[x 0..1, absolute value]`) and `summary.valueRange`. Never invent points between them beyond the smooth curve.
- Avatars (`project.lines[].avatar`, data URLs) are not drawn by default; if a series has one, add it to the head label or the bar in the project's `npchart.js`.
- Keep per-frame chart drawing cheap: static backgrounds and cards are cached in `npchart.js` (looks with moving backgrounds set `animated: true`); never search arrays per point (a quadratic `indexOf` once made every frame cost 60 ms).
- The extra fonts load from Google Fonts (`NP_CHART.FONT_HREF`), and `window.ready` waits for them; a missing font shows as a fallback in `render.py at` frames.
