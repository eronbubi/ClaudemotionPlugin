<p align="center">
  <img src="docs/assets/banner.png" alt="Claudemotion - motion-graphics videos as code" width="100%">
</p>

<p align="center">
  <a href="#-quickstart"><img alt="Claude Code plugin" src="https://img.shields.io/badge/Claude%20Code-plugin-D97757?style=for-the-badge"></a>
  <img alt="60 fps" src="https://img.shields.io/badge/60%20fps-motion%20blur-111111?style=for-the-badge">
  <img alt="4 styles" src="https://img.shields.io/badge/styles-4-2E9B5B?style=for-the-badge">
  <img alt="Formats" src="https://img.shields.io/badge/1%3A1%20loop%20%C2%B7%2016%3A9%20%C2%B7%20edit-formats-7C6CFF?style=for-the-badge">
</p>

<p align="center">
  <b>Tell Claude what the video is about. Get a Dribbble-level motion video back.</b><br>
  One morphing shape · closed-form springs · a cursor that really clicks · UI sounds on the beat · rendered to MP4
</p>

<p align="center">
  <a href="#-see-it-move">Gallery</a> ·
  <a href="#-quickstart">Quickstart</a> ·
  <a href="#-how-it-works">How it works</a> ·
  <a href="#-styles">Styles</a> ·
  <a href="#-commands">Commands</a> ·
  <a href="#-faq">FAQ</a>
</p>

---

## 🎬 See it move

Same page, same timeline - completely different looks. Switch with one parameter.

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/assets/style-standard.gif" alt="standard style" width="100%"><br><b>standard</b><br><sub>Dribbble-level UI motion · warm gray · calm springs</sub></td>
    <td align="center" width="50%"><img src="docs/assets/style-drawn.gif" alt="drawn style" width="100%"><br><b>drawn</b><br><sub>colored pencil on paper · boiling outlines · 24 fps feel</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/style-glass.gif" alt="glass style" width="100%"><br><b>glass</b><br><sub>frosted panels over drifting light · soft and calm</sub></td>
    <td align="center"><img src="docs/assets/style-funny.gif" alt="funny style" width="100%"><br><b>funny</b><br><sub>squash & stretch · googly eyes · confetti · jokes</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/style-pixel.gif" alt="pixel style" width="100%"><br><b>pixel</b><br><sub>real 8-bit pixels on one grid · dithering · sprites · 6 palettes</sub></td>
    <td align="center"><img src="docs/assets/style-paper.gif" alt="paper style" width="100%"><br><b>paper</b><br><sub>editorial cut paper · serif · cards that unfold</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/style-terminal.gif" alt="terminal style" width="100%"><br><b>terminal</b><br><sub>CRT glow · scanlines · printed row by row</sub></td>
    <td align="center"><img src="docs/assets/style-neon.gif" alt="neon style" width="100%"><br><b>neon</b><br><sub>glowing tubes that flicker on</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/style-blueprint.gif" alt="blueprint style" width="100%"><br><b>blueprint</b><br><sub>a technical drawing that measures itself while it morphs</sub></td>
    <td align="center"><img src="docs/assets/style-ascii.gif" alt="ascii style" width="100%"><br><b>ascii</b><br><sub>two colors, 70 characters · pictures and 3D printed as text</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/style-science.gif" alt="Super Science edit style" width="100%"><br><b>science · edit</b><br><sub>changes on your Edit Aura arrows: glides, white dips, a lens · glowing science on black</sub></td>
    <td align="center"><img src="docs/assets/style-science-serious.gif" alt="Super Science serious style" width="100%"><br><b>science · serious</b><br><sub>long-form explainer · voice or subtitles</sub></td>
  </tr>
</table>

### Long format, 16:9

For explainers, launches and walkthroughs: 1920×1080 at 60 fps, scenes timed in seconds, beat sync optional.

<p align="center"><img src="docs/assets/long-format.gif" alt="long format 16:9" width="100%"></p>

<sub>GIFs are downscaled previews. Real renders are 1440×1440 or 1920×1080 MP4 at 60 fps with motion blur and sound.</sub>

### 🔎 Researched clips

