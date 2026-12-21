# Auto-style: Claude decides which look plays when

`/claudemotion:auto-style <idea>`, or the word "auto-style" in any Claudemotion request. The user does not choose a style and does not get a style question. Claude decides how many looks the video has (one is a valid answer, five is the practical limit for a minute), which ones, and at which moment they change. The decision is made alone, without showing a plan first; the finished table goes into the report. All other questions are still asked.

## How to decide
1. **Write the story as beats of meaning**, not as scenes: what does the viewer believe before and after each part?
2. **Give every part the material that makes its statement true.** A look is an argument:
   - an idea that is still rough: `drawn` · a claim, a story, history: `paper` · something you type or run: `terminal` · how it is built: `blueprint` · how it works inside: `science` · the polished result, a name, an interface: `liquidglass` · a joke or a fail: `funny` · score, play, nostalgia: `pixel` · code as picture: `ascii` · a character who feels or fights: `anime` (canvas kit, `workflow-anime.md`) · one word at night on a drop: `neon` · the hero moment, objects, real light: film (filmkit, three.js, Blender, footage)
   - `python <skill>/scripts/autostyle.py looks` lists tone, energy and strengths.
3. **Find the moments.** `python <skill>/scripts/autostyle.py moments audio/beats.json --start-beat N --dur S` prints the drops, breaks and section starts. A change of look is the strongest cut there is: it belongs on the drop, on a break, or where the meaning turns. Between two changes lie at least 2 s with text, 1.2 s without.
4. **Contrast on purpose.** Neighbours differ in tone or energy. The wildest look comes once, at the turning point. The last look is the calmest or the most precious one, and the video ends in it.
5. **One thread runs through all looks.** Choose at least one and keep it exact: the same object in the same place and size on both sides of the change, one accent color, one typeface for the main line, one direction of motion. Without a thread it is a demo reel of filters.
6. **Never** change the look because it has been a while, never show a look only because it exists, never use the same order as in an earlier video (`history.py show`).

## How to build it
- Every look is its own page in the project (`s1-drawn.html`, `s2-glass.html` ...), a normal Claudemotion page with `window.ready`, `seek(t)` and `soundEvents()`. Build and review each one alone first.
- `templates/director.html` + `engine/director.js` + `director/plan.js` join them: each segment has `t`, `page`, `query`, `trans`, `d`, and `style` and `why` for the check and the report. `from` lets a page start later in its own time, so the thread object can be at the same place on both sides.
- Transitions: `lens` (a glass opens, the next world is inside), `card` (the next world grows out of a window), `fly` (the old picture is taken away like a card), `flood` (a shape of the old scene becomes the background of the next), `zoom` (through a detail), `push`, `whip`, `wipe`, `iris`, `dip`, `melt`, `cut` on a hit. Choose the one that carries the thread; never the same one twice in a row.
- `director/overlay.js` may draw the one thing that stays above all looks (`window.overlay(t)`).
- `python <skill>/scripts/autostyle.py check` must print "ok" (or the exception is a decision you can name).
- Review every change with `render.py times` at five points: before, 25 %, 50 %, 75 %, after. Render the director page like any other page; it uses the GPU path by itself.
- In the report: `autostyle.py report` prints the table with times, looks and reasons.
