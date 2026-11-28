# Chess games as videos

The user pastes a game in PGN (the move notation chess sites export, for example `1. e4 c6 2. d4 d5 ...`, with or without `[White "..."]` headers) or gives a .pgn file. Claudemotion plays the whole game on an animated board: every move rated by Stockfish, a badge for its quality, a trail in the badge's colour, win chances, who is playing, and a sentence or more of commentary per move.

## Steps

1. **Engine check**: `python <skill>/scripts/chess_game.py engines`.
   - Stockfish 17 or newer (native exe, or the npm `stockfish` package run with node): fine.
   - Older: tell the user and recommend updating (`winget upgrade Stockfish.Stockfish` or `npm install -g stockfish`); continue only if they agree to the older one. The corner label then names the real version.
   - None: ask before installing, and install the newest (`winget install Stockfish.Stockfish`, or `npm install -g stockfish` when winget is missing).
   - python-chess missing: ask, then `python -m pip install chess`.
2. **Ask** (AskUserQuestion), every time:
   - who plays White and who plays Black (prefill from the PGN headers, let the user correct the names);
   - the colour of each player's pieces (for example Kasparov purple, Fischer yellow; default white and black);
   - format: 16:9 (board left, commentary right) or 9:16 (board in the middle);
   - music (optional) and anything for the intro or the end.
3. **Analyse**: save the PGN as `chess/game.pgn`, then
   `python <skill>/scripts/chess_game.py analyze --pgn chess/game.pgn --white "<name>" --black "<name>"` (depth 18 by default; about 1 s per move).
4. **Write the commentary**: put the user's choices into `chess/game.json` - `"colors": {"w": "#A855F7", "b": "#FACC15"}` (piece colours), optional `"theme": "light"` (bright interface; default dark), `"tempo": 0.5` (scales every move's time; 0.5 for a long game in half the time), `"board": {"light": "#E9E7E2", "dark": "#A8A39A"}` (square colours; pick them so both piece colours stay visible) - and write a `comment` for every move: one or two short sentences in the user's language for the video (English unless asked otherwise). Base them on the move, its quality, `bestSan` (the engine's choice when the move was not the best), the swing in `winWhite`, checks, captures and mate. Facts about a famous game only if you are sure of them; never invent ratings, dates or quotes. Keep blunder comments short: a blunder stays on screen for 1 s (the previous comment stays visible below the new one).
5. `python <skill>/scripts/chess_game.py finalize` writes `chess/game.js`.
6. **Page**: copy `templates/chess.html` as the page and `templates/engine/chess.js` next to the engine. Change only what the user asked for (intro text, colours of the board squares, layout details).
7. **Review** frames at the brilliant moves, the blunders, castling, promotions, en passant and the final position (`render.py times`), then render, mix (`mix.py` without `--song` gives just the move sounds; with music use `--song` and `--ui-gain 0.6`), mux with `--loudnorm -16`, deliver, and ask the publish questions.

## What the video shows

- **Badges** (own design, standard annotation symbols, never chess.com's icons): Brilliant `!!` cyan, Great `!` blue, Best `★` green, Excellent `+` light green, Good `✓` lime, Book `B` brown, Inaccuracy `?!` yellow, Mistake `?` orange, Blunder `??` red. The move's trail and its two squares take the same colour.
- **Time per move by quality**: blunder 1 s, mistake 1.5 s, book 1.5 s, inaccuracy 2 s, good 2.5 s, excellent 3 s, best 3.5 s, great 4 s, brilliant 5 s. Change them in `CM.CHESS_CLASS` if the user asks.
- **Win chances**: from Stockfish's evaluation after each move (lichess formula), as a bar in the two players' colours.
- **Bottom right**: "Moves rated by Stockfish 17 or newer" when the engine is 17 or newer.

## How moves are rated

The loss in winning chance of the mover against Stockfish's best move: up to 1 (and the best move) best, up to 3 excellent, up to 6 good, up to 12 inaccuracy, up to 22 mistake, above blunder. Brilliant: the best move (loss up to 2) that gives up material - the moved piece can be legally captured and the mover comes out at least two points down (trades such as queen for queen do not count) - while the mover still has at least a 15 % winning chance. Great: the only good move (the second-best loses 15 or more). Book: the first 8 plies when they lose at most 3 (`--book-plies`). The thresholds approximate the usual expected-points scheme; they are not chess.com's exact numbers, so never call the ratings "chess.com ratings".
