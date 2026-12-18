# Ultra-Max: the same request, one league higher

`/claudemotion:ultra-max <anything another command can do>`, or the word "ultra-max" (also "ultra max", "Ultra-Max") inside any Claudemotion request. It is a modifier: the format, style and content rules of the normal workflow stay, and everything below is added. On a finished video without a new request it means: rebuild that video at this level, starting with its three weakest scenes.

Budget: the final render may take up to 30 minutes. Planning, building and the critique rounds take the time they need. Say at the start that Ultra-Max takes clearly longer and uses many more tokens than a normal video.

`quality.md` applies with its stricter limits (`critique.py --ultra`).

## 1. Direction before design
Write these five lines into `direction.md` in the project and hold everything against them:
1. **The sentence**: what a viewer tells a friend afterwards. One sentence, no "and".
2. **The object**: one physical thing that carries the film from the first to the last frame (a drop of glass, a sheet, a letter, a beam). It changes, it never leaves without a reason.
3. **The rule**: one visual law that is never broken ("everything is seen through glass", "only one light, from the left", "the frame is never cut, only travelled").
4. **The curve**: tension over time, with the one moment everything builds up to, and the silence before it.
5. **The ban**: three things this film will not do, taken from what is usual for this topic.

## 2. Three style frames, one survivor
Before any animation build three still frames of the most important moment, in three different directions (not three colors of one idea). Render them at full size, look at them, score them with the table below, keep one. Write down why the others lost. Only with `/auto-style` or after "just do it" is this done without asking; otherwise show the user the three frames.

## 3. Build every shot by hand
- No template scenes, no kit scene unchanged, no two shots with the same composition. Every shot gets a lens (wide, normal, macro), a horizon and a light.
- Tools: `engine/filmkit.js` (weight, camera rigs, type that rises, light across letters), `engine/glasskit.js` (real refraction), three.js (`engine/3d/`) and Blender for objects, the kits of the styles for their worlds, `engine/director.js` to join them.
- At least three planes of depth in every shot: something in front that is out of focus or passes by, the subject, a background that moves slower.
- Type is a picture: optical size, tight tracking on large type (-0.03 to -0.05 em), real quotes and dashes, hanging punctuation, variable weight that moves.
- One moment nobody expects, at about two thirds of the film.

## 4. Sound is half the film
- Three layers at every big moment: a body (`boom`, `sub`, `settle`), a surface (`glasstap`, `cloth`, `air`, `paper`, `grain`), a room (`space` 0.3 to 0.6).
- Sound follows the picture in space: `pan` and `panTo` with the direction of the motion, `pitch` down for large things, up for small ones.
- Before the main moment comes silence of 0.3 to 0.8 s (music ducked or cut), with `rev` leading into it.
- Every visible contact has a sound, every sound has a visible cause. At least twelve sound types. No tonal beeps.
- `finish.py --ultra` adds ducking under hits and one shared room.

## 5. Critique rounds (at least two, at most four)
After the first complete build:
1. `critique.py --ultra`: fix every "must", and every "should" that is not a decision.
2. Render full-size frames of every shot (`render.py times`, start, middle and end of each) and look at them one at a time.
3. Score the film, 1 to 10, honestly, as someone who wants to reject it:

| | 10 means |
|---|---|
| Idea | one clear thought, told without explaining |
| First second | nobody scrolls on |
| Composition | any frame could hang on a wall |
| Type | set, not typed |
| Light and material | believable, one light |
| Motion | weight, overlap, rhythm, no default easing |
| Alive | three or more things live in every moment, and they react to each other |
| Transitions | every one carries something over |
| Sound | works with closed eyes |
| Originality | not seen before in the last ten videos |
| Ending | the last picture stays |

4. If the Agent tool is available, let one fresh reviewer score the frames too: give it only the frame files, the sentence of the film and this table, not your opinion. The lower score counts.
5. Everything under 8 is rebuilt, the weakest first: rebuilt, not polished. Note the round, the scores and what changed in `direction.md`.
Stop when every line is 8 or higher, or after four rounds; then name the lines that stayed lower in the report.

## 6. Finish
`python <skill>/scripts/finish.py --page <page> --mode <m> --name <Name> --song ... --ultra`: full HD with film blur (up to 12 subframes averaged in linear light), high bitrate. 4K (`--scale 2`) only when the user asks for it: the user saw no gain in it, and it triples the render time. Canvas pages must draw at `devicePixelRatio`. If the estimate in `out/progress.txt` goes past 30 minutes, lower `--workers` is not the answer: check for heavy CSS filters, then use `--sub 8`.

Check the finished file again: final.png, the loudest and the quietest moment, the first and the last second at full size. Deliver the file and the small copy, with the scores, what the critique rounds changed, and what is still invented.
