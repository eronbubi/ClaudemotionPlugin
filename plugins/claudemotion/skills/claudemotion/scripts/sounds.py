"""Synthesised UI sound bank (numpy only, no downloads).

Each entry is (samples at 44.1 kHz, default level). mix.py places every
sound by its own peak, so the audible attack lands exactly on the cue.
"""
import numpy as np

SR = 44100
_rng = np.random.default_rng(7)


def t_axis(sec):
    return np.arange(int(sec * SR)) / SR


def hp(x, fc):
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.zeros_like(x)
    px = py = 0.0
    for i, v in enumerate(x):
        py = a * (py + v - px)
        px = v
        y[i] = py
    return y


def lp(x, fc):
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.zeros_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y


def norm(x):
    return x / np.max(np.abs(x))


def noise(n):
    return _rng.standard_normal(n)


def click(f=3200, body=190):
    t = t_axis(0.06)
    s = 0.6 * np.sin(2 * np.pi * f * t) * np.exp(-t / 0.006)
    s += 0.5 * hp(noise(len(t)), 2500) * np.exp(-t / 0.0025)
    s += 0.35 * np.sin(2 * np.pi * body * t) * np.exp(-t / 0.018)
    return norm(s)


def layered(a, b, off_s, gain=0.55):
    off = int(off_s * SR)
    out = np.zeros(max(len(a), off + len(b)))
    out[:len(a)] += a
    out[off:off + len(b)] += gain * b
    return norm(out)


def toggle():
    return layered(click(1700, 160), click(2600, 220), 0.016)


def check():
    t = t_axis(0.12)
    s = 0.5 * np.sin(2 * np.pi * 2400 * t) * np.exp(-t / 0.03)
    s += 0.3 * np.sin(2 * np.pi * 3600 * t) * np.exp(-t / 0.02)
    c = click(3000, 200)
    s[:len(c)] += 0.6 * c[:len(s)]
    return norm(s)


def key():
    t = t_axis(0.03)
    s = 0.6 * hp(noise(len(t)), 3000) * np.exp(-t / 0.0018)
    s += 0.3 * np.sin(2 * np.pi * 4200 * t) * np.exp(-t / 0.004)
    return norm(s)


def whoosh():
    t = t_axis(0.32)
    rise = 0.22
    env = np.where(t < rise, (t / rise) ** 2.2, np.exp(-(t - rise) / 0.035))
    return norm(lp(hp(noise(len(t)), 300), 2200) * env)


def pop():
    t = t_axis(0.25)
    f = 520 + 260 * (1 - np.exp(-t / 0.02))
    ph = 2 * np.pi * np.cumsum(f) / SR
    return norm((np.sin(ph) + 0.25 * np.sin(2 * ph)) * np.exp(-t / 0.09) * (1 - np.exp(-t / 0.002)))


def tone(f, tau, n=0.25):
    t = t_axis(0.06)
    s = np.sin(2 * np.pi * f * t) * np.exp(-t / tau)
    s += n * hp(noise(len(t)), 2000) * np.exp(-t / 0.002)
    return norm(s)


def knock(f, tau, nz=0.5):
    t = t_axis(0.09)
    s = np.sin(2 * np.pi * f * t) * np.exp(-t / tau)
    s += 0.45 * np.sin(2 * np.pi * f * 2.9 * t) * np.exp(-t / (tau * 0.5))
    s += nz * lp(noise(len(t)), 3500) * np.exp(-t / 0.004)
    return norm(s)


def boing():
    """Funny style: a sprung door-stop."""
    t = t_axis(0.5)
    f = 180 + 140 * np.exp(-t / 0.08) + 25 * np.sin(2 * np.pi * 14 * t) * np.exp(-t / 0.2)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return norm(np.sin(ph) * np.exp(-t / 0.16) * (1 - np.exp(-t / 0.003)))


def slide_whistle(up=True):
    t = t_axis(0.35)
    f = (600 + 900 * (t / t[-1])) if up else (1500 - 900 * (t / t[-1]))
    ph = 2 * np.pi * np.cumsum(f) / SR
    env = np.minimum(1, t / 0.03) * np.exp(-np.maximum(0, t - 0.25) / 0.04)
    return norm(np.sin(ph) * env)


def scribble():
    """Drawn style: a pencil stroke on paper."""
    t = t_axis(0.22)
    grain = hp(noise(len(t)), 1800)
    am = 0.6 + 0.4 * np.sin(2 * np.pi * 38 * t + 3 * np.sin(2 * np.pi * 7 * t))
    env = np.minimum(1, t / 0.02) * np.exp(-np.maximum(0, t - 0.15) / 0.03)
    return norm(lp(grain, 6000) * am * env)


def chime():
    """Glass style: a short glassy ping."""
    t = t_axis(0.6)
    s = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in [(1568, 0.6, 0.25), (2349, 0.35, 0.18), (3951, 0.2, 0.09)])
    return norm(s * (1 - np.exp(-t / 0.002)))


def band(n, lo, hi):
    return lp(hp(noise(n), lo), hi)


