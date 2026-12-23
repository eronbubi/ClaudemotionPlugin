---
description: Start a new Claudemotion video (asks the questions first, picks a fresh concept, then plans on the beat grid)
argument-hint: [what the video is about]
---

Start a new Claudemotion video using the `claudemotion` skill. The user's idea: $ARGUMENTS

This command means 2D motion graphics: no 3D models, no tilted fake 3D, and the full effort of a film. Do not ask whether it should be 3D; if the request itself says 3D, continue with `references/workflow-3d.md` as `/claudemotion:3d` does.

1. Setup check, `init_project.py`, which opens `brief.json`.
2. Ask with AskUserQuestion in two to three rounds (`references/questions.md`) and record every answer with `scripts/brief.py set`. Always asked, unless the request already says it: format and length, **the style as a question of its own**, footage (none, researched free clips, own clips, both; if there is any, its look), music and voice, the exact words, the ending. For researched clips follow `references/clips.md`.
3. Read `references/ambition.md` and `references/structures.md`, run `scripts/history.py show`, and offer two or three contrasting concepts, each with its signature shot, that repeat nothing from the last two videos.
4. Analyze the song, set the direction (`brief.py direct`), show the plan as a table, and write no page code before the user has agreed to it (`brief.py plan`).
5. Three style frames, the signature shot first, every shot by hand, at least two critique rounds in which the three weakest shots are rebuilt.

"ultra-max" in the request adds `references/ultra-max.md`, "auto-style" adds `references/auto-style.md`. `references/ambition.md` and `references/quality.md` apply to every video: a signature shot, three style frames, at least two critique rounds. `scripts/brief.py` keeps the open questions and the rounds, and `finish.py` does not render before it is satisfied.
