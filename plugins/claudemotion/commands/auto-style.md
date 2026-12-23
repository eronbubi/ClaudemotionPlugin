---
description: Auto-style - Claude decides which looks a video uses and at which moment they change, from one look to five, joined by a director page
argument-hint: [what the video is about; can be combined with ultra-max]
---

Make a video with the `claudemotion` skill in which you decide the looks. The user's request: $ARGUMENTS

Follow `references/auto-style.md` on top of the normal workflow of the requested format:

1. `brief.py start --auto-style`, then ask the questions of `references/questions.md`, but not the style question: the style is your decision, and the user does not want to see a style plan first.
2. Decide how many looks, which ones and at which moment, each with a reason that comes from the content. One look is a valid answer. Use `scripts/autostyle.py looks` and, with music, `scripts/autostyle.py moments`.
3. Build one page per look, join them with `templates/director.html` and `director/plan.js`, keep one thread through all of them.
4. `scripts/autostyle.py check` and `scripts/critique.py` must pass before the full render. Review every change of look at five points in time.
5. In the report, show the table of `scripts/autostyle.py report`: time, look, transition, reason.

If "ultra-max" is in the request, also follow `references/ultra-max.md`.