def reverb(x, dur=0.6, damp=3500, mix=0.28):
    """A short room tail: the dry sound convolved with decaying filtered noise."""
    t = t_axis(dur)
    ir = lp(noise(len(t)), damp) * np.exp(-t / (dur / 5))
    m = len(x) + len(ir) - 1
    k = 1 << (m - 1).bit_length()
    wet = np.fft.irfft(np.fft.rfft(x, k) * np.fft.rfft(ir, k), k)[:m]  # fast convolution
    out = np.zeros(len(wet))
    out[:len(x)] += x
    out += mix * wet / np.max(np.abs(wet))
    return norm(out)


def tap(f=900, tau=0.016, nz=0.7, hi=5000, dur=0.12):
    """A woody tap: a short body with an inharmonic overtone and a noise transient."""
    t = t_axis(dur)
    s = np.sin(2 * np.pi * f * t) * np.exp(-t / tau)
    s += 0.45 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / (tau * 0.5))
    s += nz * band(len(t), 300, hi) * np.exp(-t / 0.005)
    return norm(s * (1 - np.exp(-t / 0.0008)))


def snap():
    """A dry finger snap."""
    t = t_axis(0.1)
    s = hp(noise(len(t)), 1800) * np.exp(-t / 0.0035)
    s += 0.3 * band(len(t), 800, 4000) * np.exp(-t / 0.02)
    s += 0.2 * np.sin(2 * np.pi * 1400 * t) * np.exp(-t / 0.004)
    return norm(s)


def paper():
    """A paper flick."""
    t = t_axis(0.12)
    env = np.minimum(1, t / 0.006) * np.exp(-t / 0.03)
    return norm(band(len(t), 1500, 8000) * env * (0.7 + 0.3 * np.sin(2 * np.pi * 90 * t)))


def swish(dur=0.16):
    """A short air swish (a small whoosh) for words that slide in."""
    t = t_axis(dur)
    rise = dur * 0.7
    env = np.where(t < rise, (t / rise) ** 2, np.exp(-(t - rise) / 0.02))
    return norm(band(len(t), 600, 5000) * env)


def tink():
    """A tiny glass tink: inharmonic partials that die fast."""
    t = t_axis(0.12)
    s = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in [(2637, 0.5, 0.035), (3951, 0.3, 0.02), (6200, 0.2, 0.01)])
    s += 0.3 * hp(noise(len(t)), 4000) * np.exp(-t / 0.0015)
    return norm(s)


def typekey():
    """A typewriter key: strike plus a quieter release."""
    t = t_axis(0.09)
    s = hp(noise(len(t)), 2000) * np.exp(-t / 0.002) + 0.4 * np.sin(2 * np.pi * 240 * t) * np.exp(-t / 0.01)
    off = int(0.035 * SR)
    s[off:] += 0.35 * hp(noise(len(t) - off), 2500) * np.exp(-t[:len(t) - off] / 0.0015)
    return norm(s)


def thud(f0=50):
    """A soft low thump."""
    t = t_axis(0.3)
    f = f0 + 110 * np.exp(-t / 0.025)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.11)
    s += 0.3 * band(len(t), 100, 1500) * np.exp(-t / 0.006)
    return norm(s)


def slam(f0=58):
    """A title word slamming down: thump, crack and a short room tail."""
    t = t_axis(0.35)
    s = thud(f0)[:len(t)]
    s = np.pad(s, (0, len(t) - len(s)))
    s += 0.6 * hp(noise(len(t)), 1000) * np.exp(-t / 0.008)
    s += 0.35 * tap(300, 0.02, 0.3, 3000, 0.35)
    return reverb(norm(s), 0.5, 3000, 0.25)


def impact():
    """A big hit for drops and reveals: a sub boom with a long tail."""
    t = t_axis(1.2)
    f = 34 + 70 * np.exp(-t / 0.05)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.35)
    s += 0.5 * band(len(t), 200, 6000) * np.exp(-t / 0.03)
    return reverb(norm(s), 1.0, 2500, 0.3)


def riser(dur=1.4):
    """Filtered noise that opens up and peaks at its end, so it lands on the cue."""
    t = t_axis(dur)
    p = t / t[-1]
    n = noise(len(t))
    s = lp(n, 900) * (1 - p) + hp(n, 2500) * p
    return norm(s * p ** 2.5)


def glitch(seed=1):
    """Digital stutter: short bit-crushed bursts."""
    r = np.random.default_rng(seed)
    out = []
    for _ in range(9):
        n = int(r.uniform(0.008, 0.028) * SR)
        t = np.arange(n) / SR
        if r.random() < 0.5:
            b = np.sign(np.sin(2 * np.pi * r.uniform(200, 3000) * t))
        else:
            b = np.round(hp(noise(n), 1500) * 3) / 3
        out.append(b * r.uniform(0.4, 1) * np.exp(-t / 0.02))
        out.append(np.zeros(int(r.uniform(0, 0.012) * SR)))
    return norm(np.concatenate(out))


def shimmer():
    """A soft high sparkle."""
    t = t_axis(0.9)
    r = np.random.default_rng(3)
    s = sum(np.sin(2 * np.pi * r.uniform(3000, 9000) * t + r.uniform(0, 6.28)) * r.uniform(0.3, 1) for _ in range(12))
    env = np.minimum(1, t / 0.06) * np.exp(-t / 0.3) * (0.75 + 0.25 * np.sin(2 * np.pi * 18 * t))
    return norm(s * env + 0.15 * hp(noise(len(t)), 6000) * env)


