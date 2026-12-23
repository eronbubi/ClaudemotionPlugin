---
description: Show the thirteen Claudemotion styles, or set the project's default style
argument-hint: [standard|drawn|glass|funny|pixel|paper|terminal|neon|blueprint|ascii|science|liquidglass|anime]
---

If "$ARGUMENTS" names a style (standard, drawn, glass, funny, pixel, paper, terminal, neon, blueprint, ascii, science, liquidglass, anime) and the current folder has a `claudemotion.json`, set its "style" field to that value and confirm in one line (it becomes the first option of the style question, the question is still asked).

Otherwise describe the thirteen styles in one or two lines each, from `${CLAUDE_PLUGIN_ROOT}/skills/claudemotion/references/styles.md`:
- standard - Dribbble-level UI motion, warm gray, black and white, one accent, calm springs
- drawn - colored pencil on paper, wobbly boiling outlines, hatching, handwritten font, 24 fps feel
- glass - frosted glass panels over drifting colored light, calm and soft
- funny - loud colors, chunky outlines, bouncy squash and stretch, googly eyes, confetti, jokes in the copy
- pixel - 8-bit with real pixels: everything on one grid, own 5x7 font, dithered sky and swaps, sprites, a pixel swarm; palettes night, gameboy, mono, arcade, candy, forest
- paper - editorial cut paper: visible grain, a serif face, soft contact shadows, content unfolds; palettes green, clay, ocean, plum, night
- terminal - old CRT: glowing phosphor text, scanlines, square windows, content printed row by row; palettes green, amber, ice, red
- neon - glowing tubes at night that flicker on with every new state; palettes pink/cyan, green, gold, ice
- blueprint - technical drawing with a live grid, hatching, and dimension lines that measure the morphing shape; palettes blue, white, board, cad
- ascii - two colors like a terminal and only 70 characters: pictures, 3D, landscapes and big words are printed from characters, light and shadow come from the choice of character; palettes green, amber, ice, white, paper
- science - Super Science: glowing science diagrams on pure black (spins, fields, neurons, networks, floods of numbers), as a beat edit from an Edit Aura package or a long explainer with voice; `/claudemotion:science`
- liquidglass - Liquid Glass like Apple's: real refracting glass over flowing silk, pieces that melt together; palettes clear, dark, light
- anime - painted cels: plum ink outlines, two flat tones with a hard edge, halftone dots, 24 fps; palettes day, sunset, night; full anime films with characters: `/claudemotion:anime`

Also mention `/claudemotion:auto-style` (Claude chooses the looks and the moments they change) and `/claudemotion:ultra-max` (any video one league higher).
