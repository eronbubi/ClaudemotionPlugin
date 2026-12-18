---
description: Turn a chess game (PGN) into a video - every move rated by Stockfish, badges, trails, win chances and commentary
argument-hint: [PGN text or path to a .pgn file]
---

Make a Claudemotion chess video with the `claudemotion` skill. The game: $ARGUMENTS

Follow `references/workflow-chess.md`: check Stockfish with `scripts/chess_game.py engines` (17 or newer; recommend an update for older versions, install the newest only after asking when none is found), then ask with AskUserQuestion who plays White and who plays Black, the colour of each player's pieces, the format (16:9 or 9:16) and the music. Set the folder up with `init_project.py . --format chess` if it has no claudemotion.json, save the PGN as `chess/game.pgn`, analyse it, write a comment for every move into `chess/game.json`, finalize, review frames at the key moves, render, mix, mux, deliver, and ask the YouTube publish questions.

Ask in two to three rounds as `references/questions.md` describes, skipping what is already known. "ultra-max" in the request adds `references/ultra-max.md`, "auto-style" adds `references/auto-style.md`. The bar in `references/quality.md` always applies; `scripts/critique.py` runs before the full render.
