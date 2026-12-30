# Questions before every video

Asking is the first step of the film and is not optional. In a project folder `brief.json` holds the open questions; a hook refuses page code and `finish.py` refuses the render while one is open.

`python <skill>/scripts/brief.py show` lists what is open. Ask with AskUserQuestion in **two to three rounds**, three or four questions per round. After every round: `brief.py set --file answers.json --from user`.

## Rules
- Skip what the request, the files or the project memory already answer; record it (`--from user` or `--from file`) and say in one line what you took from there. Never ask twice.
- **The style is a question of its own**, never hidden inside the concept options: four looks that fit this content, your recommendation first, the others named in the question text. Only `/auto-style` skips it. A default in `claudemotion.json` is not an answer.
- `/claudemotion:new` means 2D. Do not ask 2D or 3D; 3D comes from `/claudemotion:3d` or the word 3D.
- Every option is concrete and different, with one sentence about what the viewer will see. No filler option. No option that is just less work.
- Round 1 decides what the film is, round 2 how it feels, round 3 the details of the chosen idea. Round 3 uses the answers: ask about this film, not about films.
- Put a small preview (timeline, shot list, text layout) into the option where a picture says more than a sentence.
- "Just do it", "entscheide du", "egal", an interrupted question, or a user who says they are away: take your recommendations, record them with `--from delegated`, list them once, go on. This never applies because you find a question unnecessary.
- Being told to decide is permission to be bold, not to be quick: the bar and the critique rounds stay the same.
- Facts, numbers, names, links and dates are asked or taken from sources, never invented.
- Sending messages, publishing, downloads and purchases always need their own yes.

## Round 1: the film
- **Purpose**: announce, explain, sell, entertain, document. What should someone do afterwards?
- **Audience**: who sees it, where, with sound or without?
- **The one sentence** that must stay. Offer two or three written sentences to choose from.
- **Format and length** (always asked): 16:9, 9:16, 1:1; seconds. Say what the content needs.
- **Must and must not**: what has to be seen (logo, product, number), what must never appear (secret names, competitors, dates, faces).

## Round 2: the feeling
- **Style** (see above), with palettes where the style has them; auto-style is one of the options.
- **Mood and pace**: calm and precious, dry and precise, loud and fast, funny. Connect it to the music.
- **Reference**: a video, brand or film it should feel like (a link, a file, or a few names to choose from).
- **Music and voice**: their file, a free track (the download needs their OK), only designed sound; voice or no voice, and which.
- **Footage**: none, researched free clips, their own, both; if there is any, in the look of the style or in original colors (`clips.md`). For the user's own apps, offer real recordings.

## Round 3: this film
- **Concept**: two or three contrasting ideas, each with its signature shot, opener, turning point and ending (`ambition.md`, `structures.md`, `history.py show`). Each one must be a film you would be proud of; no decoy next to a favorite.
- **Words**: the exact lines on screen, as a choice between two or three versions; language.
- **Ending**: the last picture and what is written on it.
- **Anime** asks for the voice, the figures and the world (`workflow-anime.md`), a fight also for the ending, a full story for what the main figure learns (`anime-fights-stories.md`); **3D** for the product, its finishes and the light (`workflow-3d.md`).

## After the answers
1. `brief.py direct`: object, rule, peak, ban, signature, technique.
2. Show the plan as a table and get the yes, then `brief.py plan --from user` (or `--from delegated`).
3. Build. From here on, ask only when a decision is really the user's.
