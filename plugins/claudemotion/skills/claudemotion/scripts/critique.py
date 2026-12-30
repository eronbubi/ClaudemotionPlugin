"""Looks at a page the way a strict art director does and lists what is wrong, with times.

  python critique.py --page video.html [--mode long|short] [--w W --h H] [--query ...] [--out out] [--ultra]
                     [--every 0.25] [--from S] [--to S]

Run it after the first build and after every change, before the full render. It seeks through the page and
checks what eyes miss on small contact sheets:
  text     too small to read, cut off by the frame, two texts on top of each other, gone before it can be read
  frame    mostly empty pictures, nothing moving for too long
  rhythm   everything starting at once, flashes that hurt (more than 3 a second)
  figures  (anime) fighters who stand in a pose instead of moving: the slide-show look
  color    too many loud colors at once, glow on everything
Text is measured where it is drawn: HTML, SVG and canvas, also inside the frames of a director page.

Writes <out>/critique.json and <out>/critique.png (the worst moments, marked). Exit code 1 if something must
be fixed. --ultra uses the stricter limits of references/ultra-max.md. A finding can be a decision (a word
cropped on purpose): then say so, do not silence the tool.
"""
import argparse
import io
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
import render  # noqa: E402

HOOK = r"""
(() => {
  /* record every text drawn on a canvas: string, size on screen, box, opacity */
  const rec = (window.__txt = []), P = CanvasRenderingContext2D.prototype;
  for (const fn of ['fillText', 'strokeText']) {
    const old = P[fn];
    P[fn] = function (s, x, y, m) {
      try {
        const str = String(s); if (str.trim() && rec.length < 6000) {
          const t = this.getTransform(), k = Math.sqrt(Math.abs(t.a * t.d - t.b * t.c)), me = this.measureText(str), px = parseFloat((this.font.match(/([\d.]+)px/) || [0, 0])[1]);
          const L = x - me.actualBoundingBoxLeft, R = x + me.actualBoundingBoxRight, U = y - me.actualBoundingBoxAscent, D = y + me.actualBoundingBoxDescent;
          const q = [[L, U], [R, U], [R, D], [L, D]].map(([a, b]) => [t.a * a + t.c * b + t.e, t.b * a + t.d * b + t.f]);
          const st = fn === 'fillText' ? this.fillStyle : this.strokeStyle; let a = this.globalAlpha; const c = typeof st === 'string' && st.match(/rgba\([^)]*,\s*([\d.]+)\)/); if (c) a *= +c[1];
          rec.push({ s: str, px: px * k, x0: Math.min(...q.map(p => p[0])), y0: Math.min(...q.map(p => p[1])), x1: Math.max(...q.map(p => p[0])), y1: Math.max(...q.map(p => p[1])), a, cw: this.canvas.width, ch: this.canvas.height });
        }
      } catch (e) { /* never disturb the page */ }
      return m === undefined ? old.call(this, s, x, y) : old.call(this, s, x, y, m);
    };
  }
})();
"""

