# Super Science: simple ideas drawn as complex science

The look of a science explainer on TikTok: pure black, everything glows white, thin and dashed lines, rings for nodes, a pixel font for values, bold white labels with a dark outline ("problem:", "solution:"). Color only carries meaning: yellow and lavender for spin up and down, cyan for +1 and positive weights, red for -1 and negative weights, orange for the one hand-drawn figure. Even a simple idea is shown as a system: a sum floods the screen with ones, a magnet is a lattice of spins, learning is a walk down a loss landscape.

Two modes, one kit (`templates/engine/sciencekit.js`, page `templates/science.html`, planner `scripts/science.py`):

| | Edit style | Serious style |
|---|---|---|
| Input | an Edit Aura package (`*.aura.zip`: song + arrows) | a topic and a script |
| Timing | a cut on every arrow, more cuts on the beat grid, beat kicks | the sentences: every shot lasts as long as its line |
| Format | 9:16 (1080x1920) by default, 16:9, 1:1, 4:5 | 16:9 (1920x1080), long form |
| Transitions | hard zoom punches, zoom-throughs, white flash on the drop, the lens now and then | lens, flash, zoom, cut; calm push-ins |
| Sound | the song from the package, quiet cut sounds | music under the voice (or text only), soft sounds |

## Questions (AskUserQuestion)

