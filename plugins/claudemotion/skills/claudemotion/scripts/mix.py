"""Mix the song segment with the UI sounds.

  python mix.py --song audio/song.mp3 --beats beats.json --start-beat 24 --events out/events.json --out out/mix.wav
  python mix.py --song voice_and_music.wav --start 0 --events out/events.json --out out/mix.wav --snap none

--start-beat N   start on beat N of the grid (use a downbeat); or --start S seconds
--snap onset     check the grid against measured transients and shift the song so
                 they line up (median of the attack cluster); on-beat cues are then
                 placed on the measured transient within +-8 ms
--snap kick      same with the kick band (< 160 Hz) instead of broadband attacks
--snap none      place every cue on its timeline time (long format without a grid)

--duck D         the song steps back by D (0..1) under hits (impact, boom, sub, slam) and recovers in
                 about 0.4 s; an event can set its own "duck"
--space S        every cue gets at least this much of a shared stereo room (0..1)

An event may carry: "pan" (-1 left .. 1 right), "panTo" (it travels there while it sounds),
"space" (its share of the room), "pitch" (semitones). Without them it sits dry in the middle.
A cue of type "hush" with "d" seconds makes no sound: the song falls to "level" (default 0.06) for that
long, the silence before a big moment.

Loop pages (events.json "loop": true): cues that start before 0 wrap to the end.
Otherwise the song gets a fade-out (--fade-out, default 1.5 s) when it is cut.
"""
import argparse
import json
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from sounds import SR, lookup  # noqa: E402


def decode(path, start, dur):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{max(0.0, start):.5f}", "-i", str(path), "-t", f"{dur:.5f}",
                          "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)
    if start < 0:  # pad silence before the file start
        x = np.concatenate([np.zeros((int(-start * SR), 2)), x])
    n = int(round(dur * SR))
    if len(x) < n:
        x = np.concatenate([x, np.zeros((n - len(x), 2))])
    return x[:n]


def envelope(x, kind):
    F = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    if kind == "kick":
        F[f > 160] = 0
        win = 353
    else:
        F[f < 1000] = 0
        win = 177
    y = np.fft.irfft(F, len(x))
    e = np.convolve(y * y, np.hanning(win), mode="same")
    return np.diff(e, prepend=0)


def room(send, seconds=1.9):
    """One stereo room for all cues: early reflections and a soft tail, different left and right."""
    n, rng = int(seconds * SR), np.random.default_rng(21)
    t = np.arange(n) / SR
    size = 1 << int(np.ceil(np.log2(len(send) + n)))
    f = np.fft.rfftfreq(size, 1 / SR)
    shape = 1 / np.sqrt(1 + (f / 4200) ** 4) * (f / 160) / np.sqrt(1 + (f / 160) ** 2)
    out = np.zeros((len(send), 2))
    for c in range(2):
        ir = rng.standard_normal(n) * np.exp(-t / (seconds * 0.22)) * np.minimum(1, t / 0.02) * 0.05
        for _ in range(9):
            i = int(rng.uniform(0.006, 0.07) * SR)
            ir[i] += rng.choice([-1, 1]) * rng.uniform(0.2, 0.6) * np.exp(-i / SR / 0.05)
        out[:, c] = np.fft.irfft(np.fft.rfft(send[:, c], size) * np.fft.rfft(ir, size) * shape, size)[:len(send)]
    return out


