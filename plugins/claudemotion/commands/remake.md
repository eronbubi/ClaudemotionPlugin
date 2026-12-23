---
description: Remake a reference video shot by shot with your own product, words and colors
argument-hint: [reference video] [your product and what should change]
---

Remake a reference video with the `claudemotion` skill. The user's reference and brief: $ARGUMENTS

Follow `references/workflow-remake.md`: run the setup check, pick the output format (3D product film, 2D motion graphics or edit mode) and run `init_project.py`, then take the reference apart with `scripts/remake.py analyze <video>` and look at the overview, every shot strip and, for fast moments, `remake.py frames`. Analyze its music for tempo. Write the shot list as a table (time, length, what the reference shows, camera, text, transition, our version, engine) and ask with AskUserQuestion only what is still open (product and look, names and facts for each title, colors, music, shots to drop or add). Copy the reference's timing, shot types, camera moves and composition, never its footage, logos, product design, slogans or music. Build with the matching workflow, then check the result against the reference with `remake.py compare` before the final render.

Ask in two to three rounds as `references/questions.md` describes, skipping what is already known. "ultra-max" in the request adds `references/ultra-max.md`, "auto-style" adds `references/auto-style.md`. `references/ambition.md` and `references/quality.md` apply to every video: a signature shot, three style frames, at least two critique rounds. `scripts/brief.py` keeps the open questions and the rounds, and `finish.py` does not render before it is satisfied.
