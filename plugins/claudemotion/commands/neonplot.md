---
description: Turn a NeonPlot Studio package (.neonplot.json from the "Für Claude" button) into a finished video - the chart built in pure code in one of six looks (motion, neon, glass, editorial, synthwave, news), with camera moves, effects, texts, Qwen TTS voiceover, music and sounds
argument-hint: [path to a .neonplot.json file, or the pasted package text]
---

Make a Claudemotion video from a NeonPlot package with the `claudemotion` skill. The package: $ARGUMENTS

Follow `references/workflow-neonplot.md`.

1. Run the setup check. If the text above is the pasted package rather than a path, save it as `neonplot/package-input.json` in the new project folder first.
2. Set up the project with `init_project.py . --format long`, copy `templates/engine/` (with `npchart.js`) and `templates/neonplot.html` (as `video.html`), and load the package with `scripts/neonplot.py load`. The chart is always pure code from the data in the brief's look; adapt `npchart.js` to the video, never use NeonPlot's renderer.
3. Always ask the video length (for example 30 s, 45 s, 60 s). Otherwise ask only about what the package leaves open or gets wrong.
4. Split the voiceover into `neonplot/voice.json` and speak it with `scripts/neonplot.py voice` (Qwen3-TTS; ask before setting it up if it is missing).
5. Fit the chart phase to the voice. Pick a concept that repeats nothing from the last two videos, show the short timeline plan, and tune `CFG`, `TEXT` and `FOCUS` in `video.html`.
6. Review frames at the intro, every event, the chart end and the outro.
7. Find music for the brief's mood (download only with the user's OK). Render, build the bed with `edit_audio.py --voice`, mix, and mux with `--loudnorm -16`.
8. Deliver to Downloads, record the video with `history.py add`, and ask the YouTube publish questions.

Ask in two to three rounds as `references/questions.md` describes, skipping what is already known. "ultra-max" in the request adds `references/ultra-max.md`, "auto-style" adds `references/auto-style.md`. The bar in `references/quality.md` always applies; `scripts/critique.py` runs before the full render.
