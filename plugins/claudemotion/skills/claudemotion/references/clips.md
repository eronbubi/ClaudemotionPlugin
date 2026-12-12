# Researched clips

Claude looks for free footage that fits the video and builds it in. Only when the user chose it: ask, never add footage on your own.

## 1. Ask
One question in the first or second round, for every format except chess, NeonPlot and pure 3D films:

- **Clips**: "No footage, motion graphics only" / "Claude researches clips" / "My own clips" / "Both". Recommend research when the topic exists in the real world (places, nature, space, sport, history, products in use), and no footage for pure software and data topics.
- If clips are in: **Look of the clips**: "In the style" (dithered in pixel, blue lines in blueprint, one color in terminal ...) or "Original colors". Put `data-look="none"` on `<html>` for original colors; single clips can differ with `look`.

Own clips go through `scripts/footage.py add`. If the footage should carry the whole video, follow `workflow-edit.md` instead; researched clips work there too.

## 2. Research, after the concept is chosen
1. Write down what each scene needs: motif, mood, movement, wide or tall, seconds on screen. Two to six clips are enough for a short video. Footage has to show something the graphics cannot; skip decoration.
2. Search with two or three simple English words per scene, concrete things rather than ideas ("server room", not "digital future"):
   `python <skill>/scripts/clips.py search "city traffic" --orient wide`
   It prints the results and writes a numbered contact sheet to `clips/search/`. **Look at the sheet.**
3. Check the good ones: `clips.py preview city-traffic 2 5`, then closer with `--start 40 --end 60`. **Never take a clip you have only seen as a thumbnail**: title cards, logos, watermarks, black bars and captions hide inside the film.
4. Sources: Wikimedia Commons and NASA need no key and are strong in nature, space, science, places and history. They are weak in offices, people with laptops and lifestyle. For those:
   - Pexels or Pixabay, if the user has set `PEXELS_API_KEY` or `PIXABAY_API_KEY` (free accounts; the user creates the key and sets the variable, never ask for it in chat), or
   - Mixkit or Coverr by hand: open the site in the built-in browser, find a clip, read the license shown on its own page, then `clips.py get --url <file> --page <page> --license "Mixkit Free" --title ... --author ...`. Mixkit forbids bulk downloads by script: a handful of chosen clips, no scraping. Use clips with its "Stock Video Free License" only, not the "Restricted" ones.
   - Never take clips from YouTube, TikTok, films, TV, games or news sites, even short ones.

## 3. Show and get the OK
Send the user the contact sheet or the previews and a table: `scene | clip | part used | source | license | credit needed`. Downloads need their yes, with the number of files and the rough size. Say honestly when nothing fits, and offer the scene as a graphic instead.

## 4. Get
`python <skill>/scripts/clips.py get city-traffic 2 --id city --start 2 --end 12`
Only the needed part is kept (its times start at 0), unpacked into `footage/city/`, and source, author and license are recorded. Take one or two seconds more than the scene needs.

Licenses: public domain, CC0, CC BY and the free stock licenses pass. NonCommercial and NoDerivatives never do. ShareAlike (`--sharealike`) only if the user agrees to publish the whole video under that license. A free license does not cover everything in the picture: avoid recognizable people in a context that could harm them, brand logos as the subject, and anything that makes it look as if NASA or a company endorsed the video.

## 5. Build
Load `footage/footage.js` and `engine/edit.js`; `templates/clips.html` shows every call.

- Full frame behind the shape: `const bg = CM.clip(null, 'city', { full: true, zoom: [1.12, 1] })`
- Inside a state: `const c = CM.clip(ST.card, 'city', { x, y, w, h, r, in: 2, speed: 0.5, zoom: [1, 1.15], focus: [0.5, 0.4], dur: 4 })`
- In `seek(t)`: `c.at(t, t0)`, where t0 is the moment the clip starts. `loop: true` repeats it.
- A sequence of clips with transitions: `CM.edl` and `CM.Cutter` (`workflow-edit.md`), `new CM.Cutter(cut, { look: true })` for the look of the style.
- Looks: `dither` (pixel), `duotone` (terminal, neon), `edges` (blueprint), `ascii` (ascii), `print` (paper, drawn), `none` (standard, glass, funny), plus `ascii` and `halftone` in any style. In the pixel style the original colors still sit on the pixel grid, and the terminal keeps its scanlines.

Composition: text over footage needs a panel or a calm area. Cut on the beat, 1.5 to 4 s per clip, every clip with a small zoom or its own camera move. Mix: one or two clips in a row, then graphics. Clips in graphics are silent; use the Cutter and `edit_audio.py` when their sound matters.

Never let footage claim something: a clip of some data center is not the user's data center. If it could be mistaken for the real thing, label it ("symbol footage") or leave it out.

## 6. Deliver
Run `clips.py credits`. Lines under "Required" go into the video description word for word, and on an end card if the video is posted without a description. List every clip with source and license in the final report, and name clips that are only symbolic.

## Render notes
`render.py` gives pages with `footage/footage.js` access to the frame pixels. Opened in a normal browser the looks fall back to the plain clip. Frames take about 0.1 to 0.2 MB each on disk; `ascii` renders about three times slower than the other looks.
