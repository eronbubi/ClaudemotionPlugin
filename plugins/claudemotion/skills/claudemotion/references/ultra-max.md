# Ultra-Max: the same request, one league higher

`/claudemotion:ultra-max <anything another command can do>`, or the word "ultra-max" (also "ultra max", "Ultra-Max") inside any Claudemotion request. The normal level already includes direction, style frames, a signature shot and two critique rounds (`ambition.md`, `quality.md`); this level goes above it. It is a modifier: the format, style and content rules of the normal workflow stay, and everything below is added. On a finished video without a new request it means: rebuild that video at this level, starting with its three weakest scenes.

Budget: the final render may take up to 30 minutes. Planning, building and the critique rounds take the time they need. Say at the start that Ultra-Max takes clearly longer and uses many more tokens than a normal video.

`quality.md` applies with its stricter limits (`critique.py --ultra`).

## 1. Direction before design
The direction in `brief.json` (object, rule, peak, ban, signature) is part of every film now. Ultra-Max also writes `direction.md`: the same points with reasons, the curve of tension over time as a table (second, tension 1 to 10, what causes it), and two more signature shots besides the main one, so that no third of the film is without one.

## 2. Three style frames, one survivor
Every film has three style frames. Here the user sees them at full size and chooses, unless they said that you decide or asked for `/auto-style`. Then the chosen frame gets three variants of its own (composition, light, type) before anything moves.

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

## 5. Critique rounds: three to five, bar 9
The rounds and the score table of `quality.md`, with these changes:
- `critique.py --ultra`: fix every "must", and every "should" that is not a decision.
- Every line reaches 9, not 8 (`brief.py start --ultra` sets the bar).
- One fresh reviewer scores the frames too, if the Agent tool is available: give it only the frame files, the sentence of the film and the table, not your opinion. The lower score counts.
- Note every round in `direction.md`: scores, what was rebuilt, what it changed.

## 6. Finish
`python <skill>/scripts/finish.py --page <page> --mode <m> --name <Name> --song ... --ultra`: full HD with film blur (up to 12 subframes averaged in linear light), high bitrate. 4K (`--scale 2`) only when the user asks for it: the user saw no gain in it, and it triples the render time. Canvas pages must draw at `devicePixelRatio`. If the estimate in `out/progress.txt` goes past 30 minutes, lower `--workers` is not the answer: check for heavy CSS filters, then use `--sub 8`.

Check the finished file again: final.png, the loudest and the quietest moment, the first and the last second at full size. Deliver the file and the small copy, with the scores, what the critique rounds changed, and what is still invented.