HITS = ("impact", "boom", "sub", "slam")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--song")
    ap.add_argument("--beats")
    ap.add_argument("--start-beat", type=int)
    ap.add_argument("--start", type=float)
    ap.add_argument("--events", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--snap", choices=["onset", "kick", "none"], default="onset")
    ap.add_argument("--music-gain", type=float, default=0.82)
    ap.add_argument("--normalize", type=float, default=0.89, help="song peak before mixing (0 = keep)")
    ap.add_argument("--fade-out", type=float, default=1.5)
    ap.add_argument("--ui-gain", type=float, default=1.0, help="UI sound level; about 0.6 under a voice")
    ap.add_argument("--duck", type=float, default=0.0, help="how far the song steps back under hits, 0..1 (Ultra-Max: 0.35)")
    ap.add_argument("--space", type=float, default=0.0, help="least share of the stereo room for every cue, 0..1 (Ultra-Max: 0.12)")
    a = ap.parse_args()

    cues = json.loads(Path(a.events).read_text())
    T, loop = cues["T"], cues.get("loop", True)
    n = int(round(T * SR))
    pad = int(0.05 * SR)
    g = json.loads(Path(a.beats).read_text()) if a.beats else None
    B = g["beat_s"] if g else None
    if a.start_beat is not None:
        start = g["beats"][a.start_beat] if "beats" in g else g["first_beat"] + a.start_beat * B
    else:
        start = a.start or 0.0

    song = np.zeros((n, 2))
    shift = 0.0
    if a.song:
        song = decode(a.song, start - 0.05, T + 0.1)
        if a.snap != "none" and B:
            env = envelope(song.mean(axis=1), a.snap)
            offs = []
            for b in range(1, int(T / B)):
                c = pad + int(round(b * B * SR))
                w = int(0.035 * SR)  # the centered grid is within this; wider windows catch pre-kick bass
                seg = env[max(0, c - w):c + w]
                if len(seg) == 2 * w and seg.max() > 0.2 * env.max():
                    offs.append((int(np.argmax(seg)) - w) / SR)
            if offs:
                offs = np.array(offs)
                vals, counts = np.unique(np.round(offs * 1000), return_counts=True)
                mode = vals[np.argmax(counts)] / 1000
                shift = float(np.median(offs[np.abs(offs - mode) < 0.004]))
                print(f"grid vs transients: n={len(offs)} attack cluster {shift * 1000:+.2f} ms "
                      f"(all: median {np.median(offs) * 1000:+.2f} ms)")
                if abs(shift) > 0.03:
                    print("WARNING: the cluster sits at the edge of the search window; check the grid with a "
                          "spectrogram or try the other --snap mode before trusting this shift")
                song = decode(a.song, start + shift - 0.05, T + 0.1)
        song = song[pad:pad + n].copy()
        if a.normalize and np.max(np.abs(song)) > 0:
            song *= a.normalize / np.max(np.abs(song))
        fi = int(0.004 * SR)
        song[:fi] *= np.linspace(0, 1, fi)[:, None]
        if not loop and a.fade_out > 0:
            fo = int(a.fade_out * SR)
            song[-fo:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, fo)))[:, None]
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).with_name("audio_start.txt").write_text(f"{start + shift:.5f}")

    env = envelope(song.mean(axis=1), a.snap if a.snap != "none" else "onset") if a.song else None
    ui, send, duck = np.zeros((n, 2)), np.zeros((n, 2)), np.ones(n)
    snapped = []
    skipped = {}
    vrng = np.random.default_rng(11)
    fam_order, fam_count = {}, {}
    for ev in cues["events"]:
        if ev["type"] == "hush":
            i0, i1 = int(ev["t"] * SR), int((ev["t"] + ev.get("d", 0.5)) * SR)
            f0, f1 = int(0.12 * SR), int(0.02 * SR)
            env = np.ones(n)
            env[max(0, i0):min(n, i1)] = ev.get("level", 0.06)
            a0 = max(0, i0 - f0)
            env[a0:max(0, i0)] = np.linspace(1, ev.get("level", 0.06), max(0, i0) - a0)
            duck = np.minimum(duck, env)
            continue
        entry = lookup(ev["type"])
        if entry is None:
            # removed sounds (e.g. the tonal "grab" beep) are skipped, so old pages still mix
            skipped[ev["type"]] = skipped.get(ev["type"], 0) + 1
            continue
        if isinstance(entry, list):
            # a family: rotate through a shuffled order, never the same variant twice in a row
            order = fam_order.setdefault(ev["type"], list(vrng.permutation(len(entry))))
            c = fam_count.get(ev["type"], 0)
            fam_count[ev["type"]] = c + 1
            snd, lvl = entry[order[c % len(entry)]]
        else:
            snd, lvl = entry
        # small pitch and level changes per event, so repeated cues stay alive
        r = (1 + vrng.uniform(-0.045, 0.045)) * 2 ** (ev.get("pitch", 0) / 12)
        if abs(r - 1) > 1e-3:
            snd = np.interp(np.arange(0, len(snd) - 1, r), np.arange(len(snd)), snd)
        lvl = lvl * vrng.uniform(0.88, 1.08)
        target = ev["t"]
        if env is not None and a.snap != "none" and B and abs(ev.get("beat", target / B) - round(ev.get("beat", target / B))) < 0.01:
            c = int(round(target * SR))
            w = int(0.008 * SR)
            lo, hi = max(0, c - w), min(n, c + w)
            if hi > lo:
                k = lo + int(np.argmax(env[lo:hi]))
                snapped.append((k - c) / SR * 1000)
                target = k / SR
        at = int(round(target * SR)) - int(np.argmax(np.abs(snd)))
        idx = np.arange(len(snd)) + at
        p0 = float(ev.get("pan", 0))
        pan = np.linspace(p0, float(ev.get("panTo", p0)), len(snd))
        st = np.stack([snd * np.minimum(1, 1 - pan), snd * np.minimum(1, 1 + pan)], 1) * lvl * ev.get("gain", 1)
        ok = np.ones(len(idx), bool) if loop else (idx >= 0) & (idx < n)
        idx = idx % n if loop else idx
        np.add.at(ui, idx[ok], st[ok])
        sp = max(a.space, float(ev.get("space", 0)))
        if sp > 0:
            np.add.at(send, idx[ok], st[ok] * sp)
        dk = float(ev.get("duck", a.duck * min(1, ev.get("gain", 1)) if ev["type"] in HITS else 0))
        if dk > 0 and 0 <= target < T:
            i0 = int(target * SR)
            t = np.arange(min(n - i0, int(0.9 * SR))) / SR
            duck[i0:i0 + len(t)] = np.minimum(duck[i0:i0 + len(t)], 1 - dk * np.minimum(1, t / 0.006) * np.exp(-np.maximum(0, t - 0.05) / 0.16))
    if send.any():
        ui = ui + room(send)
    mix = song * a.music_gain * duck[:, None] + a.ui_gain * ui
    peak = float(np.max(np.abs(mix)))
    if peak > 0.97:
        mix *= 0.97 / peak
    pcm = (np.clip(mix, -1, 1) * 32767).astype("<i2")
    with wave.open(str(a.out), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    if snapped:
        s = np.array(snapped)
        print(f"on-beat cues snapped: {len(s)}, offset ms min {s.min():+.2f} max {s.max():+.2f}")
    if skipped:
        print("skipped removed sound types: " + ", ".join(f"{k} x{v}" for k, v in skipped.items()))
    print(f"cues={len(cues['events'])} peak before limit={peak:.3f} length={n / SR:.3f} s -> {a.out}")


if __name__ == "__main__":
    main()
