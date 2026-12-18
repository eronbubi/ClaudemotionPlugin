---
description: Start a new Claudemotion video (asks the questions first, picks a fresh concept, then plans on the beat grid)
argument-hint: [what the video is about]
---

Start a new Claudemotion video using the `claudemotion` skill. The user's idea: $ARGUMENTS

Follow the skill's workflow exactly: run the setup check, then ask the open questions with AskUserQuestion in two to three rounds (`references/questions.md`: purpose, audience, the one sentence that stays, format including 3D, length, style or auto-style, mood and pace, references, clips, song, concept, exact words, ending). The clips question is always asked: no footage, Claude researches free clips, the user's own clips, or both; if there are clips, also ask whether they take on the look of the style or keep their original colors. For researched clips follow `references/clips.md`. If the user picks 3D (a photoreal product film or 3D motion), continue with `references/workflow-3d.md` as `/claudemotion:3d` does. Read `references/structures.md`, run `scripts/history.py show`, and offer 2-3 contrasting concepts (archetype + opener + camera + ending) that repeat nothing from the last two videos. Then analyze the song and show the state or scene plan on the beat grid or timeline. Write no code before the user has answered and agreed to the plan.

"ultra-max" in the request adds `references/ultra-max.md`, "auto-style" adds `references/auto-style.md`. The bar in `references/quality.md` always applies; `scripts/critique.py` runs before the full render.
