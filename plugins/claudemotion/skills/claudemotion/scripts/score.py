"""A score for an anime fight: drums and plucked strings that are written around the blows of the film.

  python score.py anime/score.json out/score.wav

score.json: {"dur": 25.2,
             "fight": [1.7, 16.7],          the drums play here
             "hits": [[2.8, 1], [13.2, 2]], times of the blows in the film; 2 = a big one, the drums stop for it
             "quiet": [[16.7, 17.3]],       nothing but wind
             "roll": [[0.2, 1.6]],          a drum roll that grows and ends at the second time
             "calm": [19.6, 25.2],          a slow tune on a plucked string
             "key": 50}                     lowest note of the strings (MIDI)

The tempo (138 to 176 BPM) and the first beat are chosen so that the blows fall on the grid of eighths as often as
possible; the big ones count four times. Everything is synthesised (struck skins, Karplus-Strong strings), nothing
is a sine beep. Put the result into sound.json: {"music": {"file": "out/score.wav", "level": 0.6}}.
"""
import json
import sys
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from sounds import SR, lp, norm, reverb, shaped, warm  # noqa: E402


def skin(f, tau, slap, seed, dur=1.1):
    """A struck drum skin: the modes of a round membrane, the pitch falls a little, a stick on top."""
    n = int(dur * SR)
    t, r, x = np.arange(n) / SR, np.random.default_rng(seed), np.zeros(int(dur * SR))
    for q, g, d in ((1, 1, 1), (1.59, 0.55, 0.55), (2.14, 0.32, 0.4), (2.30, 0.24, 0.34), (2.65, 0.18, 0.28), (2.92, 0.12, 0.25)):
        ph = 2 * np.pi * np.cumsum(f * q * r.uniform(0.995, 1.005) * (1 + 0.16 * np.exp(-t / 0.028))) / SR
        x += g * np.sin(ph) * np.exp(-t / (tau * d))
    return norm(warm(x + slap * shaped(n, 300, 2600, 0.012, 0.8, seed) + slap * 0.35 * shaped(n, 90, 420, 0.05, 1, seed + 1), 1.7))


def string(midi, dur, seed=0, bright=0.5, damp=0.996):
    """A plucked string (Karplus-Strong) with the pick near the bridge."""
    f = 440 * 2 ** ((midi - 69) / 12)
    p, n, r = SR / f, int(dur * SR), np.random.default_rng(seed + midi)
    m = int(p)
    b = r.uniform(-1, 1, m)
    for _ in range(int(1 + 5 * (1 - bright))):
        b = 0.5 * (b + np.roll(b, 1))
    b -= 0.8 * np.roll(b, int(m * 0.13))
    b -= b.mean()
    out = np.zeros(n + m)
    out[:m] = b
    for i in range(m, n + m, m):   # one period at a time: fast enough without a compiled loop
        prev = out[i - m:i]
        e = min(m, n + m - i)
        out[i:i + e] = (damp * (0.5 * prev + 0.5 * np.concatenate(([out[i - m - 1] if i > m else 0], prev[:-1]))))[:e]
    return norm(out[:n] * np.minimum(1, (n - np.arange(n)) / (0.03 * SR)))


def tempo(hits, t0):
    best = None
    for bpm in np.arange(138, 176.5, 0.5):
        e = 30 / bpm
        for ph in np.arange(0, e, 0.01):
            c = sum((4 if g > 1 else 1) * abs((t - t0 - ph + e / 2) % e - e / 2) for t, g in hits) / e
            if best is None or c < best[0]:
                best = (c, float(bpm), float(t0 + ph))
    return best[1], best[2]