# ---- film sounds: wide, soft, physical (Ultra-Max and style changes). Shaped with FFT bands. ----
def soft(n, lo, hi, slope=3):
    """Noise between lo and hi with a steep, smooth roll-off: no hiss above it."""
    f = np.fft.rfftfreq(n, 1 / SR)
    g = (f / lo) ** slope / np.sqrt(1 + (f / lo) ** (2 * slope)) / np.sqrt(1 + (f / hi) ** (2 * slope))
    return norm(np.fft.irfft(np.fft.rfft(noise(n)) * g / np.sqrt(1 + f / 400), n))


def swell(n, peak=0.45, up=2.2, down=2.6):
    x = np.linspace(0, 1, n)
    return np.where(x < peak, (x / peak) ** up, np.clip((1 - x) / (1 - peak), 0, 1) ** down)


def air(dur=0.95, lo=260, hi=3200, peak=0.42):
    """A breath of air: something large moves past."""
    n = int(dur * SR)
    return norm(soft(n, lo, hi) * swell(n, peak) + 0.5 * soft(n, 60, 240) * swell(n, peak, 3, 2))


def glasstap(f=2100, tau=0.06):
    """A fingertip on glass: short inharmonic modes and a skin noise, never a beep."""
    t = t_axis(0.22)
    s = sum(a * np.sin(2 * np.pi * f * m * t + p) * np.exp(-t / (tau / m)) for m, a, p in ((1, 0.35, 0), (1.71, 0.5, 1.1), (2.63, 0.4, 2.2), (3.87, 0.3, 0.4)))
    return norm(0.45 * s + 0.9 * soft(len(t), 1800, 9000) * np.exp(-t / 0.004) + 0.5 * soft(len(t), 120, 500) * np.exp(-t / 0.016))


def lens():
    """A glass slides over the picture: air, a touch, a low body."""
    a, g = air(0.8, 400, 5200, 0.5), glasstap(1850, 0.09)
    i = int(0.5 * len(a))
    a[i:i + len(g)] += 0.4 * g[:len(a) - i]
    return norm(a)


def rev(dur=0.9):
    """A reversed room: grows out of nothing and stops dead on the cue."""
    t = t_axis(dur)
    s = reverb(norm(soft(len(t), 150, 5000) * np.exp(-t / 0.05)), dur, 3800, 0.9)[:len(t)]
    s = s + 0.5 * np.sin(2 * np.pi * 52 * t) * np.exp(-t / 0.3)
    return norm(norm(s)[::-1])


def sub(dur=1.7, f0=74, f1=31):
    """A sub drop: the floor gives way."""
    t = t_axis(dur)
    f = f1 + (f0 - f1) * np.exp(-t / 0.42)
    s = np.tanh(1.6 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.minimum(1, t / 0.012) * np.exp(-t / 0.62)
    return norm(s)


def boom(f=40, seed=0.0):
    """A cinema hit: skin, body, room."""
    t = t_axis(2.4)
    g = f + 95 * np.exp(-t / 0.03)
    s = np.tanh(1.8 * np.sin(2 * np.pi * np.cumsum(g) / SR + seed)) * np.exp(-t / 0.42)
    s += 0.45 * soft(len(t), 90, 900) * np.exp(-t / 0.07) + 0.28 * soft(len(t), 1500, 9000) * np.exp(-t / 0.012)
    return reverb(norm(s), 1.9, 1900, 0.42)


def cloth(dur=0.34):
    """Fabric, a soft landing."""
    n = int(dur * SR)
    return norm(soft(n, 180, 1500) * swell(n, 0.25, 1.4, 2.4) + 0.6 * soft(n, 60, 200) * swell(n, 0.2, 1, 3))


def settle():
    """A heavy thing comes to rest."""
    a, b = thud(44), cloth()
    n = max(len(a), len(b))
    return norm(np.pad(a, (0, n - len(a))) + 0.4 * np.pad(b, (0, n - len(b))))


def grain(n=11, dur=0.36, seed=4):
    """A run of tiny ticks, for type that assembles itself."""
    r, out = np.random.default_rng(seed), np.zeros(int((dur + 0.06) * SR))
    for k in range(n):
        i, c = int(dur * SR * (k / n) ** 0.85), tap(r.uniform(900, 2600), 0.005, 0.95, 7000, 0.03)
        out[i:i + len(c)] += c[:len(out) - i] * r.uniform(0.35, 1) * (0.5 + 0.5 * k / n)
    return norm(out)


# ---------- anime: blows, blades, power. All noise and body, no melody ----------
def punch(f=88, seed=1):
    """A blow: a cloth-like snap, a body that drops in pitch, a short crack of air."""
    r, n = np.random.default_rng(seed), int(0.42 * SR)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * (f * t + f * 0.9 * 0.05 * (1 - np.exp(-t / 0.05)))) * np.exp(-t / 0.075)
    crack = band(n, 700, 5200) * np.exp(-t / 0.018)
    mid = band(n, 180, 900) * np.exp(-t / 0.05)
    return norm(body + 0.75 * norm(crack) * np.exp(-t / 0.03) + 0.5 * norm(mid) * np.exp(-t / 0.07) + 0.05 * r.normal(size=n) * np.exp(-t / 0.01))