Say yes to clips and Claude looks for free footage itself: Wikimedia Commons and NASA without any key, Pexels and Pixabay with a free one. It previews the candidates, shows you the choice with licenses, fetches only the seconds it needs, and builds them in - in the look of the style or in their original colors. Required credits are written for you.

<p align="center"><img src="docs/assets/clips-looks.jpg" alt="one clip in nine looks" width="100%"></p>

<sub>Footage: "Alaskan Way Viaduct timelapse" by jonknee, <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>, <a href="https://commons.wikimedia.org/wiki/File:Alaskan_Way_Viaduct_timelapse.webm">Wikimedia Commons</a>, edited.</sub>

### ✂️ Edit mode: your footage, finished as code

Bring your own clips - talking head, product demo, screen recording, B-roll - and Claude cuts them and lays motion graphics on top:

- **Cut** - trims, jump cuts, speed ramps (`speed: [1, 2.5]`), slow motion, freeze frames
- **Move** - punch-ins and Ken Burns (`zoom`, `focus`), whip pans, wipes, circle reveals, dips, cross-fades
- **Graphics** - titles, lower thirds, callouts, counters, end cards, word-by-word captions from a local transcript
- **Sound** - the clips' own sound follows the cut exactly, plus voice-over and music that ducks under speech

```text
/claudemotion:edit talk.mp4 broll.mp4 a 45 s product clip with captions and a lower third
```

Clips are unpacked once into frames (`footage.py`), so every frame of the edit is still a pure function of time and renders frame-accurately.

### ♟️ Chess games as videos

Paste a game in PGN and Claude turns it into a video: every move rated by Stockfish 17 or newer, a quality badge (brilliant, great, best, good, inaccuracy, mistake, blunder ...) with the move's trail in the same colour, win chances after every move, the players' names, each side's pieces in their own colour, and a sentence of commentary per move. Blunders flash by in a second, brilliant moves get five.

```text
/claudemotion:chess 1. e4 c6 2. d4 d5 3. Nc3 dxe4 ...
```

### 🔥 Chess edits

The same PGN as a hard music edit in 9:16. Every move lands on a beat and carries its status (Brilliant, Tricky, Best, Book, Miss, Blunder ...). Calm moves run over the quiet part of your song; a special move flies in slow motion and lands on the drop; when the game goes quiet, the music goes back too. Every drop has its own picture: the board melts, rolls, freezes and breaks, flips square by square or falls away. No Stockfish needed: Claude rates the moves and shows you the list first.

```text
/claudemotion:chess-edit game.pgn song.zip
```

### 📺 Straight to YouTube

When a video is done, Claude asks three things - visibility (public, unlisted, private or **no**), title and description - and then publishes it through YouTube Studio in the app's built-in browser. You sign in yourself and drag the file into the upload dialog; Claude fills in the details, walks through the checks, stops if YouTube reports a claim, and hands you the link. Nothing goes live without your answers.

---

## ⚡ Quickstart

```bash
# 1. install
claude plugin marketplace add eronbubi/ClaudemotionPlugin
claude plugin install claudemotion@claudemotion-local
```

Then, in a new Claude Code session inside an empty folder:

```text
/claudemotion:setup                 # checks your tools, sets the folder up as a video project
/claudemotion:new launch video for my app
```

Claude asks before it builds anything - format, style, content, colors, song, length, end card - shows you the plan on the beat grid, and only then animates and renders. The finished MP4 lands in your **Downloads** folder.

> 💡 You can also just say *"make a promo video for …"* - the skill picks it up on its own.

---

## 🧠 How it works

```mermaid
flowchart LR
    A[💬 Your idea] --> B[❓ Questions<br/>format · style · song]
    B --> C[🎵 Beat analysis<br/>numpy]
    C --> D[🗺️ Plan on the<br/>beat grid]
    D --> E[🧩 Page<br/>pure seek t]
    E --> F[🖼️ Contact sheets<br/>review every beat]
    F --> G[🎞️ Playwright render<br/>60 fps × 4 subframes]
    G --> H[🔊 UI sounds<br/>placed by measured peaks]
    H --> I[📦 MP4 in Downloads]
```

Every video is a web page where **every pixel is a pure function of time**. No CSS transitions, no timers, no state between frames - so any frame can be rendered in any order, by four workers at once, and the loop closes perfectly.

