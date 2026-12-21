# Styles

Pick with `?style=<name>` (render.py `--query "style=<name>"`). Every style file is in `templates/engine/styles/`. Colors live in the style's `vars`; pages use `var(--ink)`, `var(--muted)`, `var(--soft)`, `var(--line)`, `var(--accent)`, `var(--accent-ink)`, `var(--surface)` so the same page works in every style. `var(--lw)` is the line width for thin outlines (one whole pixel in the pixel style). Some styles have named palettes: `?palette=<name>` or `data-palette` on `<html>`. To change a palette for one video, set the style's `vars` before `CM.mount()` (for example `CM.styles.standard.vars.accent = '#2E6BFF'`); after mounting the colors are fixed.

## standard (default)
Dribbble-level UI motion. Warm-gray canvas with a dot grid, white components, black ink, at most one accent. Geist. Springs with a tiny overshoot at most (morph z 0.82), content swaps with a 5 px blur.
Banned: bouncy easing, particle bursts, glows, gradients on UI chrome, mismatched icon strokes, dead time, anything template-like.

## drawn
Everything looks painted with colored pencils on paper. Paper grain background, outlines that wobble and "boil" (the displacement noise changes 8 times a second), diagonal pencil hatching inside fills, a soft offset paper shadow, the handwritten font Gaegu, a pencil palette (red, blue, green, yellow on graphite). Motion is animated on ones at 24 fps (`timeStep`), content swaps with a small jump instead of a blur.
Do: hand-drawn icons (slightly uneven strokes are fine), underline scribbles, circled numbers, arrows drawn in with stroke-dashoffset. Sounds: `scribble` for draw-ons, `click`/`pop` softer.
Avoid: perfect geometric gradients, glass effects, thin 1 px lines (they vanish under the wobble).

## glass
Frosted glass panels over slowly drifting colored light (violet, cyan, pink, blue). Translucent surfaces with `backdrop-filter: blur(30px) saturate(175%)`, a bright 1 px rim, a soft top highlight, deep soft shadow. White text. Calm, critically damped motion (morph z 0.9, swaps with a 10 px blur). Gradients are allowed for the light behind the glass.
Do: stacked panels, chips as smaller glass, numbers that count up. Sounds: `chime` for reveals.
Avoid: glows and neon, hard black outlines, bouncy motion. `backdrop-filter` only blurs what is painted behind it - keep the light in `#bg`, never set `filter`/`opacity` on `#cam` (it would isolate the backdrop).

## funny
Everything a bit too much. Cream background with big polka dots, chunky 5 px black outlines with hard offset shadows, loud pink/cyan/lime/orange, the rounded font Baloo 2. Bouncy springs (morph z 0.5, pops z 0.42), squash and stretch on every impact and from the morph velocity, screen shake after impacts, googly eyes on the shape that follow the cursor and blink, confetti bursts (`CM.style.bursts.push({ t, x, y })`).
Humor lives in the copy too: playful labels ("Dark mode (spooky)", "Saved! You legend"), emoji allowed, exaggerated numbers only if the user's facts allow it. Sounds: `boing`, `whistle_up`, `whistle_down`, `pop`.
Avoid: anything that makes the real information unreadable; keep the punchline short.

