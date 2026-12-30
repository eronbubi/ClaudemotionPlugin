# Anime fights and full stories

Two kinds of anime film that need more than a storyboard. `scripts/storyroom.py` keeps the fight or the story as a file and checks it; `brief.py` does not open page code before it says "ready".

| Request | Start | File |
|---|---|---|
| "X against Y", a duel, a tournament | `init_project.py . --format anime-fight` | `anime/fight.json` |
| A whole story, several scenes, a film | `init_project.py . --format anime-story` | `anime/story.json` |
| "Who would win, X or Y?" between known characters | `storyroom.py verdict "X" "Y"` | `anime/verdict.json`, an answer in words, never a film |

## Known characters
Characters of existing series are never drawn, animated or retold, also not with small changes to hair, color or name. Say so once, up front, and offer what works:
1. **The verdict.** Research it properly and answer in chat, with sources (below).
2. **An original fight.** New figures with their own names, silhouettes, colors, props, powers and place. Do not translate the known powers one by one: start from a new pair of ideas ("one folds maps, one never lets go of a chain") and let the clash come from there. If a viewer would name the known character on seeing the figure, change it.

## The verdict
1. Search each character: powers, limits, weaknesses, what has beaten them. At least two independent sites each. Read the pages; a search summary is not a source. Some wikis refuse automated reading: use other pages, do not retry.
2. Fill `verdict.json`. Every power, weakness and way through has a `source`. A power that nothing normal gets through is a `wall`, and `opens` lists what gets through it in the original.
3. The honest favourite comes first. Whoever beats the owner of a wall must name a documented way through; if it is not one of their own powers, the ending is a `twist`, not `likely`. `storyroom.py check` enforces this.
4. Offer three or more endings (`storyroom.py show` prints the tables with sources) and say what no source confirms.
Write in your own words; never copy passages from the pages.

## A fight
- **Two ideas, not two power levels.** Each figure has four or more powers with a limit, a weakness and a temper. The weakness of the one is what the other finds.
- **Clash**: at least three pairs of powers, who holds and why, before any choreography.
- **Endings**: three or more, the user picks one. If the outcome is clear, the tension comes from how: slowed down, surprised, cornered, bored.
- **Beats**: six to ten turns. The lead changes at least twice, nobody uses the same move twice in a row, each figure shows three or more moves, the deciding move comes in the last third and is prepared earlier.
- **No words on the screen during a fight.** Attack names slammed over the picture look cheesy; blows, faces and sound tell it. `text.attack` and `text.facts` only if the user asks (`"shouts": true`); `storyroom.py film` refuses them otherwise.
- **Somebody simply loses.** The last blow lands, comes from the winner, and the loser is seen beaten: on the ground, tries to get up, cannot. Hold that for a moment. No gimmick in place of the defeat (the picture folding shut, a prop or a card filling the frame, a joke). `finish: { blow, down }` in `fight.json` is checked.
- Cut to a face between two wide pictures. One silent beat before the deciding move.
- Mark each shot in `plan.js` with `beat: 'b3'`; `storyroom.py film` compares the film with the beats.
- Stylized force only: dust, water, broken ground. No gore, no sexualized figures.

## A story
- The main figure **wants** something, **needs** something else, and has a flaw that stands between the two. At the end somebody is different.
- Scenes are joined by **but** or **therefore**. "And then" is a list. Every scene goes from one state to another; if nothing changes, cut it.
- Plant early what decides later (`plants`, `pays`). The lowest point lies between 50 and 85 % of the film. Tension also lets go once.
- One scene tells itself without a word. Speech fills at most four fifths of a scene.
- The last picture answers the first one.
- Length: 45 s needs four scenes, 120 s six, longer films nine or more. For more than three minutes write episodes, each with its own turn.

## A fight is one motion, not one pose per shot
The first version of the example film was rejected: every shot showed one pose and one attack name, like slides, and the figures stood still for 87 % of the fight. What works:

1. **Write the whole fight in its own time first**, 0 to the end, as two `CM.anime.move(who, keys, { ground, s, path, warp })`. A new key every 0.2 to 0.4 s: wind up, strike, whiff, duck, answer. Every blow has a cause and a result: who is hit flies, lands, gets up angrier. Then place the shots: they only look at the same motion from different places, so a cut never resets a body.
   Key: `{ t, p: 'swing', v: 8, x: -120, xv: 1, up, turn, expr, squash, jump: [height, s], spin: [degrees, s] }`. Wind up at v 4 to 5, 0.25 s before the blow; the strike itself at v 7.5 to 8.5, 0.12 s before it. A thrown body gets a slow `xv` (about 1). `spin` ends on a multiple of 360, or the figure stays crooked.
2. **Extremes to move through**: `ready duck dodge block swingUp swing swingLow uppercut kickHigh knee hitHead hitBody tuck surf throwBack throwOut`, or your own `{ ...pose.swing(), lean: 58 }`.
3. **Hit-stop**: `CM.anime.stop(filmTime, stops)` freezes the action for 0.05 to 0.13 s at each blow, `CM.anime.film` gives the way back. Never longer.
4. **Camera**: a shot's `cam` may be a function of time. Follow the pair with `CM.anime.follow` (0.05 to 0.14 s late), cut every 0.5 to 1.3 s between wide, pair, one figure in flight. Heads stay in the picture.
5. **Draw** with `fx.mover` (shadow, after-images, cloth that lags) and `fx.swoosh` (the arc of a fist, a foot, a weapon; `M.at(t, 'haN')`).
6. **Distance**: hips 250 to 320 px apart at a blow (at s 0.62), or the figures melt into each other.
7. **Look at strips of 8 pictures a second**, not at one frame per shot. `critique.py` measures the limbs: more than 25 % standing still, or 0.5 s without a moving limb, must be fixed.

**Sound of a fight**: `hit hitbig swing quake land chainrun chaindrop chainpull surge fall` (dull, short, with a room). One sound per event; do not stack `boom`, `sub`, `burst` and `debris` on every blow. `scripts/score.py` writes drums and low strings around the blows (`anime/score.json`), stops them for the big ones and goes quiet before the turn; put its WAV into `sound.json` as music. Synthesised sound has limits: offer the user real recordings (with their OK for the download).

## Building blocks for both
- **Own parts**: `attach: { back, body, neck, head, face, front, gripN, gripF, armN, armF, legN, legF }` in the character sheet or in a pose, each `(g, K) => ...`; `body: { sh, torso, thigh, ... }` changes proportions. A prop that spans two hands is drawn by the scene.
- `eyewear: { kind: 'glasses' | 'shades' | 'patch' | 'blindfold', color, round }`; hands `sign flick none`; poses `pockets sign palm lunge crossed hang knocked kneel`; `CM.anime.gear`: `chain blade staff claws saw`.
- `fx`: `barrier` (a blow is stopped in mid-air), `fuse` (two forces become a third), `beam`, `domain` (another world swallows this one), `shatter` (the picture breaks), `splash`.
- `text.versus` (split screen, two names), `text.facts` (a rule of the fight beside a frozen figure).
- More cues: `chain winch saw cord shatter domain splash`.
