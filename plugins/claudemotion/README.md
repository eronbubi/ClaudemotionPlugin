# Claudemotion

Motion-graphics videos as code. Claude plans the video with you, builds a web page whose every frame is a pure function of time, renders it with Playwright and ffmpeg (60 fps, motion blur), and mixes the music with synthesised UI sounds placed on the beat.

## Commands

| Command | What it does |
|---|---|
| `/claudemotion:setup [short\|long\|edit\|3d\|anime] [style]` | Checks Python, numpy, Pillow, Playwright/Chromium and ffmpeg, then sets up the current folder as a video project (`claudemotion.json`, `engine/`, `audio/`, `out/`, an empty `video.html` and `brief.json`). |
| `/claudemotion:new <idea>` | Starts a 2D video: asks in two to three rounds (the style as its own question), offers contrasting concepts with a signature shot, shows the plan, then builds it in style frames and critique rounds. |
| `/claudemotion:3d <idea>` | A 3D video: photoreal product films rendered with Blender (Cycles), shot by shot like an Apple film, or fast 3D motion with three.js. |
| `/claudemotion:remake <video> <your product>` | Takes a reference video apart (cuts, keyframes, camera moves, colors) and rebuilds it shot by shot with your product, words and colors. |
| `/claudemotion:science [edit <package> \| serious] [topic]` | Super Science: an Edit Aura package becomes a 9:16 beat edit of glowing science scenes, or a topic becomes a long 16:9 explainer with voice or subtitles. |
| `/claudemotion:anime [fight \| story \| who would win \| dialogue \| mood] [idea]` | Original 2D anime: fights planned as a dossier, full stories, researched "who would win" answers, characters as code with expressions and lip sync, painted backgrounds, fights, subtitles, or your own drawings as moving layers. |
| `/claudemotion:ultra-max [any request]` | Any video one league higher: three signature shots, a bar of 9, more critique rounds, a second reviewer, film sound, film blur. |
| `/claudemotion:auto-style [idea]` | Claude decides which looks the video has and when they change; the looks are joined by a director page. |
| `/claudemotion:styles [name]` | Describes the styles or sets the project's default style. |

The `claudemotion` skill also triggers on plain requests like "make a launch video" or "mach ein Video".

## How a film is held to the bar

`scripts/brief.py` keeps the contract of every film in `brief.json`: what you decided, the direction, the plan, three style frames and the critique rounds.

- While a question is open, a hook refuses to write page code.
- `finish.py` refuses the full render until at least two critique rounds are recorded, every score is 8 or higher (after four rounds it delivers anyway, and Claude names what stayed low), and `critique.py` has no open "must" for the current page.
- `--draft` renders a quick look at any time. `brief.py start --quick` is for a fast draft you asked for. `finish.py --no-gate "<reason>"` renders a finished film again.

The scores come from Claude looking at its own frames. The gate makes sure that the rounds are recorded, it cannot prove that a film is good.

## Techniques for the signature shot

- **Swarm** (`engine/swarmkit.js`): up to a million dots that form every picture of a film, moved on the GPU.
- **Liquid** (`scripts/liquid.py`, `engine/liquidkit.js`): a real 2D fluid simulation with drops, jets, obstacles and words, in five looks.
- **GPU stage** (`engine/gpufilm.js`): a WebGL stage for your own shaders with film blur in one screenshot per frame.
- **Kaggle** (`scripts/kaggle_blender.py`): long Blender films on Kaggle's GPUs, in private notebooks of your own account.

## Formats

- **Short**: 1440x1440, beat-synced, seamless loop (last frame = first frame).
- **Long**: 1920x1080 16:9, 60 fps, scenes in seconds, beat sync optional, no loop, music fade-out.
- **3D**: Blender shots (`scripts/blender3d.py`, library `scripts/blender/cmb.py`: studio light, materials, phone, chip, tiles, glass shapes, 3D text and logos, your own models, camera moves) rendered to footage and cut with titles in `templates/3d-film.html`; or a three.js page (`templates/3d.html`, `engine/3d/`).
- **Anime**: 24 fps, 16:9 or 9:16, cast, scenes and plan in `anime/`, voices with lip sync (`scripts/anime.py`), an example film to start from.
- **Remake**: `scripts/remake.py analyze|frames|compare` for a reference video; the remake uses any of the other formats. Timing, shots and moves are copied; footage, logos, product, copy and music are never.

## Styles

- **standard** - Dribbble-level UI motion: warm gray, black and white, one accent, calm springs.
- **drawn** - colored pencil on paper: wobbly boiling outlines, hatching, handwritten font, 24 fps feel.
- **glass** - frosted glass panels over drifting colored light.
- **funny** - loud colors, chunky outlines, squash and stretch, googly eyes, confetti, jokes.
- **pixel** - 8-bit with real pixels on one grid: own 5x7 font, sprites, dithering, a pixel swarm. Palettes: night, gameboy, mono, arcade, candy, forest.
- **paper** - editorial cut paper: grain, serif, contact shadows, unfolding cards. Palettes: green, clay, ocean, plum, night.
- **terminal** - old CRT: phosphor glow, scanlines, content printed row by row. Palettes: green, amber, ice, red.
- **neon** - glowing tubes that flicker on. Palettes: pink and cyan, green, gold, ice.
- **blueprint** - a technical drawing that measures the morphing shape. Palettes: blue, white, board, cad.
- **ascii** - ASCII art in two terminal colors with a fixed set of 70 characters: pictures, words, 3D solids and landscapes, lit only by the choice of character. Palettes: green, amber, ice, white, paper.
- **liquidglass** - Liquid Glass: real refracting glass (WebGL2) over flowing silk, pieces that melt together like drops. Palettes: clear, dark, light.
- **science** - Super Science: glowing science diagrams on pure black (spins, fields, neurons, networks, floods of numbers). Edit style cuts on the arrows of an Edit Aura package, serious style is a long explainer with voice or subtitles.
- **anime** - painted cels: plum ink, two flat tones with a hard edge, halftone dots, 24 fps. Palettes: day, sunset, night.

## Researched clips

When a video starts, Claudemotion asks whether it should contain footage: none, clips that Claude researches, your own, or both. For researched clips Claude searches Wikimedia Commons and NASA (no key), and Pexels and Pixabay if you set `PEXELS_API_KEY` or `PIXABAY_API_KEY`; it previews the candidates, shows you clips and licenses, and downloads only after your OK. Every clip can take on the look of the style (dithered, duotone, ASCII, line drawing, halftone, print) or keep its original colors. Sources and required credits are collected in `clips/CREDITS.md`.

## Requirements

Python 3.9+, `pip install numpy pillow playwright`, `python -m playwright install chromium`, ffmpeg with libx264 on PATH, Node.js (for the hooks), `numba` and `scipy` for the liquid simulation, internet access for Google Fonts during rendering. For photoreal 3D: Blender 4.2+ and ideally an NVIDIA RTX GPU (OptiX). three.js r187 and opentype.js are bundled (MIT, `engine/3d/LICENSES.txt`).

## Hooks

In a folder that has `claudemotion.json`, a SessionStart hook loads the video-session rules (ask first, plan on the grid, review before rendering, deliver to the output folder). Elsewhere it does nothing. A PreToolUse hook holds back `.html`, `.js` and `.py` files in such a folder while its `brief.json` has open questions; folders without a `brief.json` are not affected.

Finished videos go to the output folder in `claudemotion.json` (default: your Downloads folder).
