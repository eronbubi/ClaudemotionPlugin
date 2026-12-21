# Gotchas (each one happened once)

- **Fonts never load in hidden elements.** Content in `display:none` states does not trigger a font load, so the first render falls back. `CM.ready()` loads every weight explicitly; the renderer refuses to start if it fails.
- **Font loading races the stylesheet.** Before the font CSS is parsed, `document.fonts.load()` finds no faces and resolves at once. `CM.ready()` waits for the style's stylesheet first. Extra families used on the page (for example style tiles in another look) go in as `CM.ready(['700 Gaegu', '800 Baloo 2'])`.
- **Font names with digits or spaces must be quoted** in CSS (`"Baloo 2"`); unquoted, the whole `font-family` is invalid and the page falls back to a serif font. The engine quotes `--font`.
- **Stroke draw-ons break the loop.** A path with `stroke-dasharray: 1 1` and offset 0 is not pixel-identical to a path without dashes. When the draw-on is finished, set `strokeDasharray = 'none'`.
- **Mid-gray flashes** during dark to light morphs: the color spring was too slow. Color tracks use w 34, z 1.
- **Hover highlights one beat late:** hover reacts when the cursor arrives, not on the next beat. Start hover tracks as the cursor reaches the target.
- **Text swaps overlap** when old and new text share a place (move tickers, counters): the old one must be gone before the new one lands (exit about 0.1 s before, enter on the beat).
- **Text near the card edge gets clipped.** Keep 40-48 px padding inside cards; compute left edges from half the card width.
- **Loop check:** frame 0 and frame T must have max diff 0, and the cursor must have the same position and speed at both ends (`render.py loopcheck`). Background motion (glass light) must complete whole cycles per loop.
- **Non-loop pages** start at unit 0 with their first state in `SEQ`; otherwise the shape starts with no content.
- **Windows multiprocessing:** render workers are fresh interpreters; the renderer passes its arguments explicitly.
- **A state of size 0 left a ghost box**: the size spring overshoots below 0, the browser ignores a negative CSS size and keeps the old box. The engine clamps the morph size at 0 (fixed in 1.4.0); older project copies of `engine.js` still have the bug.
- **Heavy blur filters make renders crawl**: a `filter: blur()` on a large layer (glow on a 2400 px board) cost about 4 s per frame. Fake glows with wide, translucent strokes instead. With 16 GB RAM keep `--workers` at 5 or fewer for 1080p; 8 workers ran out of memory in the encoder.
- **Never name page globals `T`, `B` or `LOOP`.** A top-level `const B = ...` in the page script shadows `window.B`, and the renderer reads the wrong value (it crashed with "float / str"). Use other names for clip ids and helpers.
- **Edit mode: no `<video>` elements.** They cannot be seeked frame-accurately while rendering; unpack clips with `footage.py` and use `CM.Cutter`. Load `footage/footage.js` before `engine/edit.js`.
- **Edit mode: wrong in/out points** are the most common mistake. Check one frame at the start and end of every segment (`render.py times`) against what the user asked for.
- **Captions over bright footage** need a text shadow or a backing plate; check them on the brightest shot.
- **Long sound files and voice-over (TTS)**: generate line by line, trim silence, check every line's length against its text (runaway generations are 3-5x too long) and transcribe the result once to catch wrong words.
- **4 subframes** show faint ghost copies on very fast motion; 8 subframes halve them at double render time. Mention it when relevant.
- **Spinner/blur on `#cam`**: never put `filter`, `opacity` or `will-change` on `#cam` in glass (isolates the backdrop) or in any style (blurry text when scaled). The drawn style's pencil filter on `#cam` is the one deliberate exception.

## Pixel, paper and other looks
- **Real pixels or none.** Pixel art with two pixel sizes, smooth edges or half-pixel positions looks fake. In the pixel style everything passes one mosaic filter; keep lines at `var(--lw)` or thicker, use `CM.sprite` for icons and whole-number scales.
- **All pixel motion from `CM.time(t)`.** `render.py` captures each 1/30 s step once; a value taken from the raw time would jump or stay behind.
- **Live SVG noise (`feTurbulence`) over the full frame** costs about half a second per frame. Bake grain into a bitmap once, as `paper.js` does, and render grainy pages with `--fast` (noisy PNGs are slow to encode).
- **Full-frame SVG filters** are painted on the CPU unless the page gets the GPU: `--gl gpu`, automatic for the pixel style.
- **A page helper named `T`, `B` or `LOOP`** used to shadow the timeline values and broke the render; `render.py` now reads them from `window`, but pick other names anyway.

- **Canvas state leaks between frames.** `globalAlpha`, line width or a blend mode left over from another scene made a word almost invisible, but only in some render chunks. Reset the whole context at the start of every frame (`S.clear()` in the ASCII kit does it).
- **ASCII in many shades is not ASCII.** The first version tinted the characters from dark green to white with a glow; the user asked for terminal colors only. Two colors, density does the rest.