GRAB = r"""
([W, H]) => {
  const out = [];
  const walk = (win, ox, oy, k, op0) => {
    const doc = win.document, rec = win.__txt || [];
    const last = new Map();                                          /* motion blur draws the same text several times */
    for (const r of rec) { const f = (W * k) / r.cw; if (Math.abs(r.cw / r.ch - W / H) > 0.02 || r.cw < W * 0.45) continue; last.set(r.s + '|' + Math.round(r.y0 / 40) + '|' + Math.round(r.x0 / 40), { s: r.s, px: r.px * f, x0: ox + r.x0 * f, y0: oy + r.y0 * f, x1: ox + r.x1 * f, y1: oy + r.y1 * f, a: r.a * op0, src: 'canvas' }); }
    out.push(...last.values());
    const tw = doc.createTreeWalker(doc.body || doc, NodeFilter.SHOW_TEXT), rg = doc.createRange();
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const s = n.nodeValue.replace(/\s+/g, ' ').trim(), p = n.parentElement; if (!s || !p || /^(SCRIPT|STYLE|TITLE)$/.test(p.tagName)) continue;
      let op = op0, hid = false, sc = k; for (let e = p; e && e.nodeType === 1; e = e.parentElement) { const c = win.getComputedStyle(e); if (c.display === 'none' || (e === p && c.visibility === 'hidden')) { hid = true; break; } op *= +c.opacity; }
      if (hid || op < 0.05) continue; rg.selectNodeContents(n); const r = rg.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
      const cs = win.getComputedStyle(p), fs = parseFloat(cs.fontSize), lh = r.height / Math.max(1, Math.round(r.height / Math.max(1, fs * 1.6 * (p.getBoundingClientRect().width / Math.max(1, p.offsetWidth || p.getBoundingClientRect().width)))));
      sc = p.offsetWidth ? p.getBoundingClientRect().width / p.offsetWidth : 1; const al = cs.color.match(/rgba\([^)]*,\s*([\d.]+)\)/);
      out.push({ s, px: fs * sc * k, x0: ox + r.left * k, y0: oy + r.top * k, x1: ox + r.right * k, y1: oy + r.bottom * k, a: op * (al && cs.webkitBackgroundClip !== 'text' ? +al[1] : 1), src: 'html' });
    }
    for (const f of doc.querySelectorAll('iframe')) { let op = op0; for (let e = f; e && e.nodeType === 1; e = e.parentElement) { const c = win.getComputedStyle(e); if (c.visibility === 'hidden' || c.display === 'none') op = 0; op *= +c.opacity; } if (op < 0.05) continue; const r = f.getBoundingClientRect(); walk(f.contentWindow, ox + r.left * k, oy + r.top * k, k * r.width / f.offsetWidth, op); }
  };
  walk(window, 0, 0, 1, 1); return out;
}
"""
CLEAR = "(() => { const c = w => { if (w.__txt) w.__txt.length = 0; for (const f of w.document.querySelectorAll('iframe')) c(f.contentWindow); }; c(window); })()"


def spans(times, step):
    """Group sample times into ranges."""
    out = []
    for t in sorted(times):
        if out and t - out[-1][1] <= step * 1.6:
            out[-1][1] = t
        else:
            out.append([t, t])
    return out


def regions(mask):
    """Count separate moving places in a grid of changed cells (4-neighbours, at least two cells)."""
    seen = np.zeros_like(mask, bool)
    h, w = mask.shape
    n = 0
    for y in range(h):
        for x in range(w):
            if mask[y, x] and not seen[y, x]:
                stack, size = [(y, x)], 0
                seen[y, x] = True
                while stack:
                    cy, cx = stack.pop()
                    size += 1
                    for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                        if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = True
                            stack.append((ny, nx))
                n += size >= 2
    return n


FIGHT = """([a, b, n]) => { const R = [], H = window.ANIME.shots.filter(s => (s.hits || []).some(h => h.sound !== null)); if (H.length < 3) return null;
  const S = window.ANIME.shots, i0 = S.findIndex(s => s.beat && H.includes(s)), i1 = S.lastIndexOf(H.filter(s => S.slice(S.indexOf(s)).length > 1).pop()), t0 = Math.max(a, S[Math.max(0, i0)].t), t1 = Math.min(b, (S[i1 + 1] || { t: b }).t);
  for (let t = t0; t < t1; t += 1 / n) { CM.anime.record = []; window.seek(t); R.push([t, CM.anime.record]); } CM.anime.record = null; return R; }"""