## pixel
8-bit with real pixels. A mosaic filter on `#stage` takes one sample per cell, so shapes, text, sprites and the cursor share one grid and nothing is anti-aliased. Load `engine/pixelkit.js` before `styles/pixel.js`. Night sky in an ordered dither with twinkling stars, cream panels with a one-pixel outline, bevel and hard shadow, the bundled 5x7 font "Claudemotion Pixel" (400 and 700, umlauts and accents, no download). Motion runs in steps of 1/30 s, content swaps through a dither pattern instead of a fade, impacts shake by whole cells, `CM.style.bursts.push({ t, x, y })` throws square sparks.
- Options: `?px=5` screen px per pixel (default 4 at 1080, 5 at 1440; 6-8 is chunkier), `?crt=1` scanlines. Palettes: `gameboy` (four greens), `mono` (black and white), `arcade` (black, cyan, pink), `candy` (pastel), `forest` (white and green); default night.
- Text: once the fonts are in, every text in a state is rounded to whole font pixels at the zoom the state rests at and moved onto the grid. The smallest text is 10 cells (50 px at 1440), so write short lines and leave room: small labels get bigger than in other styles. For text outside of states use the canvas helpers.
- Icons: `CM.sprite(st, 'heart', x, y, size)` instead of stroked SVGs, which break up on the grid. Built in: heart, star, coin, gem, bolt, trophy, rocket, bot, chip, cloud, check, cross, arrow, play, moon, sun; or pass your own rows of characters (color keys in `pixelkit.js`).
- The kit on a canvas (`templates/pixel.html`): `CM.pixel.canvas`, `.text`, `.dissolve` (dithered wipe), and `.swarm`, one swarm of blocks that re-forms into sprites, words and charts at every key. For data stories give every fact its own picture and let the swarm carry the change.
- Rendering: `render.py` uses the GPU for this style (the filter is about 25 times slower on the CPU) and captures every 1/30 s step once, so all motion must come from `CM.time(t)`.
Do: full-frame color flips, dithered wipes, counters, big sprites. Sounds: `bit:` in front of any sound (`bit:click`, `bit:whoosh`, `bit:thud`) gives a crushed 8-bit version; no square-wave beeps.
Avoid: lines thinner than one cell, blur, gradients, small text, rotating text, mixing two pixel sizes (scale sprites by whole numbers only), characters, art or music of existing games.

## paper
An editorial page made of cut paper. Warm stock with grain, Newsreader (serif, 400/500/600), deep green as the only strong color, sheets with a contact shadow, three large cut-out shapes that drift slowly in the corners. Calm, almost no overshoot (morph z 0.94); content unfolds from its top edge like a card.
- Palettes: `clay`, `ocean`, `plum`, `night`; default green. `CM.style.drift = 0` stops the background sheets.
- `class="cut"` gives an SVG or element the shadow of a cut-out; `const u = CM.style.underline(st, x, y, w)` and `u.draw(k)` pull a pen stroke under a word.
- Render with `--fast`: grain makes PNG frames slow to encode (about 540 ms against 80 ms per frame).
Do: one strong sentence per state, pictures built from flat cut shapes, folds and slides. Sounds: `paper`, `swish`, `snap`, `scribble`.
Avoid: glows, gradients, thin technical fonts, bouncing.

## terminal
An old CRT. Phosphor text with a soft bloom (JetBrains Mono), scanlines, a slow refresh band, dark corners, thin boxes whose corners stay square whatever radius a state asks for. Critically damped motion, no overshoot; content is printed from the top in nine rows.
- Palettes: `amber`, `ice`, `red`; default green.
- `class="caret"` is a blinking block; `CM.style.type(el, text, k)` types a text with a caret, k 0 to 1.
Do: prompts, logs, diffs, tables, ASCII rules, type-on. Sounds: `key`, `type`, `click`, `glitch`.
Avoid: rounded cards, photos, text under about 20 px on screen (the scanlines eat it), commands or output the user did not give.

## neon
Glowing tubes at night. Near-black violet, a grid that follows the camera, panels outlined with a tube: accent2 for surfaces, accent for accent shapes, white for ink shapes. The tube stutters on for a third of a second with every new state, and the room takes its color. Outfit (400-700).
- Palettes: `green`, `gold`, `ice`; default pink and cyan. `CM.style.tube` is the tube width.
- `class="glow"` and `"glow2"` light a headline in accent or accent2.
Do: one or two glowing things per frame, big short words, dark pauses before a tube comes on. Sounds: `glitch` at low gain for the flicker, `impact`, `riser`, `shimmer`.
Avoid: glow on body text, more than three tube colors, light backgrounds.

