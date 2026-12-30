---
description: Chess Edit - a whole game (PGN) as a hard music edit in 9:16, a status on every move, the beat drops on the special ones
argument-hint: [PGN text or path] [song or Edit Aura package]
---

Make a chess edit with the `claudemotion` skill. The request: $ARGUMENTS

Follow `references/workflow-chess-edit.md`.

1. Run the setup check and `init_project.py . --format chess-edit` if the folder has no claudemotion.json.
2. Save the game as `chess/game.pgn`, unpack the Edit Aura package into `aura/` (or analyze the song), and rate the moves with `chess_edit.py rate`. No Stockfish: Claude decides the label of every move that matters.
3. Show the list: the label of every move, which moves get a drop, and the picture before and on each drop. The user's own view of a move wins. Ask only what is open: the game, the song, wishes for the pictures.
4. Write `chess/plan.json`, run `chess_edit.py build`, and look at frames of every drop, every picture before it and every slow flight.
5. Run `critique.py`, render with film blur on the graphics card, add the sounds, deliver to Downloads, record the video with `history.py add`, and ask the YouTube publish questions.

For a calm video with commentary, win chances and Stockfish ratings use `/claudemotion:chess` instead. "ultra-max" in the request adds `references/ultra-max.md`. `references/ambition.md` and `references/quality.md` apply.