### What makes it look expensive

| | |
|---|---|
| 🌀 **One shape, never cut** | Every state is the same element morphing size, radius and color while its content swaps with its own enter and exit timing. |
| 🧮 **Closed-form springs** | A value that changes target ten times is the sum of ten spring step responses - still a pure function of time. |
| ↔️ **Two-spring edges** | Tab indicators and toggle knobs stretch: the leading edge rides a stiffer spring than the trailing one. |
| 🖱️ **A cursor that really clicks** | Mouse-down 70 ms before the beat, up on the beat. Drags are direct manipulation with rubber-banding. |
| 🎥 **Camera** | Zooms so every state fills the frame, kicks on impacts. |
| 💨 **Real motion blur** | 4 subframes per frame with a 180° shutter, blended by ffmpeg `tmix`. |
| 🥁 **Sound on the beat** | Beat grid from spectral flux, verified against measured transients; every UI sound is placed by its own peak. |
| 🔁 **Perfect loops** | Frame 0 equals frame T - pixel diff 0, cursor position and speed included. Checked automatically. |

### 🎲 Never the same video twice

Every video gets its own concept: Claude picks an **archetype**, an **opener**, a **camera language** and an **ending**, checks what the last videos used, and offers you 2-3 contrasting concepts before it plans anything.

| Archetypes | Openers | Camera |
|---|---|---|
| walkthrough · problem → solution · kinetic type · countdown · data story · montage · zoom-through · character · versus · teaser / reveal · tutorial · quote | cold open on the result · bold statement · question · number slam · problem state · mystery · logo build · mid-action · sound-led · notification · zoom-out · cursor click | zoom-to-fit · push-in · pan along a strip · whip pan · locked-off · zoom-through · parallax · tilt & shake |

A small history (`~/.claudemotion/history.json`) remembers the last videos, so the same opener or story shape never comes twice in a row.

---

## 🎨 Styles

| Style | Looks like | Moves like | Font | Signature sounds |
|---|---|---|---|---|
| **standard** | warm-gray canvas, white cards, black ink, one accent | tiny overshoot at most, 5 px blur swaps | Geist | click · toggle · whoosh |
| **drawn** | colored pencil on paper, hatching, wobbly outlines that boil | animated on ones at 24 fps, little jumps | Gaegu | scribble · pop |
| **glass** | frosted glass over drifting violet, cyan and pink light | critically damped, soft 10 px blur swaps | Geist | chime |
| **funny** | loud colors, chunky outlines, hard shadows, polka dots | bouncy, squash & stretch, screen shake, confetti | Baloo 2 | boing · slide whistle |
| **pixel** | 8-bit, one pixel grid for everything, dithered sky, hard shadows | 30 steps a second, dithered swaps, shake by whole pixels | own 5×7 font | bit-crushed clicks and hits |
| **paper** | cut paper with grain, deep green, soft contact shadows | calm, content unfolds like a card | Newsreader | paper · swish · scribble |
| **terminal** | phosphor glow, scanlines, square windows | no overshoot, printed row by row | JetBrains Mono | key · type · glitch |
| **neon** | light tubes over a dark grid | tubes stutter on with every state | Outfit | glitch · impact · shimmer |
| **blueprint** | drafting grid, thin lines, hatching, live dimensions | precise, plotted from left to right | IBM Plex Mono | scribble · detent · tap |
| **ascii** | ASCII art in two terminal colors, 70 characters | 30 steps a second, characters spin into place | JetBrains Mono | key · type · glitch |
| **liquidglass** | real refracting glass over flowing silk, three palettes | calm springs, pieces melt together like drops | Inter | glasstap · lens · air |
| **science** | glowing science diagrams on pure black, color only for meaning | camera glides, dips to white, a magnifying lens, pull-backs | Geist + Silkscreen | snap · swish · slam · impact |
| **anime** | painted cels, plum ink, two flat tones, halftone dots | held on twos at 24 fps, wind-up, snap, impact frames | M PLUS Rounded 1c + Dela Gothic One | punch · slash · gust |

pixel, paper, terminal, neon, blueprint, ascii and anime come with several palettes (`?palette=gameboy`, `?palette=amber` …).