## blueprint
A technical drawing that measures itself. Drafting blue, a two-step grid that moves with the camera, a sheet frame with zone marks, thin white outlines, center lines, hatched accents, and dimension lines whose numbers are the real width and height of the shape while it morphs. IBM Plex Mono. Precise motion without overshoot; content is plotted from left to right. The cursor is a crosshair.
- Palettes: `white` (blue ink on white), `board` (dark green), `cad` (near-black with green); default blue.
- `CM.style.dims = false` hides the dimension lines (do this if a viewer could take them for real product data), `CM.style.sheet = false` before mounting hides the frame.
Do: architecture, hardware, pipelines, exploded views, parts drawn with stroke-dashoffset, callouts with leader lines. Sounds: `scribble`, `tap`, `detent`, `snap`.
Avoid: soft shadows, round pills (corners stay at 14 or less), more than one accent.

## ascii
Two colors like a terminal and 70 characters, nothing else: ``$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\|()1{}[]?-_+~<>i!lI;:,"^`'.`` and the space. Light, shadow and depth come only from the choice of character: no tints, no gradients, no glow. Made for Convergent; the default green is its logo color. JetBrains Mono.
- Palettes: `amber`, `ice`, `white`, `paper` (dark green on white); default green on black. `?cell=` sets the width of a character (default 10 px at 1080, 14 at 1440).
- In normal pages (shape, states) the style prints the window frame, its shadow and a drifting background; elements with a color but no text become blocks of characters (`data-ch="%"` picks one, `data-ch=""` leaves it alone). Accent shapes are reverse video.
- The real thing is a full-frame screen: `S = CM.ascii.screen(CM.els.fx, { cell: 10 })`, then per frame `S.clear()`, draw light, `S.cells()`, `S.paint()`. Light comes from paths (`S.g` + `S.ink()`), `S.text`, `S.field(fn)`, `S.dot`, `S.solid` (torus, sphere, tube, any `surface(u, v)`, with `shade` for patterns and moving light) and `S.terrain`. `S.decode(k, t)` lets characters spin in or out, `S.haze` fills empty cells, `S.paint(true)` flips to reverse video. Example: `templates/ascii.html`.
- The Convergent logo is in `CM.ascii.convergent`: `rows` is the user's simple drawing (99 x 51 characters), `solid(q, depth)` the same shape in 3D, `path(i, u)` the middle line of a ring, `weight` the density of each part.
Do: start simple and get more complex, change the cell size between scenes (14 for close-ups and tunnels, 8 for landscapes and detail), words as big letters (at least 8 cells wide), reverse video for two steps on the biggest hits. Sounds: `key`, `type`, `tap`, `glitch`, `impact`.
Avoid: normal text set in a font next to the art (the user wants only the 70 characters in Convergent videos), a third color, cells under 8 px at 1080 (nobody can read the characters any more), motion that does not run on `CM.time(t)`. Moving characters compress badly: expect 100 MB a minute at high quality, and make a smaller copy for the phone.

## science (Super Science)
Glowing science diagrams on pure black, after short science explainers: everything white with a soft glow, thin and dashed lines, rings for nodes, Silkscreen for small values, bold Geist labels with a dark outline (short, written for each video). Color only for meaning: yellow and lavender spins, cyan +1, red -1, one orange stick figure.
- The real thing is the canvas kit: `engine/sciencekit.js` with `templates/science.html` and `scripts/science.py`, in two modes: edit style (a change on every arrow of an Edit Aura package, 9:16: the camera glides inside a scene, chapters change with dips to white, a magnifying lens or pull-backs, as in the reference) and serious style (long form 16:9 with a Qwen3-TTS voice or subtitles). See `workflow-science.md` for the scene catalog.
- In normal pages (shape and states) the style gives black panels with a white rim and glow, a dark dot grid, `class="pix"` for the pixel font and `class="label"` for outlined labels.
Do: make simple ideas look like systems (a sum becomes a flood of ones, learning a walk down a loss landscape), order scenes from simple to complex, keep labels to one or two words. Sounds: `snap` on flashes, `whoosh`/`swish` for the lens, `tap`, `slam` for labels, `impact` on the drop.
Avoid: colored backgrounds, gradients behind scenes, decoration colors without meaning, long text, copying a reference video's sequence.