def main():
    cfg, out = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8")), Path(sys.argv[2])
    n = int(cfg["dur"] * SR)
    L, R = np.zeros(n + 3 * SR), np.zeros(n + 3 * SR)

    def put(x, t, g, pan=0.0):
        i = int(t * SR)
        if 0 <= i < n:
            e = min(len(x), len(L) - i)
            L[i:i + e] += x[:e] * g * np.sqrt(0.5 * (1 - pan))
            R[i:i + e] += x[:e] * g * np.sqrt(0.5 * (1 + pan))

    big = [skin(52, 0.42, 0.5, s) for s in (1, 2)]
    mid = [skin(96, 0.20, 0.7, s, 0.6) for s in (3, 4, 5)]
    high = [skin(238, 0.055, 1.1, s, 0.25) for s in (6, 7, 8, 9)]
    wood = [norm(shaped(int(0.08 * SR), 700, 2600, 0.006, 0.5, s) + 0.5 * skin(610, 0.012, 0.4, s, 0.08)[:int(0.08 * SR)]) for s in (10, 11)]
    r, (a, b), hits = np.random.default_rng(4), cfg["fight"], cfg.get("hits", [])
    bpm, t0 = tempo(hits, a)
    e, key = 30 / bpm, cfg.get("key", 38)
    quiet = lambda t: any(x <= t < y for x, y in cfg.get("quiet", [])) or any(g > 1 and h - 1.6 * e < t < h - 0.02 or g > 1 and h + 0.02 < t < h + 1.5 * e for h, g in hits)
    riff = [0, None, 0, 3, 0, None, 5, 3, 0, None, 0, 7, 5, 3, 5, None]   # sixteen eighths, minor pentatonic
    lift = [0, 0, 3, 5]
    k = 0
    while t0 + k * e < b:
        t, s = t0 + k * e, k % 16
        grow = min(1, 0.72 + 0.28 * (t - a) / max(1, b - a))
        if not quiet(t):
            if s in (0, 6, 8, 14):
                put(big[k % 2], t, (0.95 if s in (0, 8) else 0.7) * grow)
            if s in (3, 5, 11, 12, 13):
                put(mid[k % 3], t, r.uniform(0.32, 0.46) * grow, -0.35 if k % 2 else 0.35)
            put(high[r.integers(4)], t, (0.20 if k % 2 == 0 else 0.11) * r.uniform(0.8, 1.1), 0.25)
            if k % 4 == 2:
                put(high[r.integers(4)], t + e / 2, 0.09, -0.3)
            if s in (4, 12):
                put(wood[k // 8 % 2], t, 0.30, -0.15)
            q = riff[s]
            if q is not None:
                m = key + q + lift[k // 32 % 4]
                x = warm(string(m, 2.2 * e, k, 0.75, 0.990), 3.2)
                put(lp(x, 2400), t, 0.30 * grow, -0.1)
                if s in (0, 8):
                    put(lp(warm(string(m + 7, 2.6 * e, k + 1, 0.7, 0.990), 2.5), 2400), t, 0.17 * grow, 0.2)
        k += 1
    for h, g in hits:
        put(big[0], h, 1.15 if g > 1 else 0.55)
        if g > 1:
            put(mid[0], h, 0.6, -0.4), put(mid[1], h + 0.012, 0.6, 0.4)
    for x, y in cfg.get("roll", []):
        t, i = x, 0
        while t < y - 0.03:
            u = (t - x) / (y - x)
            put(mid[i % 3], t, 0.06 + 0.36 * u ** 1.6, 0.3 if i % 2 else -0.3)
            t, i = t + 0.115 - 0.045 * u, i + 1
        put(big[1], y, 1.05)
    if cfg.get("calm"):
        c0, c1 = cfg["calm"]
        tune = [(0, 24), (0.45, 27), (0.9, 31), (1.65, 29), (2.1, 27), (2.75, 24), (3.2, 22), (3.65, 24), (4.5, 31), (4.52, 36)]
        for i, (t, m) in enumerate(tune):
            if c0 + t < c1 - 0.4:
                put(string(key + m, 2.6, i, 0.35, 0.9985), c0 + t, 0.34, 0.2 if i % 2 else -0.2)
        for t, m in ((0, 0), (1.65, 5), (3.2, 3), (4.5, 0)):
            if c0 + t < c1 - 0.4:
                put(string(key + 12 + m, 3.0, 90 + m, 0.2, 0.9985), c0 + t, 0.30)
    S = np.stack([reverb(L, 1.6, 2400, 0.16)[:n], reverb(R, 1.6, 2300, 0.16)[:n]], 1)
    S = np.tanh(S / np.abs(S).max() * 1.5)
    out.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(out), "wb") as w:
        w.setnchannels(2), w.setsampwidth(2), w.setframerate(SR)
        w.writeframes((S / np.abs(S).max() * 0.92 * 32767).astype("<i2").tobytes())
    off = [abs((t - t0 + e / 2) % e - e / 2) for t, _ in hits]
    print(f"{out}: {cfg['dur']:.2f} s, {bpm:.1f} BPM, first beat {t0:.2f} s, blows off the grid by {1000 * np.mean(off):.0f} ms on average")


if __name__ == "__main__":
    main()
