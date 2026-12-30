---
name: claudemotion
description: Make motion-graphics videos as code - Dribbble-level UI motion, product launches, promos, explainers - rendered to MP4 with music and synced UI sounds. One morphing shape, closed-form springs, a pure seek(t) page rendered by Playwright with motion blur. Short beat-synced loops (1440x1440), long-format 16:9 videos (1920x1080, 60 fps) that do not have to follow the beat, edit mode - the user's own footage cut and finished with titles, lower thirds, captions and transitions - 3D mode - photoreal product films rendered with Blender Cycles (Apple-style hero shots, macro details, chips, devices) and fast 3D motion with three.js - and remake mode - a reference video rebuilt shot by shot with the user's product. On request it researches free stock clips (with licenses and credits) and builds them in. Anime mode draws original 2D anime (characters with expressions and lip sync, painted backgrounds, fights, dialogue, mood pieces, the user's own drawings as moving layers). Thirteen looks - liquidglass (Liquid Glass: real refracting glass like Apple's), standard, drawn (colored pencil), glass, funny, pixel (8-bit pixel art), paper (editorial cut paper), terminal (CRT), neon, blueprint, ascii (two-color ASCII art from a fixed set of characters), science (Super Science: glowing science diagrams on black, as a beat edit from an Edit Aura package or a long explainer), anime (cel shading). Auto-style lets Claude choose the looks and change them inside one video; Ultra-Max lifts any video: own creative direction, hand-built shots, film sound, critique rounds, film blur. Use whenever the user asks for a motion video, UI animation, launch or promo video, "mach ein Video", "Claudemotion", wants a video in one of these styles, or wants their clips cut and edited with motion graphics ("schneide mein Video", "edit this footage"), wants a 3D video or a product film like Apple's ("3D", "Produktvideo", "wie Apple"), wants a reference video remade with their product ("mach das nach", "remake"), or sends a chess game (PGN), a NeonPlot package (.neonplot.json, "neonplot-claude") or an Edit Aura package for the Super Science style ("Super Science", "wissenschaftlich") to turn into a video, or wants an anime ("Anime", "Manga-Szene", "animier meine Zeichnung"), or says "ultra-max", "auto-style" or "Liquid Glass".
---

# Claudemotion

Videos are web pages whose every pixel is a pure function of time, rendered frame by frame. This skill holds the whole pipeline: engine, thirteen styles, beat analysis, renderer, sound bank, mixer and muxer. Everything lives next to this file:

