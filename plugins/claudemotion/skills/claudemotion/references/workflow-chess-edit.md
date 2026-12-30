# Chess edits

A whole game as a music edit: 9:16, seen from above, every move on the beat, every move with a status. Calm moves run over the part of the song before its drop. A special move starts the drop. When the game goes quiet again, the music jumps back to a calm part, on the beat, and builds up to the next one.

This is not the commentary video of `workflow-chess.md`. No engine, no win chances, no sentences.

## Steps

1. **Folder**: `init_project.py . --format chess-edit` copies `chess-edit.html` as `video.html` and the engine. The game goes to `chess/game.pgn`.
2. **Song**: an Edit Aura package is unpacked into `aura/` (`beats.json`, the song as WAV); its arrows and notes tell where the music starts and where it drops. A plain song goes through `analyze.py`. Write down two ranges in beats: `calm` (before the drop) and `drop`.
3. **Rate**: `chess_edit.py rate --pgn chess/game.pgn` looks a few plies ahead and proposes a label for every move. It sees hung pieces, forks and mates, not plans. Go through the list yourself and put your decisions into `plan.json` under `rating`.
4. **Show the list and wait for the yes**: the label of every move, the five to seven moves that get a drop, and the pictures. The user often has their own view of a move ("the queen coming out is brilliant"). Theirs wins; say once when it differs from the usual meaning.
5. **Plan**: `chess/plan.json`, format in the head of `chess_edit.py`. Then `chess_edit.py build` writes `chess/edit.js` and `chess/bed.wav`, and stops if a move is missing or out of order.
6. **Look**: frames at every hit, at the picture before it, in the slow flight (about ten frames), and at the ending. Then `critique.py --mode long --w 1080 --h 1920 --gl gpu`.
7. **Render**: `finish.py --page video.html --mode long --w 1080 --h 1920 --name <Name> --bed chess/bed.wav` does it all: the page blurs itself on the graphics card (about 15 minutes for 85 seconds), then sounds, mix, small copy and check.

## Labels

Every move has one: a badge at the piece and the word at the bottom, in the same colour.

| Label | Sign | Give it when |
|---|---|---|
| Brilliant | `!!` | a good sacrifice, or the move the user calls brilliant |
| Great | `!` | the only good move, or the one that turns the game |
| Best, Excellent, Good | star, thumb, check | the strongest move, nearly as strong, fine |
| Book | open book | known opening moves |
| Tricky | `!?` | a playable move that sets the opponent a hard task |
| Inaccuracy, Mistake | `?!`, `?` | gives away a little, gives away something |
| Miss | x | a win or a free piece was there and was not taken |
| Blunder | `??` | loses a piece, the game, or a won game |

The badges are drawn by the kit with the usual annotation signs. Never copy the icon files of a chess site, and never call the labels "chess.com ratings".

## The rhythm

- Moves sit on beats: calm parts one move every one or two beats, drops one per beat, half beats for quick exchanges.
- The first move of a drop flies slowly for about one and a half beats, turning, with the light on it, while the music is almost gone. It lands on the drop. Half a beat of silence comes before the hit.
- Before the big moves a **hush**: the song sinks and one picture tells why the move matters.
- Give a fork, a missed mate or a hanging queen its picture. Explain with arrows and light, not with text.
- The end belongs to the result. Give the last part no moves (the tail of the song, eight beats) and leave at least eight beats between the last move and that part, with `collapse` on it: the board falls away until one king is left. A beaten king tips over, a stalemated one has nowhere to go; then the score.

## Pictures

Every drop looks different; no effect twice in one film.

| `fx` of a part | What happens |
|---|---|
| `liquid` | the picture melts and settles, new colours on every beat |
| `roll` | the camera rolls a quarter turn with every capture |
| `freeze` | the frame stands with `!!`, two beats later it turns out to be `??` and breaks like glass |
| `slices` | negative black and white, cut into strips on the half beat |
| `domino` | the squares flip in a wave from the new queen, and back |
| `collapse` | the board falls away until one square is left (stalemate, mate) |

| hush name | What it shows |
|---|---|
| `fire` | a queen stands on a dark reflecting floor, flames behind it |
| `shadow` | a pawn whose shadow grows into a queen |
| `lift`, `beams`, `low` | spotlights and arrows on the board: a fork, a free piece, a rook on its rank |
| `mates` | every mate that was there, one arrow per beat, and then the move that was played |

`lift`, `beams` and `low` name squares of the first game they were made for: rewrite them for yours. Captured pieces are knocked off the board in calm parts and break apart in drops. No sparks, no glowing dots.

Invent at least two pictures for the game at hand and register them in the page, before `window.seek` is used:

```js
F.fx.flood = (s, u, part) => { s.cam.w = 4; s.post.warp = 0.6 * Math.exp(-u * 3); };          // u: beats since the drop
F.hush.pin = (s, u, length, part) => { s.light *= 0.1; s.spots.push({ x: 0.5, y: 2.5, i: 90, a: 0.1 }); s.arrows.push({ a: 'b5', b: 'e8', p: F.c01(u * 2), col: '#7A62F0', w: 0.16 }); };
```

`s` holds the camera (`x y w r tilt`, w = visible width in squares), `light`, `spots`, `arrows`, `pal` (colours of the squares), `pieceTint`, `tile(x, y, t)` (pose of single squares), `hero` (one figure on the dark stage) and `post` (`warp zoomb ca inv slice shat grey white fade vig low`). Before colours change hard, the kit already cuts the film blur at the start of a part.

## Checked by

- `chess_edit.py build`: all moves there, legal and in order.
- The final position on screen against the PGN, and the result.
- The status word is readable for at least 0.3 s at every move.
- `critique.py` calls a lonely king on a black stage an empty frame. That can be a decision; then say so.
