"""Build the 5x7 pixel font of the pixel style and write it into engine/pixelkit.js.

  python build_pixelfont.py            (needs fonttools; only when a glyph changes)

The glyphs are drawn below, one character per pixel. The result is one font with
two weights (400, and 700 = the same glyphs one pixel bolder) as WOFF data URLs, plus
the raw bitmaps for canvas drawing (CM.pixel.points). 10 pixels = 1 em, capitals are
7 pixels high, so a text needs about the same room as in Geist.
"""
import base64
import io
import json
import unicodedata
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

KIT = Path(__file__).resolve().parent.parent / "templates" / "engine" / "pixelkit.js"
U = 100          # font units per pixel
EM = 10 * U
ASC, DESC = 9, 2  # pixels above and below the baseline

# row 0 is the top of the capitals, row 6 sits on the baseline, rows 7-8 are descenders
G = {}


def add(ch, *rows, top=0):
    """rows as strings ('#' = pixel); top = the row of the first string"""
    G[ch] = {(x, y + top) for y, r in enumerate(rows) for x, c in enumerate(r) if c == "#"}


def grid(text, top=0):
    """several glyphs side by side: first line the characters, then the rows"""
    lines = [ln for ln in text.strip("\n").split("\n")]
    chars = lines[0].split()
    cols = [ln.split() for ln in lines[1:]]
    for i, ch in enumerate(chars):
        add(ch, *[row[i] for row in cols], top=top)


