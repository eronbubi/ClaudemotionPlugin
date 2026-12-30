# Anime: original 2D anime as code

Characters, backgrounds, effects, voices with lip sync and subtitles, all as a pure `seek(t)` canvas page at 24 frames a second. Command: `/claudemotion:anime`. Works for action (shonen), dialogue and quiet mood pieces (slice of life). Fights with a dossier, full stories and "who would win" questions: `anime-fights-stories.md`.

**Original only.** Never draw a character, costume, logo, title or attack name of an existing series, and do not imitate the recognizable look of one. If the user asks for one ("Goku", "like Naruto"), say so once and offer an original film; a "who would win" question is answered in words with sources (`anime-fights-stories.md`). The user's own drawings and AI pictures are welcome as layers. Never undress or sexualize a character; school characters are drawn as in a children's program.

## Questions (AskUserQuestion, two rounds, skip what is known)
1. **Kind and story**: action, dialogue or mood; what happens in one sentence; what has changed at the end?
2. **Length and format** (always asked): 16:9 or 9:16; 15 to 90 seconds.
3. **Voice** (asked for every video, no default): Japanese with subtitles, English, German, or no voice. Subtitle language.
4. **Figures**: drawn as code, the user's own images (ask for the files), or both. Name, age group, temper and one unmistakable feature per figure.
5. **World and time of day**, **music** (their file, a free track, only sound design), **ending** (title card, cliffhanger, quiet picture).

Then show the storyboard as a table (time, shot size, what happens, camera, line, sound) and wait for the OK.

## Steps
1. `python <skill>/scripts/init_project.py . --format anime` copies `video.html`, `engine/` and `anime/` with the example film "First Light" (25 s). Read the example for the technique, then replace cast, scenes and plan completely: no film may look like the example.
2. `anime/cast.js`: the figures. Render a **character sheet** first (every figure at three turns and five expressions, plus the poses it needs) and look at it large. A weak face cannot be saved later.
3. `anime/voice.json`, then `python <skill>/scripts/anime.py voice` (Qwen3-TTS on this computer; ask before `neonplot.py setup-tts`). It writes the times and the mouth shapes of every line. Then `anime.py check`: the voice sometimes laughs or sighs instead of speaking. Place the shots around the finished lines, not the other way round.
4. `anime/scenes.js`: one scene per kind of shot. `anime/plan.js`: cuts, camera, hits, sounds.
5. Look at frames: `render.py times 0.5 2 3.4 ... --page video.html --out out/look --w 1920 --h 1080 --mode long`. Look at every shot at its start, middle and end, and at every hit frame by frame (1/24 s = 0.0417).
6. `critique.py` on the page; fix every "must" that is not deliberate (an impact frame is a flash on purpose).
7. `anime/sound.json`, `python <skill>/scripts/anime.py bed --dur S`, then
   `python <skill>/scripts/finish.py --page video.html --mode long --bed out/bed.wav --snap none --name My_Anime` (for 9:16 add `--w 1080 --h 1920`). `finish.py` recognizes the page and renders 24 fps without motion blur: anime is held drawings, blur makes it look like a cheap tween. That also makes it fast.
8. Deliver, `history.py add`, publish questions, as for every video.

## The figure
`CM.anime.character({ name, build, seed, skin, face, eyes, hair, outfit })`
- `build`: `slim`, `male`, `heavy`, `child`. `face`: `{ jaw, eye, chin }` factors around 1.
- `eyes`: `{ color, shape: 'round' | 'sharp' | 'soft', lash: 0..1 }`
- `hair`: `{ color, style: 'short' | 'bob' | 'medium' | 'long' | 'ponytail' | 'twin' | 'spiky', fringe: 'swept' | 'blunt' | 'parted' | 'wild' | 'up', side: 'none' | 'short' | 'long' | 'full', ahoge, length, lean, shine }`
- `outfit`: `{ top: 'blazer' | 'coat' | 'hoodie', color, trim, tie: 'tie' | 'ribbon', bottom: 'skirt' | 'pants', bottomColor, boots, shoes, scarf, cape, glove, coatLength }`

Three figures must be told apart as black silhouettes: hair, build and one accessory do that, colors do not.

`F.act('ren', pose, { on: 2 })` draws a figure that breathes, blinks and speaks by itself. Pose fields:
- place: `x, y, s` (size 1 = a head of 200 units; 1080 units = the short side of the frame), `flip`, `anchor: 'feet' | 'head'`, `crop: 'bust' | 'head'`
- head: `yaw` -1..1, `pitch`, `roll`, `look: [x, y]`, `expr` (`neutral happy laugh soft sad cry angry shout grit determined smirk shock calm asleep shy`, or a blend `['calm', 'shock', 0..1]`), `mouth`, `blink`
- body: `...CM.anime.pose.<name>()`: `stand relaxed proud walk run dash guard windup punch kick charge cast slashUp slashDown jump fall land sit reach hold think pockets sign palm lunge crossed hang knocked kneel`; `pose.mix(a, b, k)`, `pose.seq(t, [[0, 'dash'], [0.16, 'windup', 'out'], [0.5, 'punch', 'snap']])`
- light and air: `light` (`day indoor sunset dusk night neon fire storm`, matching the background), `wind`, `power`, `...CM.anime.lag(path, t)` for hair and cloth that drag behind a movement