- **Edit style**: the topic, if the package notes do not name it; the part of the song (default: the edit range of the package, or about 20 s around the first drop); the format. Arrow descriptions name scenes ("Neuron", "Atom", "Magnet"); empty arrows get the next scene of the topic chain.
- **Serious style**: the topic and length, **voice or text only** (ask every time: Qwen3-TTS voice with subtitles, or subtitles alone), the language, the music (a file on disk or a royalty-free track; downloading needs the user's OK).
- Facts in the script come from the user or from sources you checked; name them in the report.

## Edit style, step by step

1. Project: `init_project.py . --format short`, copy `templates/science.html` as `video.html` (the engine folder holds `sciencekit.js`).
2. `python <skill>/scripts/science.py aura [package] --from <s> --to <s> --topic ai|physics|math --format 9:16`
   - Without a path it takes the newest `*.aura.zip` here, else in Downloads. It unpacks into `science/`, measures the beat grid and writes `science/plan.js`.
   - Every arrow in the range is a cut; long gaps get cuts every 4 beats before the first drop and every 2 after it (`--intro-every`, `--every`).
   - Transitions: drop arrows flash and shake; transition arrows (Edit Aura marks them "zoom") become mostly zoom punches, every fourth a zoom-through, now and then the lens when the gap is long enough; effect arrows flash and invert for a moment; slow-mo arrows run the scene at 0.4x, speed-up arrows at 1.8x. Arrow texts become labels.
3. **Direct the plan** (edit `science/plan.js`): the first shot sets the question (`label: "problem:"`, often the `flood` scene), the drop answers it (`label: "solution:"`, kept for a few shots, then `label: ""`). Order the scenes from simple to complex. Give `neuron` a `caption`. Re-planning from the unpacked folder works: `science.py aura science ...`.
4. Review: `render.py times <seconds> --page video.html --mode short --w 1080 --h 1920` around the drop and a handful of cuts.
5. Render and sound:
   ```
   python render.py events --page video.html --mode short --w 1080 --h 1920 --out out
   python render.py full   --page video.html --mode short --w 1080 --h 1920 --out out --sub 1 --workers 8
   python mix.py --song science/<song> --start <songStart> --events out/events.json --out out/mix.wav --snap none --fade-out 0.6 --ui-gain 0.7
   python mux.py --video out/video.mp4 --audio out/mix.wav --timing out/timing.json --dest <Downloads>/<name>.mp4 --loudnorm -14
   ```
   `--sub 1`: the page blurs motion itself (more samples only on transitions and drops), which is several times faster than render subframes.

## Serious style, step by step

1. Project: `init_project.py . --format long`, copy `templates/science.html` as `video.html`.
2. Write `science/script.json`: one entry per sentence, `{"id", "text", "scene", "args", "label", "caption", "trans", "hold"}`. One idea per line, one scene per idea, simple to complex. Show it to the user before speaking it.
3. With voice: write `science/voice.json` (`[{"id", "text", "speaker", "language", "at": null}]`, speakers as in `neonplot.py`) and run `python <skill>/scripts/science.py voice`. It speaks every line (Qwen3-TTS, the same setup as NeonPlot; ask before `neonplot.py setup-tts` if it is missing) and writes `science/voice.js` and `science/voice.wav`.
4. `python <skill>/scripts/science.py serious --script science/script.json [--voice]` writes `science/plan.js`: with voice every shot starts a quarter second before its line; without voice every line gets reading time and becomes a subtitle.
5. Review with `render.py times` (one frame per shot), then:
   ```
   python render.py events --page video.html --mode long --out out
   python render.py full   --page video.html --mode long --out out --sub 1 --workers 8
   python edit_audio.py --events out/events.json --out out/bed.wav --voice science/voice.wav --music <song> --music-level 0.16 --fade-out 2.5
   python mix.py --song out/bed.wav --start 0 --events out/events.json --out out/mix.wav --snap none --normalize 0 --music-gain 1 --fade-out 0 --ui-gain 0.6
   python mux.py --video out/video.mp4 --audio out/mix.wav --timing out/timing.json --dest <Downloads>/<name>.mp4 --loudnorm -16
   ```
   Without voice leave out `--voice` and raise `--music-level` to about 0.5.

## Scenes (`CM.science.scenes`, `science.py scenes`)

| scene | shows | args |
|---|---|---|
| `lattice` | a crystal of atoms, dotted electron shells | `focus` (bright center atom), `spins`, `spacing` |
| `orbit` | one atom close up, electrons on three orbits | `nucleons`, `electrons` |
| `spin` | a spin arrow with its dipole field | `pair` (opposite spin next to it, stacked in tall frames), `flip` (flips every 2 beats) |
| `ising` | spins as yellow and lavender cells; domains grow during the shot | `cell`, `from`, `to` (pattern scale), `bias`, `box` (a framed square) |
| `magnet` | a block magnetizing, dashed field lines, big arrow | `fill: 'ising'`, `poles` (a magnet slides in), `size` |
| `neuron` | a fully connected ring of neurons, weights in cyan and red | `n`, `r`, `caption` |
| `weight` | one connection close up, its weight +1, 0, -1 | `values` |
| `network` | layers, weights, signals running through | `layers`, `inputs`, `outputs`, `weights`, `letters` (upright in tall frames) |
| `loss` | contour lines and gradient descent | `name` |
| `matrix` | matrix times matrix, one cell at a time | `n` (stacked in tall frames) |
| `particles` | gas in a box, one particle's random walk | `n`, `box` |
| `wave` | interference of two sources on a field of dots | `sources`, `spacing` |
| `flood` | a sum written out until ones flood the screen, a stick figure writing | `eq: [base, exponent]`, `figure`, `max`, `eqY`, `fill` (seconds until full, default 2.6) |
| `formula` | an equation whose symbols light up one by one | `tex` (lines), `size` |
| `letters` | letters orbit and lock into a word | `word`, `under` (a scene behind them) |

Shot fields: `t`, `scene`, `args`, `trans` (`cut`, `punch`, `flash`, `zoom`, `lens`), `fx` (`shake`, `invert`), `drop`, `label` (left out: keeps the previous label; `""`: none), `caption`, `push`, `pull`, `zoom`, `tilt`, `focus`, `speed`. Framed scenes are zoomed to fill the frame (`CM.science.boxes`); full-frame scenes (lattice, ising, wave, flood) fill any format. New scenes: add a function to `CM.science.scenes` (units: 1000 are the shorter side, (0, 0) is the center) and, if it is framed, its size to `CM.science.boxes`.

## Rules

- Black stays black: no gradients behind scenes, no colored backgrounds, color only where it means something.
- One idea per shot; in edit style a shot is often under half a second, so the scene must read at a glance.
- Labels are short (one or two words with a colon). Small values are in the pixel font.
- Do not copy the reference video's sequence or captions; use its vocabulary (spins, fields, networks, floods, the lens) for the user's topic.
