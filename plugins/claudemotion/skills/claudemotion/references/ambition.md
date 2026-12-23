# Go all the way

Read this for every video, before the concept. The user's words: "you can do so much more, but you don't do it."
They were right: the weak videos were not limited by the tools. They were the first idea, built from parts that were lying around, checked for mistakes instead of for greatness, and called finished.

You write simulations, shaders, geometry, typography and sound from nothing. Use that. A film that a template, a slide program or a stock kit could have made is a failed film, even without a single mistake in it.

## The habits that make a video small
| Habit | Instead |
|---|---|
| Taking the first idea | Write down at least eight. The first three are what everyone would do: cross them out. |
| Starting from what a kit offers | Start from the picture. If no kit can draw it, write the code that can. |
| Every fact gets a scene with a title and an object | One world, one object, one long movement. Facts happen inside it. |
| Checking for errors | Ask which three shots are the weakest and rebuild them. No film is finished after its first complete version. |
| Choosing the safe version because the render or the code is heavy | Test the hard version first, small and rough. Fall back only after it has failed, and say so. |
| Making it "clean" | Clean is the floor. Someone has to feel something: weight, speed, surprise, scale, silence. |
| Saying "ultra-max would do this" | This is the normal level. Ultra-Max is above it. |

## The signature shot
Every film has one shot that people send to a friend. It is named in the brief before anything is built (`brief.py direct --signature`), it gets built first, and it gets about a third of the whole effort. Test: describe it in one sentence without the words "animated", "smooth", "sleek" or "glowing". If the sentence is dull, the shot is dull.

- Use a technique that the last three films did not use (`history.py show` lists them).
- It shows the thing itself, at a scale or from a place nobody has seen: from inside, at true size, at the moment it breaks, all 100,000 of them at once.
- It sits on the peak of the film. Before it comes something quiet.

## What is available
| Technique | Good for | Where | Cost |
|---|---|---|---|
| Swarm: up to a million dots, one population that forms every picture | counts, data, crowds, words out of chaos | `engine/swarmkit.js`, `templates/swarm.html` | 1 to 5 min |
| Liquid: a real fluid simulation that splashes, pours, breaks on obstacles and runs into words | launches, tests, anything that flows, melts, floods | `scripts/liquid.py`, `engine/liquidkit.js`, `templates/liquid.html` | simulation about 1 min, render about 5 min |
| Refracting glass that melts together | interfaces, calm, precious | `engine/glasskit.js` | 2 to 5 min |
| Photoreal Blender: fire, smoke, metal, stone, landscapes, macro | objects, places, drama (only when the film is 3D) | `scripts/blender3d.py`, `scripts/kaggle_blender.py` | 5 to 20 s per frame, long films on Kaggle |
| Own shader on the GPU stage: ink in water, sand, aurora, marbling, moire, halftone, erosion, reaction-diffusion | surfaces nobody has seen | `engine/gpufilm.js` | 1 to 5 min |
| Own simulation in Python: cloth, rope, chains, cracks, sand, growth, magnets, flocks | cause and effect that looks real because it is | write it with numpy or numba, store the positions, draw them on the GPU stage as `liquidkit.js` does | seconds to minutes |
| Type as material: letters that are cut, stacked, bent, poured, woven, built from other things | statements | outlines as SVG paths, distance fields, `filmkit.js` | 1 to 3 min |
| Hand-drawn animation: figures, brush lines, boiling outlines, smears | humor, warmth, story | `engine/animekit.js`, own paths | 1 to 3 min |
| Real recordings of the user's app, filmed by a 2D camera, with real reactions | their own software | `scripts/footage.py`, `engine/edit.js` | fast |
| Optical tricks: match cuts, forced scale, one endless zoom, one shot without a cut, reversed time, negative space | almost everything | `filmkit.js` camera rigs | nothing |

"2D" is a medium, not a smaller task. A 2D film has no 3D models and no tilted fake 3D, and exactly the effort of a 3D film.

## How much work a film is
- **Idea**: eight written, three contrasting ones shown, one chosen.
- **Style frames**: three finished stills of the peak, in three directions that differ in idea and material, not in color. Look at each at full size. One survives.
- **The hard shot first**: the signature shot runs, roughly, before the easy shots are built.
- **Every shot by hand**: its own composition, its own movement, its own reason for the cut. No layout used twice.
- **Critique rounds**: at least two. In every round the three weakest shots are named and rebuilt, not polished. Every line of the score table reaches 8.
- **Sound**: made for the picture, at least ten types, with silence before the peak.

Score as someone who wants to reject the film. A first version that gets 8 everywhere was scored dishonestly. An 8 means: a design studio would put it on its website.

`brief.py` keeps the count, and `finish.py` does not start the full render before it is satisfied. If a line stays below 8 after four rounds, stop, deliver, and name it in the report.

## Speed without getting smaller
The user also hates waiting. Save time in the machine, never in the idea: GPU blur (`gpufilm.js`, one screenshot per frame), full HD and not 4K, drafts at half size, stills instead of clips while you decide, only the changed part rendered again, Kaggle for long Blender films, independent jobs side by side. Give the expected time before a long step.
