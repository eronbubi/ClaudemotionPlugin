# The bar: every video, not only Ultra-Max

The user's verdict on the older videos: "typical vibecode slop", and the goal: "as if Apple had paid a design team a million". Four things made them look generated. They are banned in every style.

## 1. Tiny text in an empty frame
A 26 px label in a black void is what a program draws, not what a designer sets.
- One idea per moment, and it is big. The word or picture that matters fills 55 to 90 % of the frame's width; crop it on purpose before you shrink it.
- Nothing under 2.4 % of the shorter side (26 px at 1080), in 9:16 nothing under 3 % (32 px). If it does not fit at that size, it is cut, not shrunk.
- At most two text sizes in a moment, at least 3:1 apart. At most nine words on screen.
- Empty space is allowed when it has a job: it isolates one large subject, and light or depth lives in it.

## 2. Cards, bars, circles, nodes
A rounded box with a label is the default picture of every generator. Before drawing one, ask what the thing **is** in the real world and show that.
- A number is a thing with size: 23 times faster is one letter that has already crossed the frame 23 times. A comparison is one object next to another at true scale. A process is one object that changes.
- Interfaces are shown as real interfaces, close, at an angle, with real content, not as icons for interfaces.
- A chart is allowed when the data is the point, then it fills the frame and one value is in color.

## 3. Glow on everything
Glow is what you add when there is no light. Use light instead:
- one key light with a direction that stays the same in the whole scene; the shadow falls away from it
- materials the eye knows: glass that bends, paper with a fiber, metal with a sharp edge light, ink, cloth
- one accent color, at most two, on less than a tenth of the picture; everything else is black, white, gray, photographic or one flat full-frame color field (see 5)
- gradients only as light on a surface, never as decoration

## 4. Everything pops in the same way
- Things have weight. Big things start slowly and settle long (`CM.film.ramp 'move'`, springs with response 0.7 to 1.1 s); small things are quick. Never the same entrance twice in a row.
- Motions overlap: the next one starts before the last one ends. Nothing starts together unless it is one hit.
- The camera moves for a reason, along one long path per shot, and never stops dead. During holds it keeps a slow push of 2 to 4 %.
- A transition carries something over: a shape, a color, a direction, a word. A cut sits on a beat. Fades are not transitions.
- Fast and slow alternate. After a fast passage comes a hold of a full second in which the picture can be looked at.

## 5. Something that arrives and then just stands
The user's clearest example: two AI-made ads for the same product. The better one was "more alive", and it was not the music. In every quarter second about a quarter of its picture changed, in five places at once; the weaker one changed half as much, in three places, and stood still between its moves.
- At least three things live at once in every moment: the main action, something that idles on its own (a line that draws itself on, a wave, a cursor, a slow float, drifting material), and light or camera.
- Cause and effect: things react to each other. A key that is pressed sinks and something answers; typed text appears letter by letter in a real field and is then marked; an object that touches another bends or pushes it. An action without a visible consequence is decoration.
- Nothing arrives and then just stands. After its entrance it keeps working: it types, counts, breathes, catches the light.
- Objects are tactile: keys with a bevel and a shadow, cards that lift off their surface, glass that bends what lies behind it.
- A full-frame color field is allowed as a surface, one flat color per idea that changes with the idea; it is not an accent and does not glow.
- One hand-made touch per film: a script word, a pen line, a scribble that loops at the edge.

## Check it with numbers
`python <skill>/scripts/critique.py --page <page> --mode <m> --w <w> --h <h> --out out` after the first build and after every change. It measures text that is too small, cut off or covered, empty frames, dead time, how alive the picture is (share that changes, places that move), flashes, color noise and glow. Every "must" is fixed before the full render; a deliberate exception is named in the report. Then look at real frames at full size, not only at contact sheets.

## The last question
Put a frame next to an Apple keynote frame. If it could be a template, the idea is not finished: change the picture, not the decoration.