## liquidglass (Liquid Glass)
Glass as Apple uses it since 2025, built from scratch: the morphing shape is a real piece of glass that bends the picture behind it at its rim, splits the colors a little, has two opposite light edges and a soft shadow. Behind it flows colored silk. Inter with optical sizes, calm springs with a little bounce (morph z 0.78). Load `engine/glasskit.js` before `styles/liquidglass.js`; it needs the GPU path, which `render.py` picks by itself.
- Palettes: `clear` (colored silk, default), `dark` (black silk, light edges), `light` (white silk, dark type).
- `class="lg"` on an element inside a state makes it a second piece of glass on top (`data-blur`, `data-tint`, `data-tinta`, `data-bevel`). `CM.style.lens` sets the look of the main glass; `CM.style.extra = t => [shapes]` adds free pieces in screen px, and pieces with the same `group` and a `merge` distance flow into each other like drops.
- `CM.style.content = canvas2d`: a frame-sized canvas behind the glass. Type or pictures drawn there are bent by the glass; that is the effect people remember, so use it.
- Without the engine: `CM.glass.stage(canvas, { palette }).draw({ phase, content, shapes, light })` on any page.
Do: few, large, thick pieces; glass that moves over something worth bending (huge type, a photo, footage); pieces that meet, melt and part; clear glass (`blur: 0`) for lenses, slight frosting (4 to 10) under text. Sounds: `glasstap`, `lens`, `air`, `settle`.
Avoid: glass on glass on glass, frosted cards in a grid, glass over an empty background (there is nothing to bend), small text on clear glass, glow, colored borders. Never copy Apple's interfaces, icons or wallpapers.

## anime
Original 2D anime: cel shading in two flat tones with a hard edge, deep plum ink instead of black, painted skies, drawings held on twos at 24 fps. M PLUS Rounded 1c for subtitles, Dela Gothic One for titles.
- The real thing is the canvas kit: `engine/animekit.js` (figures), `animeworld.js` (backgrounds), `animestage.js` (effects, letters, player) with `templates/anime.html` and `scripts/anime.py`. See `workflow-anime.md`.
- In normal pages (shape and states) the style gives white cels with an ink outline, one hard shade edge and halftone dots; `class="title"` for the title font, `class="cel"` for outlined words. Palettes: `sunset`, `night`; default day.
Do: strong silhouettes, one light per scene, anticipation and snap, held poses with moving hair and cloth, impact frames on the one hit that matters. Sounds: `punch`, `slash`, `charge`, `burst`, `gust`, `cloth`, `step`.
Avoid: characters or looks of existing series, motion blur, bodies that wobble all the time, soft gradients on figures, impact frames on every beat, more than one style of drawing in a shot.

## Clips in a style
Every style has a default look for footage (`clip: { look, css }` in the style file): dither in pixel, duotone in terminal and neon, edges in blueprint, ascii in ascii, print in paper and drawn, the plain clip in standard, glass and funny. Switch it off for a whole video with `data-look="none"` on `<html>`, or per clip with `look`. See `clips.md`.

## Adding a style
Copy `standard.js`, rename, and adjust `vars`, `palettes`, `font`, `morph`, `spring`, `pop`, `swap`, `timeStep`, `mount`, `frame`, `surface`, `after`. Optional hooks: `prepare(els)` runs once when the fonts are loaded, `snapView(x, y)` rounds the camera position. Load it in the page with another `<script>` tag. `render.py sheet` and `loopcheck` on `demo.html?style=<name>` show at once whether it holds.