Pages use CSS variables (`--ink`, `--accent`, `--surface` …), so one page renders in every style. Adding your own style is one file.

## 📐 Formats

| | Short | Long | Edit |
|---|---|---|---|
| Size | 1440 × 1440 | 1920 × 1080 (16:9) | 1920 × 1080 or 1080 × 1920 |
| Source | pure code | pure code | your clips + code |
| Timing | beats of your song | seconds - beat sync optional | the cut, the speech or the beat |
| Ending | seamless loop | end card + music fade-out | end card + music fade-out |
| Typical length | 8 - 30 s | 30 s - several minutes | 15 s - several minutes |
| Frame rate | 60 fps | 60 fps | 60 fps |

## 🧰 Commands

| Command | What it does |
|---|---|
| `/claudemotion:setup [style] [short\|long\|edit]` | Checks Python, numpy, Pillow, Playwright/Chromium and ffmpeg; creates `claudemotion.json`, `engine/`, `audio/`, `out/` and a demo page. |
| `/claudemotion:new <idea>` | Starts a video: questions → song analysis → plan → build → review → render → MP4. |
| `/claudemotion:edit <clips> <idea>` | Cuts your own footage and finishes it with motion graphics, captions and sound. |
| `/claudemotion:chess <PGN>` | Turns a chess game into a video: Stockfish ratings, badges, trails, win chances, commentary. |
| `/claudemotion:chess-edit <PGN> <song>` | Turns a chess game into a 9:16 music edit: a status on every move, drops on the special ones, a different picture for each. |
| `/claudemotion:publish [video]` | Publishes a finished video on YouTube through YouTube Studio in the built-in browser - after asking visibility, title and description. |
| `/claudemotion:science [edit <package> \| serious] [topic]` | Super Science: an Edit Aura package becomes a 9:16 beat edit of glowing science scenes, invented new for every topic; or a long 16:9 explainer with a Qwen3-TTS voice or subtitles. |
| `/claudemotion:anime [fight \| story \| who would win \| dialogue \| mood] [idea]` | Original 2D anime: fights planned as a dossier, full stories, researched "who would win" answers, characters drawn as code with expressions and lip sync, painted backgrounds, fights, Japanese, English or German voices with subtitles; or your own drawings as moving layers. |
| `/claudemotion:ultra-max [any request]` | Any video one league higher: creative direction, style frames, hand-built shots, film sound, critique rounds, film blur. |
| `/claudemotion:auto-style [idea]` | Claude chooses the looks and the moments they change; one video, several styles, twelve transitions. |
| `/claudemotion:styles [name]` | Shows the thirteen styles or sets the project's default. |

Folders with a `claudemotion.json` load the video-session rules automatically at session start.

<details>
<summary><b>📜 The reference brief this was built from</b></summary>

<br>

> **Direction** - Dribbble-level UI motion. One shape, never cut: every state is the same element morphing its size, radius and color while its content swaps with a short blur. A cursor drives every change with real clicks and drags. Springs everywhere, a tiny overshoot at most. The camera zooms so each state fills the frame. The last frame is the first frame, so it loops.
>
> **Banned** - bouncy easing, particle bursts, glows, gradients on UI chrome, mismatched icon strokes, dead time, anything that looks like a template.
>
> **Build** - one HTML file, every style computed inside `seek(t)`; springs as closed-form step responses; two-spring edges; direct-manipulation drags; numpy beat grid; Playwright with 4 subframes and ffmpeg `tmix` at 60 fps; one frame per beat reviewed before the full render.