## Claudemotion 2.0
- **"Looks like vibecode slop."** The user's verdict on the older videos. `critique.py` measured the Endas video: 24 % of the picture used on average, dozens of texts under 32 px in 9:16. `references/quality.md` is the bar for every video now.
- **A WebGL canvas that stays black in the render.** The glass stage uses `preserveDrawingBuffer` and is drawn inside `seek`; a page that draws it in `requestAnimationFrame` instead shows an old frame.
- **Liquid Glass on the CPU path** is very slow. `render.py` picks the GPU by itself for the liquidglass style, `glass.stage(` and director pages; other pages keep the software path they were tuned on.
- **Dark glass looked gray.** A white tint of 0.05 is light gray in linear light on black; the dark palette uses 0.014.
- **Director pages open from the file system** cannot reach their frames (each file is its own origin). `render.py` and `critique.py` set the flag; to look at one by hand, serve the folder.

## Anime
- **Limbs like noodles, knobs on the shoulders, a fringe over the eyes**: all seen on the first character sheets. Look at the sheet large before writing scenes.
- **A blown strand of hair crossed the face** in wind. Side hair now only blows away from the face; own hair shapes need the same rule.
- **A white flash on top of impact frames** washed them out to gray. A hit with `impact` starts its flash after the impact frames.
- **Speed lines that fly to the left vanished** after a second: `%` keeps the sign in JavaScript. Use `((v % m) + m) % m` for everything that wraps.
- **The voice laughed first** and said the short line one second later. Longer lines and calm instructions help; `anime.py check` prints what was heard.
- **Lightning flashed too often.** Two white flashes half a second apart plus bolts gave four hard light changes in one second. Stay at three or fewer full-frame light changes per second (photosensitive viewers); `critique.py` reports more.
- **Motion blur ruins it.** Anime pages render at 24 fps with one subframe; `finish.py` does this by itself.

## Super Science
- **A cut on every arrow is not the reference.** The user wanted the smooth changes of the reference video. Frame by frame it has one change per beat but only three hard cuts in seven seconds: the camera glides inside a scene, the picture burns out to white, a lens grows out of the middle, a scene shrinks into the next one. `science.py aura` now groups arrows into chapters and uses glides, dips, the lens and pull-backs; hard cuts only where an arrow asks for one.
- **Every Edit Aura transition arrow says "zoom".** The app sets it by default, so it is read as "a change here", not as a zoom-through.
- **The same atom field again and again.** The first planner cycled through a fixed chain of 10 kit scenes, so a 20 s edit showed lattice, spin, Ising and magnet twice, identical. The user wants endless variety fitted to the topic: every chapter gets a scene written for the video (`science/scenes.js`); the kit only provides building blocks and seeded placeholders.
- **"problem:" and "solution:" are not part of the style.** They were the reference video's content (and the first test copied them). Labels and floating letters are written for each video, or left out.
- **A glide that named another scene** started a new run instead of continuing. A glide now always continues the scene before it.
- **An empty lens.** The next scene inside the lens was drawn at its time 0, before it had built up; scenes that come in with a transition now start with a short pre-roll.
- **Scenes drawn for 16:9 were tiny in 9:16.** Framed scenes declare their size in `CM.science.boxes` and the player zooms them to fill the frame; wide scenes (matrix, network, a spin pair) turn upright in tall frames.
- **Re-planning an unpacked package** copied files onto themselves and crashed; `science.py aura science ...` now skips the copy.
- **Subtitles over the scene:** with subtitles the player keeps framed scenes in the upper 80 % of the frame.

## Researched clips
- **A thumbnail is not the clip.** A CC0 clip called "Ocean surface waves 09" turned out to be filmed through a dark window; only the preview strip showed it. Always run `clips.py preview`.
- **Canvas looks on `file://` pages** need `--allow-file-access-from-files`; `render.py` sets it when the page loads `footage/footage.js`.
- **Wikimedia answers 429** when a script opens many connections to its file server. `clips.py` waits, uses the still service for previews and downloads a file in one go.
- **A single company name in a NASA credit** (for example a launch provider) can mean the footage is not NASA's: check the page.

## 3D
- three.js product shots from primitives look like toys: products go to Blender (`workflow-3d.md`). The user rejected the first three.js phone.
- A 3D page must load `engine/3d/three.bundle.js` by that file name: `render.py` turns on the GPU only when it finds it (or pass `--gl gpu`). On SwiftShader (no GPU) frames take several times longer.
- file:// pages cannot fetch files and WebGL refuses file:// images: pack models, fonts, SVGs and images with `pack3d.py` and load them with a script tag.
- Blender units are 10 cm (a phone is 1.47 units tall). Real-scale lenses (70-100 mm) need `B.fit` for the distance, or the product is cropped.
- In the dark studio the floor is a veil over a mirrored copy of every object marked `product`; objects you build yourself with `B.slab` and friends need `root["product"] = True` to get a reflection.
- Review Blender shots with `blender3d.py still --scale 50` first: a still costs seconds, a full shot minutes.
- One Blender render at a time: two at once share the GPU and both get slower.
