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
- `templates/engine/animekit.js`, `animeworld.js`, `animestage.js` + `templates/anime.html` + `scripts/anime.py` - anime: figures drawn as code (hair, eyes, outfits, 15 expressions, 21 poses), ten painted places at six times of day, effects, impact frames, subtitles, lip sync from Qwen3-TTS voices, the user's drawings as puppets; example film in `templates/anime-examples/first-light`
- `templates/engine/glasskit.js` - real glass in WebGL2 for the liquidglass style and for any page: refraction with a soft spectrum, pieces that melt together, frosting, light edges, a moving silk backdrop in three palettes (clear, dark, light)
- `templates/engine/filmkit.js` - motion and type with weight: springs by response and bounce, camera rigs from keyframes, big type that rises out of its line, light that travels across letters
- `templates/director.html` + `templates/engine/director.js` + `scripts/autostyle.py` - several pages in several styles as one video, with twelve transitions; moments for style changes from the song, a check and a report
- `scripts/critique.py` - the art director: finds text that is too small, cut off or covered, empty frames, dead time, flashes, color noise and glow, with times and marked pictures
- `scripts/finish.py` - everything after the page in one command: render, sounds, mix, mux, small copy, check; `--ultra` for film blur, high bitrate and the full sound treatment
- `templates/engine/edit.js` - edit mode: edit decision list, footage player with transitions, punch-ins, speed ramps, word-by-word captions
- `templates/engine/chess.js` + `templates/chess.html` - chess games: animated board, move trails and quality badges, win chances, commentary feed; data from `scripts/chess_game.py`
- `templates/neonplot.html` + `templates/engine/npchart.js` + `scripts/neonplot.py` - NeonPlot Studio packages (.neonplot.json): charts as pure code from the data in six looks (motion, neon, glass, clean, retro, news), camera moves, event effects, pinned callouts, captions, counters, Qwen3-TTS voiceover
- 3D: `scripts/blender3d.py` + `scripts/blender/cmb.py` (photoreal shots in Blender: studio, materials, phone, chip, tiles, glass shapes, logos, 3D text, the user's models, camera moves; renders become footage) and `templates/3d-film.html` (cuts the shots, titles on top); `templates/3d.html` + `templates/engine/3d/` (three.js bundle and `cm3d.js`: real-time 3D in the page) with `scripts/pack3d.py` (models, fonts, logos, images for the page)
- Remake: `scripts/remake.py` (cuts, keyframes, strips, colors and camera motion of a reference video; side-by-side comparison)
- `templates/demo.html` - a working page that shows the engine API (read it for the technique, never copy its story: button click, toggle, chart, toast is just a test sequence); `templates/edit.html` does the same for edit mode
- `scripts/check_env.py`, `analyze.py`, `render.py`, `sounds.py`, `mix.py`, `mux.py`, `history.py`; edit mode adds `footage.py` (clips to frames + sound), `transcribe.py` (word times, optional) and `edit_audio.py` (sound that follows the cut, voice-over, ducked music)
- Clips: `scripts/clips.py` (researches free footage on Wikimedia Commons, NASA, Pexels and Pixabay, previews it, fetches the chosen part, records license and credit) and `templates/clips.html` (footage inside motion graphics, in the look of the style or in original colors)
- `references/` - read the ones the job needs:
  - `quality.md` - **read for every video**: the bar; what makes a video look generated and what to do instead
  - `questions.md` - **read for every video**: the two to three rounds of questions before it
  - `ultra-max.md` - the Ultra-Max level: direction, style frames, critique rounds, finish
  - `auto-style.md` - Claude decides the looks and the moments they change
  - `structures.md` - **read for every video**: archetypes, openers, camera languages, transitions, endings, pacing, the variety checklist
  - `workflow-short.md` - beat-synced square loop (the classic)
  - `workflow-long.md` - long format 16:9, scenes in seconds, beat sync optional
  - `workflow-edit.md` - edit mode: the user's footage, cut and finished as code
  - `workflow-chess.md` - a chess game (PGN) as a video: Stockfish check, the questions to ask, analysis, commentary
  - `workflow-3d.md` - 3D: Blender product films and three.js motion, the shot grammar of product films, render time
  - `workflow-remake.md` - a reference video remade shot by shot: what is copied and what never is, analysis, shot list, comparison
  - `workflow-science.md` - Super Science: edit style from an Edit Aura package, serious long form with voice or text, the scene catalog
  - `workflow-anime.md` - anime: questions, cast, voice and lip sync, own drawings, direction, sound
  - `workflow-neonplot.md` - a NeonPlot package (.neonplot.json) as a video: load, Qwen TTS voiceover, effects per event, music, mix
  - `clips.md` - researched footage: the questions, searching, licenses, the user's OK, building clips in, credits
  - `publish-youtube.md` - publishing the finished video on YouTube through the built-in browser
  - `styles.md` - what each style looks and moves like, its rules and its bans
  - `audio.md` - beat grid, sound placement, mixing, the known traps
  - `gotchas.md` - mistakes already made once; check before every review
  - `example-prompt.md` - the reference brief this pipeline was built from

## The workflow (follow it every time)

1. **Setup check.** Run `python <skill>/scripts/check_env.py`. If something is missing, show the user the exact fix commands and ask before installing anything.
2. **Ask first, build later.** Never write code before the user has answered. The user wants to be asked more: two to three rounds with AskUserQuestion, 8 to 12 questions, as `references/questions.md` describes (skip what is already known). Always settle:
   - format: short loop (1440x1440, beat-synced), long format (1920x1080 16:9, 60 fps), 3D (product film or 3D motion; follow `workflow-3d.md`), a remake of a reference video (follow `workflow-remake.md`), edit mode (the user's clips; follow `workflow-edit.md`) a chess game (a PGN; follow `workflow-chess.md`, which has its own questions) a NeonPlot package (.neonplot.json; follow `workflow-neonplot.md`, whose brief already answers most questions) Super Science (follow `workflow-science.md`) or anime (follow `workflow-anime.md`)
   - style: standard / drawn / glass / funny / pixel / paper / terminal / neon / blueprint / ascii / science / liquidglass / anime, or auto-style (Claude decides and may change the look inside the video; `auto-style.md`) (plus a palette where the style has them). A question holds four options: offer the three or four that fit the content, your recommendation first, and name the others in the question text
   - clips: no footage / Claude researches free clips / the user's own clips / both, and if there are clips, their look: in the style or original colors (follow `clips.md`; never add footage without this answer)
   - content: the UI states or scenes, product name, the facts to show, the end text or CTA
   - colors (per style defaults otherwise), the song (the user's file, or a royalty-free track; downloading needs the user's OK), length
   - Anything you would otherwise invent (names, numbers, logos, URLs, dates) - ask or mark it as a placeholder.
3. **Pick a concept that is new.** Read `references/structures.md` and run `python <skill>/scripts/history.py show`. Build 2-3 contrasting concepts (archetype + opener + camera language + ending) that repeat nothing from the last two videos, fitted to the content, and let the user choose with AskUserQuestion (your recommendation first). The cursor-clicks-a-button opener and the cards-in-a-row walkthrough are only one option among many.
4. **Analyze the music** (`analyze.py`), find intro, drop, breaks and the end of the music, and pick the segment. Let the music shape the pacing curve (build, drop-centered, wave ...).
   If the user chose researched clips, search and preview them now (`clips.md`), so the plan names real clips.
5. **Show the plan before code**: a table of states/scenes on the beat grid (short) or on the timeline in seconds with the musical anchors (long), with the chosen archetype, opener, camera, transitions and ending named. With clips, add which part of which clip plays where, its license, and the download size; their yes to the plan is the OK to download. Run the variety checklist from `structures.md` on it. Wait for OK or changes.
6. **Build the page** in the project folder, to the bar of `references/quality.md` (big subject, real light and material, motion with weight, at least three things alive at once that react to each other, nothing that could be a template): copy `templates/engine/` next to the page and write the page for the chosen concept, using the engine API as shown in `templates/demo.html` (camera pans: `CM.panAt`, tilts: `CM.tiltAt`, kicks: `CM.kickAt`; full-frame states: a DEF entry as large as the frame with `zoom: 1`). Every style is computed inside `seek(t)`.
7. **Review frames before the full render**: `render.py sheet` (one frame per beat or per second) and look at every contact sheet. Fix anything off the grid, cramped, clipped, overlapping or hard to read. Check `gotchas.md`. Run `critique.py` on the page and fix every "must" (too small, cut off, covered, empty, dead). For loops run `render.py loopcheck` (max diff must be 0).
8. **Finish** with `finish.py` in the background (render, events, mix, mux, small copy, check in one command; `--ultra` for Ultra-Max). The time left is in `out/progress.txt`. The single scripts stay available for special cases (voice, edit mode).
9. **Deliver** to the user's output folder (default: the Downloads folder) and verify the file with ffprobe and two or three extracted frames. Record the concept with `history.py add` (title, archetype, opener, camera, ending, style, format). Report path, resolution, fps, length, size, what was checked, and every placeholder you invented. With researched clips also their sources and the credit lines (`clips.py credits`).
10. **Publish** (the user's standing wish: every finished video goes on YouTube unless they say no): right after delivery, follow `references/publish-youtube.md`. Ask the publish questions (visibility with "No" as an option, title, description); on any answer other than "No", open YouTube Studio in the built-in browser, let the user sign in and drag the file in, fill in the details and publish with the approved visibility. `/claudemotion:publish` runs this step on its own.

## Modifiers

- **ultra-max** anywhere in a request, or `/claudemotion:ultra-max`: follow `references/ultra-max.md` on top of the workflow of the format.
- **auto-style** anywhere in a request, or `/claudemotion:auto-style`: no style question and no style plan, follow `references/auto-style.md`.
- Both can be combined with every command and with each other.

## Rules that hold in every style

- Pure `seek(t)`: no CSS transitions, animations, timers or state between frames.
- Springs are closed-form step responses; a value that changes target many times is a `CM.Track` (sum of springs). Loops wrap the previous loop's tail so frame T equals frame 0.
- One shape, never cut (long format may cut between chapters with a deliberate transition, see `workflow-long.md`).
- No two videos in a row open the same way or follow the same story shape (`history.py show`). The cursor appears only when the story needs it.
- Text that swaps inside the morphing shape has its own enter and exit timing (`CM.states` + presence does this; per-word reveals use `CM.reveal`).
- Never `will-change` on anything the camera scales.
- No dead time: something moves on every beat (short) or every 1-2 s (long), but leave reading time for text.
- Facts only from the user. Placeholders are named as placeholders in the final report.
- Music the user supplies from a commercial track: mention once that platforms may claim or mute it when posted.