Full text: [`references/example-prompt.md`](plugins/claudemotion/skills/claudemotion/references/example-prompt.md). (The *funny* style deliberately breaks the "banned" list - that's the joke.)

</details>

---

## 🗂️ Under the hood

```text
plugins/claudemotion/
├── commands/                 /claudemotion:setup · :new · :edit · :chess · :chess-edit · :science · :anime · :ultra-max · :auto-style · :publish · :styles
├── hooks/                    session-start: loads the rules in video folders
└── skills/claudemotion/
    ├── SKILL.md              the workflow Claude follows
    ├── references/           structures (archetypes, openers, camera), short & long workflows, styles, audio, gotchas
    ├── templates/
    │   ├── engine/engine.js  springs, tracks, morph, camera, cursor, presence
    │   ├── engine/edit.js    edit mode: cut list, footage player, transitions, captions
    │   ├── engine/chess.js   chess board, move trails, quality badges, win chances
    │   ├── clips.html        researched clips inside motion graphics
    │   ├── engine/pixelkit.js  pixel font, sprites, dithering, pixel swarm
    │   ├── engine/asciikit.js  ASCII art: words, pictures, 3D solids, landscapes
    │   ├── engine/glasskit.js   real glass in WebGL2 (Liquid Glass)
    │   ├── engine/filmkit.js    springs, camera rigs, type with weight
    │   ├── engine/director.js   several styles in one video, twelve transitions
    │   ├── engine/sciencekit.js  Super Science: scene library, camera glides, white dips, lens, pull-backs
    │   ├── engine/animekit.js · animeworld.js · animestage.js  anime: figures, backgrounds, effects, player
    │   ├── anime.html        anime page, example film in anime-examples/
    │   ├── science.html      Super Science page (edit and serious)
    │   ├── engine/styles/    liquidglass · standard · drawn · glass · funny · pixel · paper · terminal · neon · blueprint · ascii · science · anime
    │   ├── demo.html         a complete example page
    │   └── edit.html         an example edit page
    └── scripts/
        ├── check_env.py      tool check with exact fix commands
        ├── analyze.py        beat grid, song structure, energy map
        ├── render.py         contact sheets, loop check, full render
        ├── sounds.py         16 synthesised UI sounds - no downloads
        ├── mix.py            song + sounds, grid verified against transients
        ├── footage.py        clips → frames + sound for edit mode
        ├── transcribe.py     word timestamps for captions (optional)
        ├── edit_audio.py     sound that follows the cut, voice-over, ducked music
        ├── critique.py       finds text that is too small, cut off or covered, empty frames, dead time, flashes
        ├── finish.py         render, sound, mix, mux, small copy and check in one command (--ultra: film blur)
        ├── autostyle.py      moments for style changes, a check and a report
        ├── science.py        Super Science plans: Edit Aura package → shots, script → shots, voice
        ├── storyroom.py      fights, stories and verdicts as checked files
        ├── anime.py          voices with lip sync, own drawings as layers, ambience and music bed
        ├── chess_game.py     finds Stockfish, rates every move of a PGN
        ├── chess_edit.py     labels without an engine, moves on the beat, the song rearranged
        ├── mux.py            picture + sound → final MP4
        └── history.py        remembers past concepts so the next video is different
```

## ✅ Requirements

- [Claude Code](https://claude.com/claude-code)
- Python 3.9+ with `numpy`, `pillow`, `playwright` → `pip install numpy pillow playwright` and `python -m playwright install chromium`
- ffmpeg with libx264 on your PATH (Windows: `winget install Gyan.FFmpeg`)
- Node.js (for the session hook) and internet access for Google Fonts while rendering
- Optional, for captions in edit mode: `pip install faster-whisper`
- Optional, for chess videos: `pip install chess` and Stockfish 17 or newer (`winget install Stockfish.Stockfish` or `npm install -g stockfish`)

`/claudemotion:setup` checks all of this and prints the exact fix for anything missing.

## ❓ FAQ

<details>
<summary><b>How long does a render take?</b></summary>
About 11 finished frames per second with 4 workers: a 30 s loop takes about 3 minutes, one minute of 16:9 about 5.5 minutes. Drafts with <code>--fps 30 --sub 2</code> are about 4× faster.
</details>

<details>
<summary><b>Can I use my own song?</b></summary>
Yes - any audio file, even the sound of a screen recording. Claude analyzes the tempo and structure and starts on a downbeat. Royalty-free tracks are safest for publishing; commercial songs may get claimed or muted on social platforms.
</details>

<details>
<summary><b>Does it invent content?</b></summary>
No facts are made up silently: Claude asks for names, numbers and the end card, and lists every placeholder it had to invent in its final report.
</details>

<details>
<summary><b>Why do very fast moves show faint copies?</b></summary>
That's the 4-subframe motion blur. 8 subframes halve the effect at double render time.
</details>

---

<p align="center">
  <sub>Built with Claude Code · rendered frame by frame · every pixel a function of time</sub>
</p>