grid("""
A     B     C     D     E     F     G     H     I
.###. ####. .###. ####. ##### ##### .###. #...# ###
#...# #...# #...# #...# #.... #.... #...# #...# .#.
#...# #...# #.... #...# #.... #.... #.... #...# .#.
##### ####. #.... #...# ####. ####. #.### ##### .#.
#...# #...# #.... #...# #.... #.... #...# #...# .#.
#...# #...# #...# #...# #.... #.... #...# #...# .#.
#...# ####. .###. ####. ##### #.... .###. #...# ###
""")
grid("""
J     K     L    M     N     O     P     Q     R
..### #...# #... #...# #...# .###. ####. .###. ####.
...#. #..#. #... ##.## ##..# #...# #...# #...# #...#
...#. #.#.. #... #.#.# ##..# #...# #...# #...# #...#
...#. ##... #... #.#.# #.#.# #...# ####. #...# ####.
...#. #.#.. #... #...# #..## #...# #.... #.#.# #.#..
#..#. #..#. #... #...# #..## #...# #.... #..#. #..#.
.##.. #...# #### #...# #...# .###. #.... .##.# #...#
""")
grid("""
S     T     U     V     W     X     Y     Z
.#### ##### #...# #...# #...# #...# #...# #####
#.... ..#.. #...# #...# #...# #...# #...# ....#
#.... ..#.. #...# #...# #...# .#.#. .#.#. ...#.
.###. ..#.. #...# #...# #.#.# ..#.. ..#.. ..#..
....# ..#.. #...# #...# #.#.# .#.#. ..#.. .#...
....# ..#.. #...# .#.#. ##.## #...# ..#.. #....
####. ..#.. .###. ..#.. #...# #...# ..#.. #####
""")
grid("""
a     b     c     d     e     f    g     h     i j   k    l
..... #.... ..... ....# ..... ..## ..... #.... # ..# #... #.
..... #.... ..... ....# ..... .#.. ..... #.... . ... #... #.
.###. ####. .###. .#### .###. #### .#### ####. # ..# #..# #.
....# #...# #...# #...# #...# .#.. #...# #...# # ..# #.#. #.
.#### #...# #.... #...# ##### .#.. #...# #...# # ..# ##.. #.
#...# #...# #...# #...# #.... .#.. #...# #...# # ..# #.#. #.
.#### ####. .###. .#### .###. .#.. .#### #...# # ..# #..# .#
..... ..... ..... ..... ..... .... ....# ..... . ..# .... ..
..... ..... ..... ..... ..... .... .###. ..... . ##. .... ..
""")
grid("""
m     n     o     p     q     r    s     t    u     v     w     x     y     z
##.#. ####. .###. ####. .#### #.## .#### .#.. #...# #...# #...# #...# #...# #####
#.#.# #...# #...# #...# #...# ##.. #.... #### #...# #...# #.#.# .#.#. #...# ...#.
#.#.# #...# #...# #...# #...# #... .###. .#.. #...# #...# #.#.# ..#.. #...# ..#..
#.#.# #...# #...# #...# #...# #... ....# .#.. #...# .#.#. #.#.# .#.#. #...# .#...
#.#.# #...# .###. ####. .#### #... ####. ..## .#### ..#.. .#.#. #...# .#### #####
..... ..... ..... #.... ....# .... ..... .... ..... ..... ..... ..... ....# .....
..... ..... ..... #.... ....# .... ..... .... ..... ..... ..... ..... .###. .....
""", top=2)
G["t"] |= {(1, 1)}
grid("""
0     1     2     3     4     5     6     7     8     9
.###. ..#.. .###. ##### ...#. ##### ..##. ##### .###. .###.
#...# .##.. #...# ...#. ..##. #.... .#... ....# #...# #...#
#..## ..#.. ....# ..#.. .#.#. ####. #.... ...#. #...# #...#
#.#.# ..#.. ...#. ...#. #..#. ....# ####. ..#.. .###. .####
##..# ..#.. ..#.. ....# ##### ....# #...# ..#.. #...# ....#
#...# ..#.. .#... #...# ...#. #...# #...# ..#.. #...# ...#.
.###. .###. ##### .###. ...#. .###. .###. ..#.. .###. .##..
""")
grid("""
! ?     " '  (  )  [  ]  { }  < > / \\ | +     = *     # % & @ $ ^ ~ ` _
# .###. #.# # .# #. ## ## .## ##. ...# #... ....# #.... # ..... .... ..... .#.#. ##..# .##.. .###. ..#.. .#. ..... #. .....
# #...# #.# # #. .# #. .# .#. .#. ..#. .#.. ....# #.... # ..#.. .... #.#.# .#.#. ##..# #..#. #...# .#### #.# .#..# .# .....
# ....# ... . #. .# #. .# .#. .#. .#.. ..#. ...#. .#... # ..#.. #### .###. ##### ...#. #.#.. #.### #.#.. ... #.##. .. .....
# ...#. ... . #. .# #. .# #.. ..# #... ...# ..#.. ..#.. # ##### .... ##### .#.#. ..#.. .#... #.#.# .###. ... ..... .. .....
# ..#.. ... . #. .# #. .# .#. .#. .#.. ..#. .#... ...#. # ..#.. #### .###. ##### .#... #.#.# #.### ..#.# ... ..... .. .....
. ..... ... . #. .# #. .# .#. .#. ..#. .#.. #.... ....# # ..#.. .... #.#.# .#.#. #..## #..#. #.... ####. ... ..... .. .....
# ..#.. ... . .# #. ## ## .## ##. ...# #... #.... ....# # ..... .... ..... .#.#. #..## .##.# .###. ..#.. ... ..... .. #####
""")
for ch, rows, top in [
    (".", ["#"], 6), (",", [".#", "#."], 6), (":", ["#", ".", ".", "#"], 3), (";", [".#", "..", "..", ".#", "#."], 3),
    ("-", ["###"], 4), ("–", ["####"], 4), ("—", ["######"], 4), ("·", ["#"], 3), ("•", ["##", "##"], 3),
    ("…", ["#.#.#"], 6), ("°", ["###", "#.#", "###"], 0), ("×", ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"], 2),
    ("÷", ["..#..", ".....", "#####", ".....", "..#.."], 1), ("±", ["..#..", "#####", "..#..", ".....", "#####"], 2),
    ("−", ["#####"], 3), ("→", ["..#..", "...#.", "#####", "...#.", "..#.."], 1),
    ("←", ["..#..", ".#...", "#####", ".#...", "..#.."], 1), ("↑", ["..#..", ".###.", "#.#.#", "..#..", "..#..", "..#..", "..#.."], 0),
    ("↓", ["..#..", "..#..", "..#..", "..#..", "#.#.#", ".###.", "..#.."], 0),
    ("✓", ["......#", ".....##", "#...##.", "##.##..", ".###...", "..#...."], 0),
    ("✗", ["#...#", "##.##", ".###.", ".###.", "##.##", "#...#"], 1),
    ("♥", [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."], 1),
    ("★", ["...#...", "...#...", "#######", ".#####.", "..###..", ".##.##.", ".#...#."], 0),
    ("▶", ["#...", "##..", "###.", "####", "###.", "##..", "#..."], 0),
    ("€", ["..###", ".#...", "####.", ".#...", "####.", ".#...", "..###"], 0),
    ("£", ["..##.", ".#..#", ".#...", "###..", ".#...", ".#...", "#####"], 0),
    ("©", [".#####.", "#..##.#", "#.#...#", "#.#...#", "#..##.#", ".#####."], 1),
    ("ß", [".##..", "#..#.", "#.#..", "#..#.", "#...#", "#...#", "#.##."], 0),
    ("»", ["#..#..", ".#..#.", "..#..#", ".#..#.", "#..#.."], 2), ("«", ["..#..#", ".#..#.", "#..#..", ".#..#.", "..#..#"], 2),
    ("„", [".#.#", "#.#."], 6), ("“", [".#.#", "#.#."], 0), ("”", [".#.#", "#.#."], 0),
    ("‘", [".#", "#."], 0), ("’", [".#", "#."], 0), ("‚", [".#", "#."], 6),
    ("¡", ["#", ".", "#", "#", "#", "#", "#"], 0), ("¿", ["..#..", ".....", "..#..", ".#...", "#....", "#...#", ".###."], 0),
]:
    add(ch, *rows, top=top)

# accents: two rows above the letter
ACC = {"dia": [".#.#.", "....."], "acute": ["...#.", "..#.."], "grave": [".#...", "..#.."], "circ": ["..#..", ".#.#."],
       "tilde": [".##.#", "....."], "ring": [".###.", ".#.#."]}
I5 = {(2, y) for y in range(2, 7)}
DOTS = {}         # letter with two dots -> its base
for base, marks in {"a": "àáâãäå", "e": "èéêë", "o": "òóôõö", "u": "ùúûü", "n": "ñ", "i": "ìíîï", "y": "ý",
                    "A": "ÀÁÂÃÄÅ", "E": "ÈÉÊË", "O": "ÒÓÔÕÖ", "U": "ÙÚÛÜ", "N": "Ñ"}.items():
    for ch in marks:
        kind = {"̀": "grave", "́": "acute", "̂": "circ", "̃": "tilde", "̈": "dia", "̊": "ring"}[unicodedata.normalize("NFD", ch)[1]]
        up = base.isupper()
        if kind == "dia":
            DOTS[ch] = base
        body = I5 if base == "i" else G[base]
        G[ch] = set(body) | {(x, y + (-2 if up else 0)) for y, r in enumerate(ACC[kind]) for x, c in enumerate(r) if c == "#"}
for ch, base in (("ç", "c"), ("Ç", "C")):
    G[ch] = set(G[base]) | {(2, 7), (1, 8)}

DIGITS = set("0123456789")

# letters that clog when they are simply made one pixel bolder
BOLD = {ch: {(x, y + top) for y, r in enumerate(rows) for x, c in enumerate(r) if c == "#"} for ch, top, rows in [
    ("G", 0, [".#####", "##....", "##....", "##.###", "##..##", "##..##", ".#####"]),
    ("0", 0, [".####.", "##..##", "##..##", "##..##", "##..##", "##..##", ".####."]),
    ("m", 2, ["#######.", "##.##.##", "##.##.##", "##.##.##", "##.##.##"]),
    ("w", 2, ["##....##", "##.##.##", "##.##.##", "########", ".##..##."]),
    ("M", 0, ["##...##", "###.###", "#######", "##.#.##", "##...##", "##...##", "##...##"]),
    ("W", 0, ["##...##", "##...##", "##...##", "##.#.##", "#######", "###.###", "##...##"]),
    ("N", 0, ["##..##", "###.##", "######", "##.###", "##..##", "##..##", "##..##"]),
    ("%", 0, ["##....#", "##...##", "....##.", "...##..", "..##...", "##...##", "#....##"]),
    ("#", 0, [".##.##.", "#######", ".##.##.", ".##.##.", ".##.##.", "#######", ".##.##."]),
    ("@", 0, [".######.", "##....##", "##.##.##", "##.##.##", "##.####.", "##......", ".######."]),
    ("&", 0, [".###...", "##.##..", ".###...", "####.##", "##.###.", "##..##.", ".###.##"]),
    ("$", 0, ["..##..", ".#####", "##....", ".####.", "....##", "#####.", "..##.."]),
    ("*", 1, ["##.#.##", ".#####.", "#######", ".#####.", "##.#.##"]),
    ("\u00d7", 2, ["##..##", ".####.", "..##..", ".####.", "##..##"]),
    ("x", 2, ["##..##", ".####.", "..##..", ".####.", "##..##"]),
]}


def place(ch):
    """(pixels from x = 0, advance): proportional, figures always six wide (counters do not jitter)"""
    px = G[ch]
    if ch in DIGITS:
        return px, 6
    x0 = min(x for x, _ in px)
    return {(x - x0, y) for x, y in px}, max(x for x, _ in px) - x0 + 2


def bolder(ch):
    """(pixels, advance) of the 700 weight"""
    if ch in BOLD:
        return BOLD[ch], max(x for x, _ in BOLD[ch]) + 2
    if ch in DOTS:      # the dots stay two dots: one above each side of the bold letter
        px, adv = bolder(DOTS[ch])
        if DOTS[ch] == "i":
            px, adv = {(x, y) for x in (2, 3) for y in range(2, 7)}, 7
        w, top = max(5, *(x + 1 for x, _ in px)), -2 if DOTS[ch].isupper() else 0
        if DOTS[ch] == "i":
            w = 6
        return px | {(x, top) for x in (0, 1, w - 2, w - 1)}, max(adv, w + 1)
    px, adv = place(ch)
    return px | {(x + 1, y) for x, y in px}, adv + 1


def outline(px):
    """contours around the pixel set (holes run the other way)"""
    edges = {}
    for x, y in px:
        t, b = (7 - y) * U, (6 - y) * U
        l, r = x * U, (x + 1) * U
        for (a, c, n) in (((l, b), (l, t), (x - 1, y)), ((l, t), (r, t), (x, y - 1)), ((r, t), (r, b), (x + 1, y)), ((r, b), (l, b), (x, y + 1))):
            if n not in px:
                edges.setdefault(a, []).append(c)
    out = []
    while edges:
        start = next(iter(edges))
        cur, prev, path = start, None, []
        while True:
            nxt = edges[cur]
            if len(nxt) > 1 and prev:   # two pixels touch at a corner: turn right, so they stay two contours
                d = (cur[0] - prev[0], cur[1] - prev[1])
                nxt.sort(key=lambda q: -(d[1] * (q[0] - cur[0]) - d[0] * (q[1] - cur[1])))
            q = nxt.pop(0)
            if not nxt:
                del edges[cur]
            path.append(cur)
            prev, cur = cur, q
            if cur == start:
                break
        n = len(path)
        out.append([p for i, p in enumerate(path)
                    if not ((path[i - 1][0] == p[0] == path[(i + 1) % n][0]) or (path[i - 1][1] == p[1] == path[(i + 1) % n][1]))])
    return out


def font(weight):
    names, cmap, glyf, hmtx = [".notdef", "space"], {32: "space", 0xA0: "space"}, {}, {}
    empty = TTGlyphPen(None).glyph()
    glyf[".notdef"], hmtx[".notdef"] = empty, (6 * U, 0)
    glyf["space"], hmtx["space"] = empty, (4 * U, 0)
    for ch in sorted(G):
        px, adv = bolder(ch) if weight == 700 else place(ch)
        pen = TTGlyphPen(None)
        for path in outline(px):
            pen.moveTo(path[0])
            for p in path[1:]:
                pen.lineTo(p)
            pen.closePath()
        nm = f"u{ord(ch):04X}"
        names.append(nm)
        cmap[ord(ch)] = nm
        glyf[nm] = pen.glyph()
        hmtx[nm] = (adv * U, min(x for x, _ in px) * U)
    fb = FontBuilder(EM, isTTF=True)
    fb.setupGlyphOrder(names)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyf)
    fb.setupHorizontalMetrics(hmtx)
    fb.setupHorizontalHeader(ascent=ASC * U, descent=-DESC * U)
    fb.setupNameTable({"familyName": "Claudemotion Pixel", "styleName": "Bold" if weight == 700 else "Regular"})
    fb.setupOS2(sTypoAscender=ASC * U, sTypoDescender=-DESC * U, sTypoLineGap=0, usWinAscent=ASC * U, usWinDescent=DESC * U, usWeightClass=weight)
    fb.setupPost()
    fb.font.flavor = "woff"
    buf = io.BytesIO()
    fb.save(buf)
    return base64.b64encode(buf.getvalue()).decode()


def main():
    # bitmaps for canvas text: [advance, then one number per row from -2 to 8], the leftmost pixel is the highest of 9 bits
    def bitmap(px, adv):
        return [adv] + [sum(256 >> x for x, yy in px if yy == y) for y in range(-2, 9)]
    maps = {w: {" ": [4], **{ch: bitmap(*f(ch)) for ch in sorted(G)}} for w, f in ((400, place), (700, bolder))}
    data = (f"  const FONT = {{\n    400: '{font(400)}',\n    700: '{font(700)}',\n  }};\n"
            f"  const GLYPHS = {json.dumps(maps, ensure_ascii=False, separators=(',', ':'))};\n")
    s = KIT.read_text(encoding="utf-8")
    a, b = "  /* <pixelfont> generated by scripts/build_pixelfont.py */\n", "  /* </pixelfont> */\n"
    i, j = s.index(a) + len(a), s.index(b)
    KIT.write_text(s[:i] + data + s[j:], encoding="utf-8", newline="\n")
    print(f"{len(G)} glyphs, {len(data) // 1024} KB -> {KIT}")


if __name__ == "__main__":
    main()