def slash(dur=0.34, lo=2400, hi=9500):
    """A blade through air: a thin hiss that rises fast and falls slowly, with a steel edge of noise."""
    n = int(dur * SR)
    u = np.arange(n) / n
    env = np.where(u < 0.16, (u / 0.16) ** 2, np.exp(-(u - 0.16) * 5.5))
    return norm(norm(band(n, lo, hi)) * env + 0.45 * norm(band(n, 5200, 6900)) * np.exp(-u * 3.2) * np.minimum(1, u / 0.1))


def charge(dur=1.5):
    """Power gathering: noise that climbs and flutters faster and faster."""
    n = int(dur * SR)
    u = np.arange(n) / n
    fl = 0.62 + 0.38 * np.sin(2 * np.pi * (9 * u + 15 * u ** 2) * dur)
    return norm((norm(band(n, 90, 420)) * (1 - 0.4 * u) + norm(band(n, 500, 3600)) * u ** 1.6) * fl * u ** 1.3 * np.minimum(1, (1 - u) / 0.02))


def burst(dur=1.1):
    """Power let go: a wide front of air with a low push."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    return norm(norm(band(n, 120, 3200)) * np.exp(-t / 0.2) + 0.9 * np.sin(2 * np.pi * (46 * t + 2.4 * (1 - np.exp(-t / 0.08)))) * np.exp(-t / 0.3) + 0.3 * norm(band(n, 3000, 9000)) * np.exp(-t / 0.09))


def spark(seed=3, dur=0.5):
    """Electricity: short irregular crackles."""
    r, n = np.random.default_rng(seed), int(dur * SR)
    out, i = np.zeros(n), 0
    while i < n - 900:
        k = int(r.uniform(90, 620))
        k = min(k, n - i)
        out[i:i + k] += r.normal(size=k) * np.exp(-np.arange(k) / (k * 0.25)) * r.uniform(0.3, 1)
        i += int(r.uniform(240, 2600))
    return norm(hp(out, 1500) * (1 - np.arange(n) / n) ** 0.6)


def debris(seed=5):
    """Stones that fall after a hit."""
    r, out = np.random.default_rng(seed), np.zeros(int(1.0 * SR))
    for k in range(16):
        c, i = tap(r.uniform(240, 900), r.uniform(0.008, 0.024), 0.85, 3600, 0.12), int((r.random() ** 1.5) * 0.85 * SR)
        out[i:i + len(c)] += c[:len(out) - i] * r.uniform(0.25, 1) * (1 - i / len(out))
    return norm(out)


def step(f=150, seed=1):
    n = int(0.16 * SR)
    t = np.arange(n) / SR
    return norm(0.8 * np.sin(2 * np.pi * f * t) * np.exp(-t / 0.018) + 0.7 * norm(band(n, 500, 3000)) * np.exp(-t / 0.028) + 0.25 * norm(band(n, 2500, 7000)) * np.exp(-np.maximum(0, t - 0.03) / 0.02) * (t > 0.03))


def gust(dur=1.3):
    n = int(dur * SR)
    u = np.arange(n) / n
    return norm((norm(band(n, 160, 900)) + 0.4 * norm(band(n, 900, 3800))) * np.sin(np.pi * u ** 0.7) ** 1.6)


def heart():
    n = int(0.62 * SR)
    t = np.arange(n) / SR
    beat = lambda t0, f, g: np.where(t > t0, np.sin(2 * np.pi * f * (t - t0)) * np.exp(-np.maximum(0, t - t0) / 0.055) * g, 0)
    return norm(beat(0, 52, 1) + beat(0.21, 44, 0.75) + 0.1 * norm(band(n, 80, 300)) * np.exp(-t / 0.05))


def saw(dur=1.3, f0=46, f1=112, seed=4):
    """A small engine that is revved: single explosions that come faster, rasp of the chain on top. Not a tone."""
    r, n = np.random.default_rng(seed), int(dur * SR)
    u = np.arange(n) / n
    f = f0 + (f1 - f0) * np.clip(u * 2.6, 0, 1) ** 1.4 - (f1 - f0) * 0.45 * np.clip((u - 0.6) / 0.4, 0, 1)
    f *= 1 + 0.05 * np.interp(np.arange(n), np.linspace(0, n, 40), r.normal(size=40))
    ph = np.cumsum(f) / SR
    pop = np.exp(-(ph % 1) * 7) * np.interp(np.floor(ph), np.arange(400), r.uniform(0.6, 1, 400))
    x = norm(hp(pop * norm(band(n, 90, 2400)), 60)) + 0.35 * norm(band(n, 2200, 7000)) * (0.4 + 0.6 * pop) * np.clip(u * 4, 0, 1)
    return norm(x * np.minimum(1, u / 0.02) * np.minimum(1, (1 - u) / 0.22))


def cord(seed=6):
    """A starter cord pulled hard: a ratchet that runs up, then the first explosions of the engine."""
    r, out = np.random.default_rng(seed), np.zeros(int(0.95 * SR))
    for k in range(15):
        c, i = tap(r.uniform(700, 1500) + k * 60, 0.006, 0.9, 6000, 0.05), int(0.25 * (k / 15) ** 0.7 * SR)
        out[i:i + len(c)] += c * (0.4 + 0.6 * k / 15)
    e, i = saw(0.66, 30, 84, seed), int(0.27 * SR)
    out[i:i + len(e)] += e[:len(out) - i]
    return norm(out)


def chain(seed=7, dur=0.7, n=15):
    """Iron links that run over an edge: many short dull clicks, close together, never on one pitch."""
    r, out = np.random.default_rng(seed), np.zeros(int(dur * SR))
    for k in range(n):
        c, i = tap(r.uniform(900, 2600), r.uniform(0.006, 0.02), 0.8, 7000, 0.10), int((k + r.uniform(0, 0.7)) / n * (dur - 0.12) * SR)
        out[i:i + len(c)] += c[:len(out) - i] * r.uniform(0.35, 1)
    return norm(out)


def winch(dur=1.1, seed=9):
    """A drum under load: ratchet teeth over a low rolling grind."""
    r, n = np.random.default_rng(seed), int(dur * SR)
    out = 0.5 * norm(band(n, 70, 340)) * (0.7 + 0.3 * np.sin(2 * np.pi * 11 * np.arange(n) / SR))
    for k in range(int(dur * 17)):
        c, i = tap(r.uniform(380, 620), 0.012, 0.8, 4200, 0.07), int((k / 17 + r.uniform(0, 0.006)) * SR)
        out[i:i + len(c)] += c[:len(out) - i] * r.uniform(0.6, 1)
    u = np.arange(n) / n
    return norm(out * np.minimum(1, u / 0.04) * np.minimum(1, (1 - u) / 0.15))


def shatter(seed=8, dur=1.3):
    """A pane breaks: one crack, then many small pieces of glass that fall."""
    r, out = np.random.default_rng(seed), np.zeros(int(dur * SR))
    n = int(0.09 * SR)
    out[:n] += norm(band(n, 1200, 9000)) * np.exp(-np.arange(n) / (0.012 * SR))
    for k in range(70):
        f, i = np.exp(r.uniform(np.log(2300), np.log(8200))), int((0.02 + 0.95 * r.random() ** 2.2) * (dur - 0.15) * SR)
        t = np.arange(int(0.09 * SR)) / SR
        c = np.sin(2 * np.pi * f * t) * np.exp(-t / r.uniform(0.006, 0.022)) * r.uniform(0.1, 0.55)
        out[i:i + len(c)] += c[:len(out) - i]
    return norm(out)


def domain(dur=2.2):
    """All air is pulled out of the room and one deep front of pressure stays."""
    n = int(dur * SR)
    t, u = np.arange(n) / SR, np.arange(n) / n
    k = 0.36
    suck = norm(band(n, 200, 5200)) * np.where(u < k, (u / k) ** 3.2, 0)
    low = np.sin(2 * np.pi * (31 * t + 1.2 * np.sin(2 * np.pi * 0.7 * t))) * np.where(u < k, 0, np.exp(-(u - k) * 3.6))
    air = norm(band(n, 60, 260)) * np.where(u < k, 0, np.exp(-(u - k) * 4.4))
    return norm(0.8 * suck + low + 0.7 * air)


def bubbles(dur, rate, lo, hi, env, rs):
    """Air rising in water: many tiny bubbles, small ones high and short, each climbing a little in pitch."""
    x = np.zeros(int(dur * SR) + SR // 8)
    for q in rs.uniform(0, dur, int(dur * rate)):
        f = np.exp(rs.uniform(np.log(lo), np.log(hi)))
        t = np.arange(int(SR * min(0.09, 16 / f))) / SR
        i = int(q * SR)
        x[i:i + len(t)] += np.sin(2 * np.pi * f * (t + 1.6 * t * t) + rs.uniform(0, 6)) * np.exp(-t * f * 0.28) * np.minimum(1, t * 3000) * env(q / dur) * rs.uniform(0.2, 1)
    return x


def splash(seed=1, dur=0.8, hi=5200):
    """Water hits something: a wet front, a low push, bubbles after it. Noise, no tone."""
    rs = np.random.default_rng(seed)
    n = int(dur * SR) + SR // 8
    u = np.arange(n) / (dur * SR)
    e = np.minimum(1, u * 40) * np.exp(-u * 5.5)
    k = lambda r: np.interp(np.arange(n), np.linspace(0, n, int(dur * r) + 3), rs.uniform(0.35, 1, int(dur * r) + 3))
    x = 0.55 * band(n, 500, hi) * k(14) * e + 0.9 * band(n, 110, 420) * k(8) * e
    return norm(x / np.abs(x).max() + 0.22 * norm(bubbles(dur, 260, 420, 3800, lambda q: np.exp(-q * 3), rs)))


def pour(seed=2, dur=1.6):
    """A thick stream that runs and stops."""
    rs = np.random.default_rng(seed)
    n = int(dur * SR) + SR // 8
    u = np.minimum(1, np.arange(n) / (dur * SR))
    e = np.clip(u / 0.12, 0, 1) * np.clip((1 - u) / 0.35, 0, 1)
    k = lambda r: np.interp(np.arange(n), np.linspace(0, n, int(dur * r) + 3), rs.uniform(0.35, 1, int(dur * r) + 3))
    x = band(n, 90, 620) * k(5) * e + 0.35 * band(n, 600, 3800) * k(9) * e
    return norm(x / np.abs(x).max() + 0.25 * norm(bubbles(dur, 120, 300, 3200, lambda q: min(1, q / 0.1) * min(1, (1 - q) / 0.3), rs)))


def drip(seed=3):
    """One drop lands."""
    rs = np.random.default_rng(seed)
    return norm(splash(seed, 0.22, 6000) * 0.6 + np.pad(norm(bubbles(0.16, 60, 700, 2600, lambda q: 1 - q, rs)), (0, SR))[:len(splash(seed, 0.22, 6000))] * 0.6)


def crush(s, rate=9000, bits=4):
    """8-bit version of a sound: held samples at a low rate, few volume steps. The envelope is
    followed first, so quiet tails keep their steps instead of vanishing. No new tone is added."""
    n = max(1, round(SR / rate))
    s = norm(np.asarray(s, dtype=float))
    held = np.repeat(s[::n], n)[:len(s)]
    win = np.ones(int(0.012 * SR)) / int(0.012 * SR)
    env = np.sqrt(np.convolve(held ** 2, win, "same")) * 1.8 + 1e-4
    q = 2 ** (bits - 1)
    return norm(np.round(np.clip(held / env, -1, 1) * q) / q * np.round(np.minimum(env, 1) * 15) / 15)


# ---------- fight sounds: recorded blows are short, dull and wide, never a tone ----------
def shaped(n, lo, hi, tau, slope=1.0, seed=0):
    """Noise through soft filter edges (12 dB an octave), so it sounds like a thing and not like a hiss."""
    r = np.random.default_rng(seed)
    X, f = np.fft.rfft(r.normal(size=n)), np.fft.rfftfreq(n, 1 / SR) + 1
    X *= 1 / (1 + (lo / f) ** 4) ** 0.5 / (1 + (f / hi) ** 4) ** 0.5 * f ** (-0.5 * slope)
    x = np.fft.irfft(X, n)
    return x / np.std(x) * np.exp(-np.arange(n) / SR / tau)


def warm(x, k=2.2):
    """Tape-like saturation: the blow gets dense instead of loud."""
    return np.tanh(norm(x) * k) / np.tanh(k)


def hit(seed=1, big=False):
    """A blow to the body: skin and cloth (4 ms), flesh (60 ms), a chest that gives way. Big: a second layer and a room."""
    n = int((0.55 if big else 0.30) * SR)
    t, r = np.arange(n) / SR, np.random.default_rng(seed + 50)
    f0 = r.uniform(82, 104) * (0.8 if big else 1)
    low = np.sin(2 * np.pi * np.cumsum(f0 * (0.45 + 0.9 * np.exp(-t / 0.022))) / SR) * np.exp(-t / (0.085 if big else 0.05))
    x = 0.9 * low + 0.34 * shaped(n, 140, 900, 0.040 if big else 0.028, 1, seed) + 0.17 * shaped(n, 900, 4200, 0.011, 0.6, seed + 1)
    d = int(r.uniform(0.012, 0.018) * SR)
    x[d:] += 0.12 * shaped(n - d, 300, 2600, 0.020, 0.8, seed + 2)
    x = warm(x, 3.0 if big else 2.4)
    return reverb(lp(x, 7000), 0.9, 1800, 0.30) if big else reverb(lp(x, 6500), 0.35, 2200, 0.14)


def swing(seed=1, dur=0.24, top=1900):
    """An arm or a stick through the air: the pitch of the wind rises and falls with the speed."""
    n = int(dur * SR)
    u, out = np.arange(n) / n, np.zeros(n)
    v = np.exp(-((u - 0.55) / 0.19) ** 2)
    for k in range(6):   # bands that open one after the other with the speed
        c = 260 * (top / 260) ** (k / 5)
        out += shaped(n, c * 0.7, c * 1.35, 9, 0, seed * 10 + k) * v ** (1 + k * 0.55) * (0.9 ** k)
    return norm(out)


def quake(seed=1):
    """Ground that breaks: a pressure wave, stone that cracks, rubble that settles, the harbour answers."""
    n = int(1.5 * SR)
    t, r = np.arange(n) / SR, np.random.default_rng(seed)
    x = np.sin(2 * np.pi * np.cumsum(34 + 62 * np.exp(-t / 0.05)) / SR) * np.exp(-t / 0.30) + 0.36 * shaped(n, 60, 480, 0.20, 1, seed) + 0.16 * shaped(n, 500, 3200, 0.05, 0.8, seed + 1)
    for _ in range(26):
        i = int((0.05 + 0.85 * r.random() ** 1.6) * SR)
        m = int(0.07 * SR)
        x[i:i + m] += shaped(m, r.uniform(180, 500), r.uniform(900, 2400), r.uniform(0.006, 0.016), 0.8, int(r.integers(1e6))) * 0.17 * r.uniform(0.3, 1) * np.exp(-i / SR / 0.6)
    return reverb(lp(warm(x, 2.6), 6000), 1.4, 1200, 0.32)


def land(seed=1):
    """Two boots on stone."""
    n = int(0.3 * SR)
    x = np.zeros(n)
    for i, g in ((0, 1), (int(0.034 * SR), 0.7)):
        m = n - i
        x[i:] += g * (np.sin(2 * np.pi * 74 * np.arange(m) / SR) * np.exp(-np.arange(m) / SR / 0.03) + 0.4 * shaped(m, 200, 1500, 0.022, 1, seed + i) + 0.10 * shaped(m, 1500, 5000, 0.03, 0.5, seed + i + 1))
    return reverb(warm(x, 2), 0.35, 2000, 0.14)


def iron(dur, times, gains, seed, tau=0.022):
    """Heavy links: every link is a dull knock with a very short ring, none of them the same."""
    r, n = np.random.default_rng(seed), int(dur * SR)
    out = np.zeros(n + SR // 4)
    for at, gn in zip(times, gains):
        m = int(0.12 * SR)
        t, i = np.arange(m) / SR, int(at * SR)
        k = 0.7 * shaped(m, 500, 3400, 0.007, 0.6, int(r.integers(1e6)))
        for _ in range(7):
            k += 0.30 * np.sin(2 * np.pi * r.uniform(700, 5200) * t + r.uniform(0, 6)) * np.exp(-t / (tau * r.uniform(0.4, 1.3)))
        out[i:i + m] += k * gn
    return reverb(lp(warm(out[:n], 1.6), 6500), 0.5, 2600, 0.16)


def chainrun(seed=1):
    r = np.random.default_rng(seed)
    t = np.cumsum(r.uniform(0.014, 0.034, 20))
    return iron(0.75, t, r.uniform(0.4, 1, 20) * np.linspace(1, 0.35, 20), seed)


def chaindrop(seed=1):
    r = np.random.default_rng(seed)
    t = np.sort(r.random(16) ** 2 * 0.42)
    x = iron(0.7, t, r.uniform(0.3, 1, 16) * np.exp(-t * 3.4), seed, 0.03)
    k = land(seed)
    x[:len(k)] += 0.8 * k[:len(x)]
    return norm(x)


def chainpull(seed=1):
    """A chain that goes tight: a creak of iron, one hard knock."""
    n = int(0.6 * SR)
    r, x = np.random.default_rng(seed), np.zeros(int(0.6 * SR))
    t = np.cumsum(r.uniform(0.018, 0.05, 11))
    a = iron(0.6, t, r.uniform(0.15, 0.4, 11), seed)[:n]
    b = iron(0.4, [0.0, 0.011], [1, 0.8], seed + 3, 0.05)
    x[:len(a)] += a
    x[:min(n, len(b))] += b[:n]
    return norm(x)


def surge(dur=2.2, seed=1):
    """A wall of water: it rolls up from below, breaks and runs out in foam."""
    r, n = np.random.default_rng(seed), int(dur * SR)
    u = np.arange(n) / n
    k = lambda q: np.interp(np.arange(n), np.linspace(0, n, int(dur * q)), r.uniform(0.6, 1, int(dur * q)))
    x = shaped(n, 40, 260, 99, 1, seed) * np.clip(u / 0.18, 0, 1) * np.clip((1 - u) / 0.6, 0, 1) * k(6) + 0.5 * shaped(n, 300, 2400, 99, 1, seed + 1) * np.clip((u - 0.06) / 0.2, 0, 1) * np.clip((1 - u) / 0.55, 0, 1) ** 1.4 * k(11) + 0.13 * shaped(n, 2400, 8000, 99, 0.6, seed + 2) * np.clip((u - 0.16) / 0.2, 0, 1) * np.clip((1 - u) / 0.6, 0, 1) ** 1.6 * k(19)
    return norm(x)


def fall(dur=0.42, seed=1):
    """Something large comes down: wind that gets lower and nearer and stops when it lands."""
    n = int(dur * SR)
    u = np.arange(n) / n
    return norm(shaped(n, 200, 900, 99, 0.6, seed) * u ** 2.2 + 0.7 * shaped(n, 700, 2600, 99, 0.4, seed + 1) * u ** 1.4 * (1 - u) ** 0.8)


# A list of (samples, level) is a family: mix.py rotates through the variants (no
# two the same in a row) and varies pitch and level a little on every event, so
# repeated cues never sound like one beep on loop. "pop" used to be a single
# 520-780 Hz sine bloop that the user heard as a cheap "tuut" on every reveal.
# Never use one tonal beep for repeated cues.
BANK = {
    "click": (click(), 0.30), "toggle": (toggle(), 0.30), "check": (check(), 0.26), "key": (key(), 0.15),
    "whoosh": (whoosh(), 0.11), "grab": (tone(900, 0.010), 0.18), "drop": (tone(700, 0.014), 0.16),
    "detent": (tone(5200, 0.0025, 0.1), 0.07), "move": (knock(420, 0.022), 0.34),
    "capture": (layered(knock(360, 0.03, 0.7), knock(300, 0.026), 0.022, 0.7), 0.36),
    "boing": (boing(), 0.26), "whistle_up": (slide_whistle(True), 0.14), "whistle_down": (slide_whistle(False), 0.14),
    "scribble": (scribble(), 0.16), "chime": (chime(), 0.14),
    # single sounds
    "tap": (tap(), 0.30), "snap": (snap(), 0.30), "paper": (paper(), 0.26), "swish": (swish(), 0.16),
    "tink": (tink(), 0.16), "type": (typekey(), 0.26), "thud": (thud(), 0.45), "impact": (impact(), 0.60),
    "riser": (riser(), 0.16), "shimmer": (shimmer(), 0.10), "bloop": (pop(), 0.22),
    # film sounds
    "lens": (lens(), 0.20), "rev": (rev(), 0.24), "sub": (sub(), 0.62), "settle": (settle(), 0.42), "grain": (grain(), 0.16),
    "air": [(air(), 0.17), (air(1.15, 200, 2400, 0.5), 0.18), (air(0.8, 420, 4200, 0.36), 0.15)],
    "glasstap": [(glasstap(2100), 0.15), (glasstap(1740, 0.07), 0.16), (glasstap(2480, 0.05), 0.14), (glasstap(1930, 0.055), 0.15)],
    "cloth": [(cloth(), 0.20), (cloth(0.28), 0.18), (cloth(0.42), 0.20)],
    "boom": [(boom(40), 0.66), (boom(46, 0.7), 0.6), (boom(36, 0.3), 0.66)],
    # anime
    "punch": [(punch(88, 1), 0.62), (punch(76, 2), 0.64), (punch(98, 3), 0.58)],
    "slash": [(slash(), 0.30), (slash(0.28, 2900, 11000), 0.28), (slash(0.42, 1900, 8200), 0.30)],
    "charge": (charge(), 0.34), "burst": (burst(), 0.60), "debris": [(debris(5), 0.26), (debris(8), 0.26)],
    "spark": [(spark(3), 0.20), (spark(9), 0.20), (spark(4, 0.3), 0.22)],
    "step": [(step(150, 1), 0.26), (step(132, 2), 0.26), (step(168, 3), 0.24)],
    "saw": [(saw(), 0.42), (saw(1.0, 58, 126, 5), 0.40), (saw(1.7, 40, 104, 6), 0.42)], "cord": (cord(), 0.5), "shatter": (shatter(), 0.42), "chain": [(chain(7), 0.30), (chain(17, 0.9, 20), 0.30), (chain(27, 0.5, 11), 0.30)], "winch": (winch(), 0.34), "domain": (domain(), 0.62),
    # anime, close combat (the quieter, fuller set: prefer it to punch, slash, slam and burst)
    "hit": [(hit(i), 0.62) for i in (1, 2, 3, 4)], "hitbig": [(hit(i, True), 0.80) for i in (5, 6, 7)], "swing": [(swing(1), 0.13), (swing(2, 0.28, 1500), 0.14), (swing(3, 0.21, 2300), 0.12), (swing(4, 0.32, 1300), 0.14)],
    "quake": [(quake(1), 0.85), (quake(2), 0.85)], "land": [(land(1), 0.34), (land(2), 0.34)], "chainrun": [(chainrun(1), 0.17), (chainrun(2), 0.17)], "chaindrop": [(chaindrop(1), 0.30), (chaindrop(2), 0.30)],
    "chainpull": [(chainpull(1), 0.24), (chainpull(2), 0.24)], "surge": (surge(), 0.50), "fall": [(fall(), 0.20), (fall(0.36, 2), 0.20)],
    "gust": [(gust(), 0.22), (gust(1.7), 0.22)], "heart": (heart(), 0.55),
    # water
    "splash": [(splash(1), 0.40), (splash(4, 0.6, 3800), 0.38), (splash(7, 1.1, 7000), 0.42)],
    "pour": [(pour(2), 0.26), (pour(5, 2.2), 0.26)], "drip": [(drip(3), 0.20), (drip(6), 0.20), (drip(9), 0.18)],
    # families
    "pop": [(tap(820), 0.30), (snap(), 0.28), (paper(), 0.26), (tink(), 0.15), (tap(1250, 0.01, 0.9), 0.28),
            (swish(0.14), 0.15), (typekey(), 0.24), (tap(560, 0.022, 0.5), 0.32)],
    "word": [(typekey(), 0.24), (tap(1000, 0.012, 0.8), 0.26), (paper(), 0.24), (snap(), 0.24),
             (tap(700, 0.018, 0.6), 0.28), (swish(0.12), 0.14)],
    "slam": [(slam(58), 0.55), (slam(66), 0.5), (slam(50), 0.55)],
    "glitch": [(glitch(1), 0.22), (glitch(2), 0.22), (glitch(5), 0.22)],
}


def lookup(name):
    """A bank entry by name; "bit:<name>" is the same sound bit-crushed (pixel style). None = unknown."""
    if name.startswith("bit:"):
        if name not in BANK:
            e = BANK.get(name[4:])
            if e is None:
                return None
            BANK[name] = [(crush(x), lvl) for x, lvl in e] if isinstance(e, list) else (crush(e[0]), e[1])
    return BANK.get(name)