- `templates/engine/engine.js` - springs, tracks, the morphing shape, camera, presence, cursor
- `templates/engine/styles/{standard,drawn,glass,funny,pixel,paper,terminal,neon,blueprint,ascii,science,liquidglass,anime}.js` - the thirteen looks, several with named palettes
- `templates/engine/pixelkit.js` + `templates/pixel.html` - pixel art: 5x7 font, sprites, dithered wipes, a swarm of pixels that re-forms into pictures, words and charts (needed by the pixel style, usable on a canvas in every style)
- `templates/engine/asciikit.js` + `templates/ascii.html` - ASCII art: prints drawings, words, fields, lit 3D solids and landscapes with 70 characters in two colors; holds the Convergent logo as drawing and solid (needed by the ascii style, usable on a canvas in every style)
- `templates/engine/sciencekit.js` + `templates/science.html` + `scripts/science.py` - Super Science: a library of glowing science scenes (lattice, spins, Ising domains, magnets, neurons, networks, loss landscapes, matrices, floods of numbers ...) with smooth changes (camera glides, dips to white, a magnifying lens, pull-backs); every video gets its own scenes written for its topic (`science/scenes.js`, building blocks in the kit, an example in `templates/science-examples/`); edit style changes on the arrows of an Edit Aura package, serious style follows a script with a Qwen3-TTS voice or subtitles
- `templates/engine/animekit.js`, `animeworld.js`, `animestage.js` + `templates/anime.html` + `scripts/anime.py` - anime: figures drawn as code (hair, eyes, outfits, 15 expressions, 45 poses and a movement system for fights), ten painted places at six times of day, effects, impact frames, subtitles, lip sync from Qwen3-TTS voices, the user's drawings as puppets; example film in `templates/anime-examples/first-light`
- `templates/engine/glasskit.js` - real glass in WebGL2 for the liquidglass style and for any page: refraction with a soft spectrum, pieces that melt together, frosting, light edges, a moving silk backdrop in three palettes (clear, dark, light)
- `templates/engine/filmkit.js` - motion and type with weight: springs by response and bounce, camera rigs from keyframes, big type that rises out of its line, light that travels across letters
- `templates/director.html` + `templates/engine/director.js` + `scripts/autostyle.py` - several pages in several styles as one video, with twelve transitions; moments for style changes from the song, a check and a report
- `scripts/critique.py` - the art director: finds text that is too small, cut off or covered, empty frames, dead time, flashes, color noise and glow, with times and marked pictures
- `scripts/finish.py` - everything after the page in one command: render, sounds, mix, mux, small copy, check; `--ultra` for film blur, high bitrate and the full sound treatment
- `templates/engine/gpufilm.js` - WebGL stage for 2D films with film blur on the graphics card (one screenshot per frame instead of up to twelve)
- `templates/engine/swarmkit.js` + `templates/swarm.html` - up to a million dots, one population that forms every picture of a film; all motion on the GPU
- `scripts/liquid.py` + `templates/engine/liquidkit.js` + `templates/liquid.html` - a real 2D fluid simulation (drops, jets, obstacles, words) drawn as one glossy liquid, with water sounds (`splash`, `pour`, `drip`)
- `scripts/kaggle_blender.py` - long Blender films on Kaggle's GPUs: pack, push, fetch, count frames
- `scripts/brief.py` - the contract of the film: open questions, direction, plan, style frames, critique rounds. A hook holds back page code and `finish.py` holds back the render while it is not satisfied
- `templates/engine/edit.js` - edit mode: edit decision list, footage player with transitions, punch-ins, speed ramps, word-by-word captions
- `templates/engine/chess.js` + `templates/chess.html` - chess games: animated board, move trails and quality badges, win chances, commentary feed; data from `scripts/chess_game.py`
- `templates/engine/chessedit.js` + `templates/chess-edit.html` + `scripts/chess_edit.py` - chess edits: a whole game as a 9:16 music edit in real 3D from above, a status on every move, slow flights that land on the drop, a different picture for every drop; Claude rates the moves, no Stockfish
- `templates/neonplot.html` + `templates/engine/npchart.js` + `scripts/neonplot.py` - NeonPlot Studio packages (.neonplot.json): charts as pure code from the data in six looks (motion, neon, glass, clean, retro, news), camera moves, event effects, pinned callouts, captions, counters, Qwen3-TTS voiceover
- 3D: `scripts/blender3d.py` + `scripts/blender/cmb.py` (photoreal shots in Blender: studio, materials, phone, chip, tiles, glass shapes, logos, 3D text, the user's models, camera moves; renders become footage) and `templates/3d-film.html` (cuts the shots, titles on top); `templates/3d.html` + `templates/engine/3d/` (three.js bundle and `cm3d.js`: real-time 3D in the page) with `scripts/pack3d.py` (models, fonts, logos, images for the page)
- Remake: `scripts/remake.py` (cuts, keyframes, strips, colors and camera motion of a reference video; side-by-side comparison)
- `templates/demo.html` - a working page that shows the engine API (read it for the technique, never copy its story: button click, toggle, chart, toast is just a test sequence); `templates/edit.html` does the same for edit mode
- `scripts/check_env.py`, `analyze.py`, `render.py`, `sounds.py`, `mix.py`, `mux.py`, `history.py`; edit mode adds `footage.py` (clips to frames + sound), `transcribe.py` (word times, optional) and `edit_audio.py` (sound that follows the cut, voice-over, ducked music)
- Clips: `scripts/clips.py` (researches free footage on Wikimedia Commons, NASA, Pexels and Pixabay, previews it, fetches the chosen part, records license and credit) and `templates/clips.html` (footage inside motion graphics, in the look of the style or in original colors)
- `references/` - read the ones the job needs:
  - `quality.md` - **read for every video**: the bar; what makes a video look generated and what to do instead
  - `ambition.md` - **read for every video, before the concept**: how far a film goes, the signature shot, the techniques available
  - `questions.md` - **read for every video**: the two to three rounds of questions before it
  - `ultra-max.md` - the level above the normal one: bar 9, more rounds, a second reviewer, film sound
  - `auto-style.md` - Claude decides the looks and the moments they change
  - `structures.md` - **read for every video**: archetypes, openers, camera languages, transitions, endings, pacing, the variety checklist
  - `workflow-short.md` - beat-synced square loop (the classic)
  - `workflow-long.md` - long format 16:9, scenes in seconds, beat sync optional
  - `workflow-edit.md` - edit mode: the user's footage, cut and finished as code
  - `workflow-chess.md` - a chess game (PGN) as a video: Stockfish check, the questions to ask, analysis, commentary
  - `workflow-chess-edit.md` - a chess game as a hard music edit: labels, drops on special moves, the pictures before and on them
  - `workflow-3d.md` - 3D: Blender product films and three.js motion, the shot grammar of product films, render time
  - `workflow-remake.md` - a reference video remade shot by shot: what is copied and what never is, analysis, shot list, comparison
  - `workflow-science.md` - Super Science: edit style from an Edit Aura package, serious long form with voice or text, the scene catalog
  - `workflow-anime.md` - anime: questions, cast, voice and lip sync, own drawings, direction, sound
  - `anime-fights-stories.md` - anime fights and full stories with original figures: dossier, clash, endings, beats, scenes that change something; researched "who would win" answers (`scripts/storyroom.py`)
  - `workflow-neonplot.md` - a NeonPlot package (.neonplot.json) as a video: load, Qwen TTS voiceover, effects per event, music, mix
  - `clips.md` - researched footage: the questions, searching, licenses, the user's OK, building clips in, credits
  - `publish-youtube.md` - publishing the finished video on YouTube through the built-in browser
  - `styles.md` - what each style looks and moves like, its rules and its bans
  - `audio.md` - beat grid, sound placement, mixing, the known traps
  - `gotchas.md` - mistakes already made once; check before every review
  - `example-prompt.md` - the reference brief this pipeline was built from

## The standard

Make the film you would show to prove what is possible, not the one that is easy to finish. The user has said plainly that the videos stayed far below what you can do. The tools are not the limit: you write simulations, shaders and drawings from nothing. `references/ambition.md` says what that means in practice. When a choice is between the safe version and the one that might be great, try the great one first.

## The workflow (follow it every time)

`brief.py` tracks steps 2 to 5 and 7. It does not replace judgment, it stops the film from being skipped through. Never fill it with things that did not happen: `--from user` means the user decided it, a round means frames were looked at and shots were rebuilt.

1. **Setup check.** `python <skill>/scripts/check_env.py`; if something is missing, show the exact fix commands and ask before installing. Then `init_project.py . --format <format>` in the project folder, which also opens `brief.json` (a new film in an old folder: `brief.py start --again`).
2. **Ask.** Two to three rounds with AskUserQuestion, 8 to 12 questions, as `references/questions.md` describes; record every answer with `brief.py set`. The style is always a question of its own: standard / drawn / glass / funny / pixel / paper / terminal / neon / blueprint / ascii / science / liquidglass / anime, a look made only for this film, or auto-style. Always settle format, length, footage (`clips.md`), content, exact words, music, voice and ending. The formats have their own workflow and extra questions: `workflow-3d.md`, `workflow-edit.md`, `workflow-remake.md`, `workflow-chess.md`, `workflow-neonplot.md`, `workflow-science.md`, `workflow-anime.md`. Anything you would otherwise invent (names, numbers, logos, URLs, dates) is asked, or marked as a placeholder. If the user said that you decide, decide boldly and record it as `delegated`.
3. **Find a concept worth making.** Read `ambition.md` and `structures.md`, run `history.py show`. Write at least eight ideas for yourself, cross out the obvious ones, and offer two or three contrasting concepts, each with signature shot, opener, camera and ending, that repeat nothing from the last two videos. Then set the direction: `brief.py direct`.
4. **Music.** `analyze.py`: intro, drop, breaks, the end; pick the segment and let it shape the tension. If researched clips were chosen, search and preview them now, so the plan names real clips.
5. **Plan, then the yes.** A table of shots on the beat grid or in seconds: what is seen, camera, transition, words, sound, technique; the signature shot marked, the expected render time. With clips: which part plays where, license, download size (their yes is the OK to download). Then `brief.py plan`.
6. **Build**, in this order:
   a. three style frames of the peak, in three directions that differ in idea and material; look at them at full size, choose, `brief.py frames`;
   b. the signature shot, rough but running;
   c. every other shot by hand, to the bar of `references/quality.md`;
   d. sound for the picture.
   Copy `templates/engine/` next to the page. `video.html` starts as an empty sheet on purpose: `demo.html`, `swarm.html`, `liquid.html` show techniques, their stories are never reused. Everything is computed inside `seek(t)`.
7. **Critique rounds, at least two.** `render.py sheet` for the overview, then full-size frames of every shot. `gotchas.md`, `critique.py` (every "must" fixed), `render.py loopcheck` for loops (max diff 0). Score, name the three weakest shots, rebuild them, `brief.py round`. Every line of the table in `quality.md` reaches 8.
8. **Finish** with `finish.py` in the background (render, events, mix, mux, small copy, check in one command; `--ultra` for Ultra-Max). It refuses while the brief is not satisfied; `--draft` always works. `--no-gate "<reason>"` is for rendering a finished film again or when the user asks for it, never for saving time, and it is named in the report. The time left is in `out/progress.txt`.
9. **Deliver** to the user's output folder (default: Downloads); verify with ffprobe and a few extracted frames. `history.py add` (title, archetype, opener, camera, ending, signature, technique, style, format). Report path, resolution, fps, length, size, what was checked, the last scores with what stayed low, and every placeholder you invented. With clips also their credit lines (`clips.py credits`).
10. **Publish** only after asking: right after delivery ask the publish questions of `references/publish-youtube.md` (visibility with "No" as an option, title, description). On any answer other than "No", open YouTube Studio in the built-in browser, let the user sign in and drag the file in, fill in the details and publish with the approved visibility. `/claudemotion:publish` runs this step on its own.

## Modifiers

- **ultra-max** anywhere in a request, or `/claudemotion:ultra-max`: follow `references/ultra-max.md` on top of the workflow of the format (`brief.py start --ultra`).
- **auto-style** anywhere in a request, or `/claudemotion:auto-style`: no style question and no style plan, follow `references/auto-style.md` (`brief.py start --auto-style`).
- **quick**, only when the user asks for a fast draft or a simple version: `brief.py start --quick` (one round, no style frames). Never your own choice.
- They can be combined with every command and with each other.

## Rules that hold in every style

- Pure `seek(t)`: no CSS transitions, animations, timers or state between frames.
- Springs are closed-form step responses; a value that changes target many times is a `CM.Track` (sum of springs). Loops wrap the previous loop's tail so frame T equals frame 0.
- One thing carries the film from start to end (the object of the direction). The morphing rounded shape of `engine.js` is one way to do that, for films about interfaces; it is not the default.
- No two videos in a row open the same way or follow the same story shape (`history.py show`). The cursor appears only when the story needs it.
- Text that swaps inside the morphing shape has its own enter and exit timing (`CM.states` + presence does this; per-word reveals use `CM.reveal`).
- Never `will-change` on anything the camera scales.
- No dead time: something moves on every beat (short) or every 1-2 s (long), but leave reading time for text.
- Facts only from the user. Placeholders are named as placeholders in the final report.
- Music the user supplies from a commercial track: mention once that platforms may claim or mute it when posted.