def fighters(browser, a, ratio, T):
    """Joints of every figure, 12 times a second, in the shots of a fight. Returns [(time, how much the liveliest figure moved its
    limbs), ...]; the measure is the mean way of hands, knees, feet and head around the hip, in figure heights per 1/12 s."""
    pg = browser.new_page(viewport={"width": 480, "height": int(480 * ratio)})
    pg.goto(Path(a.page).resolve().as_uri() + f"?mode={a.fmt}&w=480&h={int(480 * ratio)}" + (("&" + a.query) if a.query else ""), wait_until="networkidle")
    pg.evaluate("window.ready")
    R = pg.evaluate(FIGHT, [a.frm, min(a.to or T, T), 12])
    pg.close()
    out, prev = [], {}
    for t, rec in R or []:
        now, best = {}, None
        for q in rec:
            J = np.array(q["J"], float)
            now[(q["who"], q["i"])] = (J[:-1] - J[-1]) / (900 * q["s"])
        for k, J in now.items():
            if k in prev:
                best = max(best or 0.0, float(np.linalg.norm(J - prev[k], axis=1).mean()))
        prev = now
        if best is not None:
            out.append((round(t, 3), best))
    return out


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--page", required=True)
    ap.add_argument("--mode", dest="fmt", choices=["short", "long"], default="long")
    ap.add_argument("--w", type=int)
    ap.add_argument("--h", type=int)
    ap.add_argument("--query", default="")
    ap.add_argument("--out", default="out")
    ap.add_argument("--every", type=float, default=0.25)
    ap.add_argument("--from", dest="frm", type=float, default=0.0)
    ap.add_argument("--to", type=float)
    ap.add_argument("--ultra", action="store_true")
    ap.add_argument("--gl", choices=["auto", "gpu", "cpu"], default="auto")
    a = ap.parse_args()
    a.fast, a.scale = False, 1.0
    render.A = a
    W, H = render.size()
    side = min(W, H)
    tall = H > W * 1.2
    # smallest readable text: a phone shows a 1080 px wide picture about 7 cm wide
    min_px = side * (0.030 if tall else 0.024) * (1.12 if a.ultra else 1.0)
    lim = dict(empty=0.30 if not a.ultra else 0.38, still=1.4 if not a.ultra else 0.9, overlap=0.12, clip=0.04)
    with sync_playwright() as p:
        w, h = W, H
        browser = p.chromium.launch(args=["--force-color-profile=srgb", "--disable-lcd-text", "--font-render-hinting=none"] + render.gl_args() + render.file_args())
        page = browser.new_page(viewport={"width": w, "height": h})
        page.add_init_script(HOOK)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)[:200]))
        page.goto(Path(a.page).resolve().as_uri() + f"?mode={a.fmt}&w={w}&h={h}" + (("&" + a.query) if a.query else ""), wait_until="networkidle")
        if not page.evaluate("window.ready"):
            sys.exit("The page is not ready (fonts?).")
        T = render.value(page, "T")
        ts = np.arange(a.frm + min(0.1, a.every / 2), min(a.to or T, T), a.every)
        small, clipped, over, texts, fill, moves, lum, loud, glowing, keep, life, movers = {}, {}, {}, {}, [], [], [], [], [], {}, [], []
        prev = None
        for t in ts:
            page.evaluate(CLEAR)
            png = render.shot(page, float(t))
            tx = [q for q in page.evaluate(GRAB, [W, H]) if q["a"] > 0.3 and q["x1"] > 0 and q["x0"] < W and q["y1"] > 0 and q["y0"] < H]
            im = Image.open(io.BytesIO(png)).convert("RGB")
            sm = im.resize((round(320 * W / max(W, H)), round(320 * H / max(W, H))), Image.BILINEAR)
            keep[float(t)] = im.resize((W // 3, H // 3), Image.BILINEAR)
            arr = np.asarray(sm).astype(np.float32)
            g = arr.mean(2)
            # share of the frame where something is: cells that have detail or differ from the most common shade
            c = 10
            gg = g[:g.shape[0] // c * c, :g.shape[1] // c * c].reshape(g.shape[0] // c, c, -1, c).swapaxes(1, 2)
            cell, dev = gg.mean((2, 3)), gg.std((2, 3))
            hist, ed = np.histogram(cell, bins=26, range=(0, 256))
            base = ed[int(np.argmax(hist))] + 5
            busy = (dev > 5.0) | (np.abs(cell - base) > 20)
            fill.append(float(busy.mean()))
            moves.append(0.0 if prev is None else float(np.percentile(np.abs(g - prev), 99)))
            # life: how much of the picture changes between two moments, and in how many separate places
            if prev is not None:
                k = 8
                gy, gx = g.shape[0] // k, g.shape[1] // k
                dd = np.abs(g - prev)[:gy * k, :gx * k].reshape(gy, k, gx, k).mean((1, 3)) > 4
                life.append(float(dd.mean()))
                movers.append(regions(dd))
            lum.append(float(g.mean()))
            prev = g
            mx, mn = arr.max(2), arr.min(2)
            sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0)
            strong = (sat > 0.55) & (mx > 120)
            hue = np.asarray(sm.convert("HSV"))[..., 0][strong]
            hh = np.histogram(hue, bins=12, range=(0, 256))[0] / max(1, g.size)
            loud.append(int((hh > 0.02).sum()))
            soft_glow = strong & (np.abs(np.gradient(g)[0]) + np.abs(np.gradient(g)[1]) < 10) & (np.abs(np.gradient(g)[0]) + np.abs(np.gradient(g)[1]) > 1.2)
            glowing.append(float(soft_glow.mean()) if base < 40 else 0.0)
            for q in tx:
                key = q["s"][:48]
                texts.setdefault(key, []).append(float(t))
                if q["px"] < min_px and q["a"] > 0.45:
                    e = small.setdefault(key, [q["px"], [], q])
                    e[0] = max(e[0], q["px"])
                    e[1].append(float(t))
                bw, bh = q["x1"] - q["x0"], q["y1"] - q["y0"]
                out_x = max(0, -q["x0"]) + max(0, q["x1"] - W)
                out_y = max(0, -q["y0"]) + max(0, q["y1"] - H)
                if (out_x > lim["clip"] * bw and out_x > 4) or (out_y > 0.15 * bh and out_y > 4):
                    clipped.setdefault(key, [[], q])[0].append(float(t))
            big = [q for q in tx if q["a"] > 0.5]
            for i, q in enumerate(big):
                for r in big[i + 1:]:
                    if q["s"] == r["s"] or q["s"] in r["s"] or r["s"] in q["s"]:
                        continue
                    if len(q["s"].strip()) <= 1 and len(r["s"].strip()) <= 1:   # letters of one word drawn one by one (italics lean into each other)
                        continue
                    ix = min(q["x1"], r["x1"]) - max(q["x0"], r["x0"])
                    # boxes of type are taller than its ink: compare the middle 70 %
                    iy = min(q["y1"] - 0.15 * (q["y1"] - q["y0"]), r["y1"] - 0.15 * (r["y1"] - r["y0"])) - max(q["y0"] + 0.15 * (q["y1"] - q["y0"]), r["y0"] + 0.15 * (r["y1"] - r["y0"]))
                    if ix > 0 and iy > 0:
                        area = min((q["x1"] - q["x0"]) * (q["y1"] - q["y0"]), (r["x1"] - r["x0"]) * (r["y1"] - r["y0"]))
                        if ix * iy > lim["overlap"] * area:
                            over.setdefault((q["s"][:32], r["s"][:32]), [[], q, r])[0].append(float(t))
        stiff = page.evaluate("!!(window.CM && CM.anime && window.ANIME)") and fighters(browser, a, h / w, T)
        browser.close()

    st, rep, marks = a.every, [], []

    def add(level, kind, times, text, boxes=(), least=0):
        for s0, s1 in spans(times, st):
            if s1 - s0 < least - 1e-6:   # passing through, for example during a camera move
                continue
            rep.append(dict(level=level, kind=kind, start=round(s0, 2), end=round(s1, 2), text=text))
        if times:
            marks.append((level, sorted(times)[len(times) // 2], kind, boxes))

    for e in errors[:3]:
        add("must", "script error", [0.0], e)
    for k, (px, tt, q) in sorted(small.items(), key=lambda e: e[1][0]):
        if len(tt) * st >= 0.3:
            add("must" if px < 0.8 * min_px else "should", "small text", tt, f'"{k}" is {px:.0f} px high, at least {min_px:.0f} px', [q])
    for k, (tt, q) in clipped.items():
        if len(tt) * st >= 0.45:
            add("must", "cut off", tt, f'"{k}" runs out of the frame', [q], 0.25)
    for (k1, k2), (tt, q, r) in over.items():
        if len(tt) * st >= 0.45:
            add("must", "overlap", tt, f'"{k1}" lies on "{k2}"', [q, r], 0.25)
    # text that is being typed or counted shows many short-lived versions of one line: judge the line, not each version
    norm = lambda k: re.sub(r"\s+", " ", re.sub(r"[0-9\u25ae\u25af\u2588]+", "#", k)).strip()
    whole = {}
    for k, tt in texts.items():
        whole.setdefault(norm(k), set()).update(tt)
    for k, tt in texts.items():
        if any(o != k and o.startswith(k.rstrip()) for o in texts) or len(whole[norm(k)]) > len(tt):
            continue
        # the finished line was read while it was typed: count from its first letter
        tt = sorted(set(tt).union(*[set(v) for o, v in texts.items() if o != k and len(o) >= 3 and k.startswith(o.rstrip())]))
        words = len(k.split())
        need = 0.35 + 0.22 * words
        if words >= 3 and len(tt) * st + st < need and k not in small:
            add("should", "too short", tt, f'"{k}" is on screen about {len(tt) * st:.1f} s, reading needs {need:.1f} s')
    f, mv = np.array(fill), np.array(moves)
    tt = [float(t) for t, v in zip(ts, f) if v < lim["empty"]]
    for s0, s1 in spans(tt, st):
        if s1 - s0 + st >= 0.9:
            i = [k for k, t in enumerate(ts) if s0 <= t <= s1]
            add("must" if f[i].mean() < 0.6 * lim["empty"] else "should", "empty frame", [float(ts[k]) for k in i], f"only {100 * f[i].mean():.0f} % of the picture is used; make the subject bigger or give it a place")
    # alive: in the reference the user prefers, about a quarter of the picture changes every 0.25 s,
    # in five places at once; the weaker one changed half as much, in three places, in bursts
    lf, mo = np.array(life or [0.0]), np.array(movers or [0])
    tt = [float(t) for t, l, m in zip(ts[1:], lf, mo) if (m < 2 and l < 0.35) or l < 0.03]
    for s0, s1 in spans(tt, st):
        if s1 - s0 + st >= (0.75 if a.ultra else 1.0):
            add("should", "lifeless", [t for t in tt if s0 <= t <= s1], f"only {int(np.median(mo[[k for k, t in enumerate(ts[1:]) if s0 <= t <= s1]]))} thing(s) move for {s1 - s0 + st:.1f} s; let at least three live at once (the main action, something that idles, light or camera) and let things react to each other")
    if len(life) > 8 and (np.median(lf) < (0.18 if a.ultra else 0.12) or (np.median(mo) < 3 and np.median(lf) < 0.35)):
        add("must" if a.ultra else "should", "not alive", [float(ts[1 + int(np.argmin(lf))])], f"the picture lives too little: {100 * np.median(lf):.0f} % changes per step in {np.median(mo):.0f} place(s) (aim: 20 % or more, in 4 or more places)")
    tt = [float(t) for t, v in zip(ts[1:], mv[1:]) if v < 1.2]
    for s0, s1 in spans(tt, st):
        if s1 - s0 + st >= lim["still"]:
            add("should", "dead time", [t for t in tt if s0 <= t <= s1], f"nothing moves for {s1 - s0 + st:.1f} s; a hold needs a slow push or light that travels")
    if stiff:
        v = np.array([q for _, q in stiff])
        held = [t for t, q in stiff if q < 0.010]
        share = len(held) / len(v)
        print(f"figures: limbs stand still in {100 * share:.0f} % of the fight (aim: under 15 %), median movement {100 * np.median(v):.1f} % of the body height per 1/12 s")
        if share > 0.25 and len(v) >= 48:   # a short cutout says nothing about the whole fight
            add("must", "slide show", [held[len(held) // 2]], f"the fighters hold a pose for {100 * share:.0f} % of the fight; write it with CM.anime.move, a new key every 0.2 to 0.4 s, instead of one pose per shot")
        for s0, s1 in spans(held, 1 / 12):
            if s1 - s0 >= 0.5:
                add("must", "stiff", [t for t in held if s0 <= t <= s1][:1], f"nobody moves a limb for {s1 - s0 + 1 / 12:.1f} s")
    L = np.array(lum)
    jumps = [float(ts[i]) for i in range(1, len(L)) if abs(L[i] - L[i - 1]) > 60]
    for s0, s1 in spans(jumps, st):
        n = sum(s0 <= t <= s1 for t in jumps)
        if n >= 4:
            add("must", "flashes", [t for t in jumps if s0 <= t <= s1], f"{n} hard light changes in {s1 - s0 + st:.1f} s")
    if np.mean(np.array(loud) >= 5) > 0.35:
        add("should", "colors", [float(ts[int(np.argmax(loud))])], f"{int(np.median(loud))} loud hues at once in much of the video; pick one, at most two")
    if np.mean(np.array(glowing) > 0.10) > 0.4:
        add("should", "glow", [float(ts[int(np.argmax(glowing))])], "colored glow on dark in much of the video: the classic AI look; use light with a direction and real material")
    order = {"must": 0, "should": 1}
    # one line per problem and moment, not per word
    merged = []
    for r in sorted(rep, key=lambda r: (order[r["level"]], r["kind"], r["start"])):
        m = merged[-1] if merged else None
        if m and r["kind"] in ("small text", "cut off", "too short") and m["kind"] == r["kind"] and m["level"] == r["level"] and r["start"] <= m["end"] + st:
            m["end"] = max(m["end"], r["end"])
            m["n"] += 1
            if m["n"] <= 4:
                m["text"] += "; " + r["text"]
            continue
        merged.append({**r, "n": 1})
    for m in merged:
        if m["n"] > 4:
            m["text"] += f" (and {m['n'] - 4} more)"
    rep[:] = merged
    rep.sort(key=lambda r: (order[r["level"]], r["start"]))
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / "critique.json").write_text(json.dumps(dict(min_px=round(min_px, 1), seconds=round(T, 2), filled=round(float(f.mean()), 3), life=round(float(np.median(lf)), 3), movers=float(np.median(mo)), life_curve=[[round(float(t), 2), round(float(l), 3), int(m)] for t, l, m in zip(ts[1:], lf, mo)], findings=rep), indent=1, ensure_ascii=False), encoding="utf-8")
    marks.sort(key=lambda m: order[m[0]])
    if marks:
        sel, iw, ih = marks[:12], W // 3, H // 3
        cols = 6 if tall else 4
        sheet = Image.new("RGB", (cols * (iw // 2 + 6), ((len(sel) - 1) // cols + 1) * (ih // 2 + 24)), "#15171b")
        for i, (lv, t, kind, boxes) in enumerate(sel):
            key = min(keep, key=lambda k: abs(k - t))
            pic = keep[key].copy()
            d = ImageDraw.Draw(pic)
            for q in boxes:
                d.rectangle([q["x0"] / 3 - 3, q["y0"] / 3 - 3, q["x1"] / 3 + 3, q["y1"] / 3 + 3], outline="#FF3B30" if lv == "must" else "#FFCC00", width=3)
            x, y = (i % cols) * (iw // 2 + 6), (i // cols) * (ih // 2 + 24)
            sheet.paste(pic.resize((iw // 2, ih // 2)), (x, y + 18))
            ImageDraw.Draw(sheet).text((x + 2, y + 4), f"{t:.2f} s  {kind}", fill="#FF6B60" if lv == "must" else "#FFD84D")
        sheet.save(out / "critique.png")
    must = sum(r["level"] == "must" for r in rep)
    print(f"{len(ts)} moments of {T:.1f} s, picture used {100 * f.mean():.0f} % on average, smallest text allowed {min_px:.0f} px")
    print(f"alive: {100 * np.median(lf):.0f} % of the picture changes per {st:.2f} s, in {np.median(mo):.0f} separate places (median; aim 20 % and 4)")
    print(f"{must} must be fixed, {len(rep) - must} should be fixed" + (f" -> {out / 'critique.png'}" if marks else ""))
    for r in rep[:60]:
        print(f"  {r['level']:6} {r['start']:6.2f}-{r['end']:.2f} s  {r['kind']:12} {r['text']}")
    sys.exit(1 if must else 0)


if __name__ == "__main__":
    main()
