---
description: Super Science - simple ideas drawn as glowing science on black. Edit style from an Edit Aura package (cuts on your arrows, 9:16) or serious style (long form 16:9, voice or text)
argument-hint: [edit [path to .aura.zip] | serious] [topic]
---

Make a Super Science video with the `claudemotion` skill. The user's request: $ARGUMENTS

Follow `references/workflow-science.md`.

1. Run the setup check.
2. Pick the mode: **edit** when the user brings an Edit Aura package (`*.aura.zip`, or says "edit", "Aura", "Pfeile"), **serious** for a long explainer. If it is unclear, ask.
3. Ask only what is still open (AskUserQuestion): the topic, the part of the song or the length, the format, and for serious style: voice (Qwen3-TTS) or text only, language, music. Downloading music needs the user's OK.
4. Edit: `science.py aura` writes the plan from the arrows and prints the chapters. Invent one picture per chapter for this topic and write it as a scene in `science/scenes.js` (never the same picture twice, never a copy of an earlier video); then direct the plan (labels, captions, floaters). Serious: write `science/script.json`, show it, speak it with `science.py voice` if a voice was chosen, then `science.py serious`.
5. Review frames around the drop and the transitions, render with `--sub 1`, mix and mux as the workflow shows, deliver to Downloads, record the video with `history.py add`, and ask the YouTube publish questions.

Ask in two to three rounds as `references/questions.md` describes, skipping what is already known. "ultra-max" in the request adds `references/ultra-max.md`, "auto-style" adds `references/auto-style.md`. `references/ambition.md` and `references/quality.md` apply to every video: a signature shot, three style frames, at least two critique rounds. `scripts/brief.py` keeps the open questions and the rounds, and `finish.py` does not render before it is satisfied.
