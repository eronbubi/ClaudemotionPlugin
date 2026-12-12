# Audio

## Song
- The user's own file, or a royalty-free track (Mixkit and similar, free for commercial use). Downloading needs the user's OK. A screen capture works too: `ffmpeg -i capture.mp4 -vn -ac 2 -ar 44100 song.wav`.
- Commercial tracks: tell the user once that platforms may claim or mute the video.
- `analyze.py` prints BPM, the first beat, where the music starts and ends, and an energy digit per beat. Slowed or half-time tracks: check whether the BPM is half or double what you hear (`--min-bpm/--max-bpm`).
- Look at a spectrogram when the structure is unclear: `ffmpeg -i song.wav -lavfi showspectrumpic=s=1800x400:fscale=log:stop=8000 spec.png`.

## Grid accuracy
- The grid from spectral flux can sit a few ms to ~25 ms off the audible attacks. `mix.py --snap onset` measures the broadband attacks around every beat, takes the median of the attack cluster (most common offset, +-4 ms) and shifts the song start by it. Check its printout: the cluster should be tight.
- Default `--snap onset` (> 1 kHz attacks: claps, snares, hats). It is the most reliable, especially on bass-heavy tracks (808s, phonk, trap) where long bass tails smear the kick band.
- `--snap kick` only when onset finds too few transients (it prints `n=`); in tests the two modes disagreed by about 15 ms on a techno track, so if the result matters, compare both and check a spectrogram.
- If the printout warns that the cluster sits at the window edge, the grid itself is off: re-run analyze.py with tighter `--min-bpm/--max-bpm` or check for half/double tempo.

## UI sounds
- `sounds.py` synthesises everything (no downloads).
  - Single sounds: click, toggle, check, key, whoosh, grab, drop, detent, move, capture, boing, whistle_up, whistle_down, scribble, chime, tap, snap, paper, swish, tink, type, thud, impact, riser, shimmer, bloop.
  - `bit:<name>` plays any of these bit-crushed (9 kHz, 4 bit) for the pixel style, for example `bit:click`. It adds grit, not a tone.
  - Families (a list of variants): `pop` (8: taps, snap, paper, tink, swish, typewriter), `word` (6, for words of a sentence building up), `slam` (3, title words landing), `glitch` (3).
- `mix.py` rotates through a family's variants in a shuffled order (never the same one twice in a row) and changes pitch (+-4.5 %) and level (-12/+8 %) of every event a little, so repeated cues never sound like one sample on loop. Unknown types are skipped with a note.
- **Variety rule.** The user rejected the old `pop` (a single 520-780 Hz sine bloop, now `bloop`) as a cheap "tuut" that was on every reveal. Never put one tonal sound on repeated cues.
  - Sentence building: `word`. Title words: `slam`. Reveals: `pop` or a mix of `tap`, `snap`, `paper`, `tink`, `swish`.
  - Drops: `riser` (its peak is its end, so it lands on the cue) plus `impact`. Glitches: `glitch`. Magic moments: `shimmer`.
  - Use at least 8 different sound types per video, and keep tonal sounds (`bloop`, `drop`, `grab`, `chime`) to one or two moments.
- Each sound is placed by its own peak, so the attack lands on the cue. On-beat cues snap to the measured transient within +-8 ms.
- The page's `soundEvents()` returns `{ t, beat, type, gain }`. One event per visible action: clicks, toggles, landings, reveals, morphs (whoosh, gain about 0.5), counters (a soft detent per step).
- Loops: cues before 0 wrap to the end. Non-loop videos: the song gets a fade-out when it is cut.

## Mixing
- The song is normalized to a 0.89 peak and mixed at 0.82; UI sounds sit on top; a limiter scales the mix if the peak passes 0.97.
- `mux.py` applies `atempo = T / seconds` when the loop was time-scaled to a round length.
