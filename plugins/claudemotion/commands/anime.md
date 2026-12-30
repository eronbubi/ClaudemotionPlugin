---
description: Anime - original 2D anime as code - characters with expressions and lip sync, painted backgrounds, fights with a checked dossier, full stories, subtitles; or your own drawings brought to life
argument-hint: [fight | story | who would win A vs B | dialogue | mood] [idea or images]
---

Make an anime video with the `claudemotion` skill. The user's request: $ARGUMENTS

Follow `references/workflow-anime.md`. For a fight, a full story or a "who would win" question also read `references/anime-fights-stories.md` first.

1. Run the setup check.
2. Ask what is still open (AskUserQuestion, two rounds): the kind (fight, full story, dialogue, mood) and the idea, length and format, the voice (asked every time: Japanese with subtitles, English, German or no voice), figures as code or from the user's own images, world, music and ending. Only original characters: if the user names known ones, say so once, answer who would win with sources (`storyroom.py verdict`) and offer an original fight or story. Downloads need the user's OK.
3. Show the storyboard as a table and wait for the OK.
4. `init_project.py . --format anime` (`anime-fight` or `anime-story` for those two: fill `anime/fight.json` or `anime/story.json`, `storyroom.py check`, show the tables of `storyroom.py show`, let the user choose the ending; a fight has no attack names on the screen and ends with a plain defeat), then write a new cast, new scenes and a new plan (never the example film again). Look at a character sheet before anything else.
5. Speak the lines with `anime.py voice`, listen with `anime.py check`, prepare the user's images with `anime.py layers`, build the bed with `anime.py bed`.
6. Look at frames of every shot and every hit, run `critique.py`, then `finish.py` (24 fps, no blur, automatic for anime pages).
7. Deliver to Downloads, record the video with `history.py add`, and ask the YouTube publish questions.

"ultra-max" in the request adds `references/ultra-max.md`. `references/ambition.md` and `references/quality.md` apply to every video: a signature shot, three style frames, at least two critique rounds. `scripts/brief.py` keeps the open questions and the rounds, and `finish.py` does not render before it is satisfied.