Limits: a turn of 1 is a strong three-quarter view; there is no true profile and no back view (use a silhouette, hands, feet or a wide shot). `crop: 'bust'` ends at the waist: in 9:16 the lower edge may show, then leave `crop` out and use `anchor: 'head'`.

## The user's own drawings
`python <skill>/scripts/anime.py layers hero.png --name hero`, then the parts drawn on the same canvas: `--part eyes_closed`, `--part mouth_a`, `--part mouth_o` (or one `mouth_open`), `--part arm`. A plain background is removed; the parts are cut to what differs from the base.
In `anime/layers.js` set the `sway` areas after looking at the picture (shares of its width and height: hair, skirt, ribbons; `from` is the side that is fixed, `top` by default) and `head: { y, soft }`, the height of the neck, if the figure should tilt or nod (`tilt`, `nod` in the pose). It blinks by itself and speaks the lines of `who`; missing mouth shapes fall back to the nearest one. In a scene:
```js
const hero = CM.anime.puppet(window.ANIME_LAYERS.hero);
F.par(1, () => hero.draw(F.g, { x: 0, y: 520, h: 980, wind: 0.5, who: 'hero' }, F));
```
A picture without parts still breathes, sways and moves with the camera, but does not speak: show it from far away, in profile or with the line off screen. Backgrounds: `anime.py layers bg.png --name bg --cut none` and `CM.anime.img(F.g, 'bg/base', x, y, h)` inside `F.par(0.3, ...)`. A drawn figure and a code figure in one shot rarely match in line weight: keep them in separate shots, or use one kind for the whole film.

## Worlds, effects, letters
- `CM.anime.world.<place>(F, { time, seed })`: `sky field sea city rooftop street room train forest wasteland`; times `day dawn sunset dusk night storm`. Another `seed` gives other clouds and houses. They are starting points: the main place of a film gets its own painted layers (`CM.anime.paint`, `CM.anime.gouache`, `F.par(depth, fn)`) and something nobody has seen before.
- `CM.anime.fx`: force `focus streaks rush hit ring slash dust debris bolt orb aura`, powers `barrier fuse beam domain shatter splash`, air `petals snow embers motes rain rays`, comic marks `mark`. Options stand at the top of each function in `engine/animestage.js`.
- `CM.anime.text`: `sub` (automatic), `title`, `attack` (slammed attack name, only when the user asks for it), `vertical` (Japanese column), `card` (name card for a figure), `versus` (split screen of two figures), `facts` (a rule beside a frozen figure). Check Japanese text; do not invent words.

## Direction: what makes it anime
- **Fights never hold.** For close combat use `CM.anime.move` and the rules in `anime-fights-stories.md`; the next two points are for dialogue, mood and single big attacks.
- **Limited animation is a choice.** Figures on twos (`on: 2`), hits and dashes on ones, backgrounds and camera on ones. Held poses with moving hair, cloth, light and air look better than a body that wobbles all the time.
- **Anticipation, snap, hold.** Wind up 0.15 to 0.3 s, strike in two or three drawings, then hold the end pose and let hair and dust follow.
- **The hit**: `hits: [{ t, impact: 4, shake: 60, punch: 0.1, flash: 0.9, sound: 'punch' }]`: up to four high-contrast frames, then color. One impact per film moment that earns it; three in a row have no force.
- **Shot sizes change with every cut**: wide, bust, eyes, hand, wide. A cut to the eyes before the blow, a wide shot after it. Low angle for power, high angle for doubt.
- **Dialogue**: show the listener too, let a line begin before the cut or end after it, leave a pause before the important sentence. A line never covers a mouth in close-up.
- **Mood pieces** live from time: shots of 3 to 6 seconds, one small movement (curtain, cup, train strap), ambience instead of music.
- At least three things live in every shot: the figure, the air (petals, dust, rain, light), the background or the cloth.
- Color script: every scene has one light; the climax has the strongest contrast; the ending is calmer than the opening.

## Sound
`sound.json`: `{"music": {"file", "start", "level", "fadeIn", "fadeOut", "gaps": [[from, to]]}, "ambience": [{"kind", "from", "to", "level"}]}` with `wind rain waves cicadas night city train rumble room`. The music steps back under the voice by itself; a gap of 0.3 to 0.6 s of silence before the biggest hit is worth more than a louder hit.
Cues for anime: `punch slash charge burst spark debris step gust heart chain winch saw cord shatter domain splash`, plus the normal bank (`cloth whoosh sub boom slam rev shimmer paper`). No tonal beeps. Footsteps, cloth and breath make figures heavy.
