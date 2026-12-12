"""Research free stock clips and bring them into a project with their license and credit.

  python clips.py search "ocean waves" [--source commons,nasa] [--orient wide|tall] [--max 12] [--min-dur 4]
  python clips.py preview ocean-waves 3 5                 six frames of results 3 and 5, streamed
  python clips.py get ocean-waves 3 --id waves --start 2 --end 8      fetch only this part, unpack, record the credit
  python clips.py get --url <video file> --page <web page> --license "Mixkit Free" --author "..." --id desk
  python clips.py credits                                 the credit lines for the video description

Sources (official APIs only):
  commons   Wikimedia Commons, no key. Documentary, nature, places, science, history.
  nasa      NASA image and video library, no key. Space, earth, rockets, engineering.
  pexels    modern stock footage, needs a free key in the environment variable PEXELS_API_KEY
  pixabay   modern stock footage, needs a free key in PIXABAY_API_KEY
Anything found by hand (Mixkit, Coverr, a link from the user) comes in with get --url.

Licenses: public domain, CC0, CC BY and the free stock licenses are used. NonCommercial and NoDerivatives
clips are never listed. ShareAlike clips are hidden unless --sharealike is given, because the finished
video would have to carry the same license.

Writes, in the project folder (--project, default "."):
  clips/search/<query>.json, .jpg     results and a numbered contact sheet
  clips/search/<query>-<n>.jpg        preview strips
  clips/files/<id>.<ext>              the files; with --start/--end only that part is fetched, and its times start at 0
  clips/credits.json, CREDITS.md      source, author and license of every clip in the project
  footage/<id>/ ...                   frames for the page (scripts/footage.py)
"""
import argparse
import html
import io
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
UA = "ClaudemotionClips/1.0 (video editing helper)"
VIDEO_EXT = (".mp4", ".webm", ".mov", ".ogv", ".m4v", ".mkv", ".mpg", ".mpeg")


def connect(url, headers=None, timeout=30):
    """urlopen that waits and tries again when the server says it is too busy"""
    req = urllib.request.Request(url, headers={"User-Agent": UA, **(headers or {})})
    for wait in (2, 6, 15, 0):
        try:
            return urllib.request.urlopen(req, timeout=timeout)
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or not wait:
                raise
            time.sleep(min(60, int(e.headers.get("Retry-After") or 0) if (e.headers.get("Retry-After") or "").isdigit() else wait) or wait)


def fetch(url, headers=None, timeout=30):
    with connect(url, headers, timeout) as r:
        return r.read()


def get_json(url, headers=None):
    return json.loads(fetch(url, headers).decode("utf-8"))


def q(**kw):
    return urllib.parse.urlencode(kw)


def plain(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", str(s or "")))).strip()


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:48] or "clips"


# ---------------- licenses ----------------
def judge(name):
    """(use: yes | sharealike | no, needs a credit) for a license name"""
    n = (name or "").lower().replace("_", "-")
    if re.search(r"\bnc\b|non-?commercial|\bnd\b|no-?deriv|fair use|all rights", n):
        return "no", True
    if re.search(r"\bsa\b|share-?alike|gfdl|gpl|free art", n):
        return "sharealike", True
    if re.search(r"cc0|cc-zero|public domain|\bpdm?\b|^pd|no restrictions", n):
        return "yes", False
    if re.search(r"cc[ -]by|attribution", n):
        return "yes", True
    return "no", True


# ---------------- sources ----------------
def commons(query, a):
    d = get_json("https://commons.wikimedia.org/w/api.php?" + q(
        action="query", format="json", generator="search", gsrnamespace=6, gsrlimit=40, gsrsearch=f"filetype:video {query}",
        prop="videoinfo", viprop="url|size|mime|derivatives|extmetadata", viurlwidth=640,
        viextmetadatafilter="LicenseShortName|Artist|Credit|Attribution|Restrictions|ImageDescription"))
    pages = sorted((d.get("query") or {}).get("pages", {}).values(), key=lambda p: p.get("index", 0))
    for p in pages:
        v = (p.get("videoinfo") or [{}])[0]
        if not v.get("url"):
            continue
        m = {k: plain(x.get("value", "")) for k, x in (v.get("extmetadata") or {}).items() if isinstance(x, dict)}
        # the original when it is a sensible size, else the largest transcode up to 1080p
        files = [{"url": v["url"], "h": v.get("height") or 0, "mb": (v.get("size") or 0) / 1e6}]
        for t in v.get("derivatives") or []:
            if t.get("height") and t.get("src") and "audio" not in t.get("type", "")[:5]:
                files.append({"url": t["src"], "h": t["height"], "mb": (t.get("bandwidth") or 0) * (v.get("duration") or 0) / 8e6})
        small = [f for f in files if f["mb"] <= 150] or files[1:] or files
        best = max(small, key=lambda f: (min(f["h"], 1080), f is files[0]))
        yield {"source": "commons", "title": re.sub(r"^File:|\.\w+$", "", p["title"]), "page": v.get("descriptionurl"), "url": best["url"], "mb": round(best["mb"], 1),
               "w": v.get("width"), "h": v.get("height"), "dur": v.get("duration"), "thumb": v.get("thumburl"), "license": m.get("LicenseShortName", ""),
               "author": m.get("Attribution") or m.get("Artist") or "unknown", "about": m.get("ImageDescription", "")[:240],
               "note": f"restrictions: {m['Restrictions']}" if m.get("Restrictions") else ""}


def nasa(query, a):
    d = get_json("https://images-api.nasa.gov/search?" + q(q=query, media_type="video", page_size=18))
    items = d.get("collection", {}).get("items", [])

    def one(it):
        x = it["data"][0]
        try:
            files = [f["href"].replace("http://", "https://") for f in get_json("https://images-api.nasa.gov/asset/" + urllib.parse.quote(x["nasa_id"]))["collection"]["items"]]
        except (urllib.error.URLError, KeyError, ValueError):
            return None
        mp4 = {m.group(1): f for f in files for m in [re.search(r"~(orig|large|medium|small|mobile)\.mp4$", f)] if m}
        url = next((mp4[k] for k in ("large", "medium", "orig", "small", "mobile") if k in mp4), None)
        if not url:
            return None
        who = x.get("photographer") or x.get("secondary_creator") or ""
        ours = not who or "nasa" in who.lower() or "," in who      # a list of people is a NASA team, a single name can be a partner company
        return {"source": "nasa", "title": x.get("title", ""), "page": "https://images.nasa.gov/details/" + urllib.parse.quote(x["nasa_id"]), "url": urllib.parse.quote(url, safe=":/~%"),
                "mb": None, "w": None, "h": None, "dur": None, "license": "Public domain (NASA)", "author": "NASA" + (f" / {who}" if who and who.lower() != "nasa" else ""),
                "about": plain(x.get("description", ""))[:240], "frames": [urllib.parse.quote(f, safe=":/~%") for f in files if re.search(r"~medium_\d\.jpg$", f)],
                "thumb": next((urllib.parse.quote(f, safe=":/~%") for f in files if re.search(r"~medium(_2)?\.jpg$", f)), None),
                "note": "" if ours else f"credited to {who[:40]}, check on the page that it is NASA footage"}
    with ThreadPoolExecutor(6) as ex:
        yield from (r for r in ex.map(one, items) if r)


def pexels(query, a):
    key = os.environ.get("PEXELS_API_KEY")
    if not key:
        raise KeyError("PEXELS_API_KEY")
    o = {"wide": "landscape", "tall": "portrait"}.get(a.orient)
    d = get_json("https://api.pexels.com/videos/search?" + q(query=query, per_page=30, **({"orientation": o} if o else {})), {"Authorization": key})
    for v in d.get("videos", []):
        files = [f for f in v.get("video_files", []) if f.get("link") and f.get("height")]
        if not files:
            continue
        f = min(files, key=lambda f: abs(min(f["height"], f["width"]) - 1080))
        yield {"source": "pexels", "title": plain(v["url"].rstrip("/").split("/")[-1].rsplit("-", 1)[0].replace("-", " ")), "page": v["url"], "url": f["link"], "mb": None,
               "w": f["width"], "h": f["height"], "dur": v.get("duration"), "thumb": v.get("image"), "license": "Pexels License", "author": v.get("user", {}).get("name", "Pexels"),
               "about": "", "note": "", "frames": [x["picture"] for x in v.get("video_pictures", [])][:6]}


def pixabay(query, a):
    key = os.environ.get("PIXABAY_API_KEY")
    if not key:
        raise KeyError("PIXABAY_API_KEY")
    d = get_json("https://pixabay.com/api/videos/?" + q(key=key, q=query[:100], per_page=30, safesearch="true"))
    for v in d.get("hits", []):
        f = next((v["videos"][s] for s in ("large", "medium", "small") if v["videos"].get(s, {}).get("url") and v["videos"][s].get("height", 0) <= 1440), None)
        if not f:
            continue
        yield {"source": "pixabay", "title": v.get("tags", ""), "page": v["pageURL"], "url": f["url"], "mb": round(f.get("size", 0) / 1e6, 1), "w": f["width"], "h": f["height"],
               "dur": v.get("duration"), "thumb": f.get("thumbnail"), "license": "Pixabay License", "author": v.get("user", "Pixabay"), "about": "", "note": ""}


SOURCES = {"commons": commons, "nasa": nasa, "pexels": pexels, "pixabay": pixabay}
STOCK = {"Pexels License": False, "Pixabay License": False}     # free to use and edit, credit welcome but not required


def probe(url):
    r = subprocess.run(["ffprobe", "-v", "error", "-user_agent", UA, "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration,size", "-of", "json", url],
                       capture_output=True, text=True, timeout=40)
    try:
        j = json.loads(r.stdout)
        return j["streams"][0]["width"], j["streams"][0]["height"], float(j["format"]["duration"]), int(j["format"].get("size", 0)) / 1e6
    except (ValueError, KeyError, IndexError):
        return None


# ---------------- pictures ----------------
def label_font(size):
    for f in ("segoeui.ttf", "arial.ttf", "DejaVuSans.ttf", "Helvetica.ttc"):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            continue
    return ImageFont.load_default()


def tile(cells, cols, cw, ch, out, text=44):
    """cells: [(image or None, [lines])]"""
    rows = -(-len(cells) // cols)
    sheet = Image.new("RGB", (cols * cw, rows * (ch + text)), "#17181A")
    d, f = ImageDraw.Draw(sheet), label_font(14)
    for i, (im, lines) in enumerate(cells):
        x, y = (i % cols) * cw, (i // cols) * (ch + text)
        if im:
            k = min((cw - 6) / im.width, (ch - 6) / im.height)
            im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))))
            sheet.paste(im, (x + (cw - im.width) // 2, y + (ch - im.height) // 2))
        for n, ln in enumerate(lines):
            while f.getlength(ln) > cw - 12 and len(ln) > 4:
                ln = ln[:-2].rstrip(" .") + "."
            d.text((x + 6, y + ch + n * 19), ln, fill="#FFFFFF" if n == 0 else "#A9AEB6", font=f)
    sheet.save(out, quality=88)


def picture(url):
    try:
        return Image.open(io.BytesIO(fetch(url, timeout=20))).convert("RGB")
    except (OSError, ValueError, TypeError, AttributeError):
        return None


# ---------------- commands ----------------
def search(a, root):
    names = [s.strip() for s in (a.source or ",".join(s for s in SOURCES if s in ("commons", "nasa") or os.environ.get(s.upper() + "_API_KEY"))).split(",")]
    lists, hidden = [], {"nc-nd": 0, "sharealike": 0}
    for n in names:
        if n not in SOURCES:
            raise SystemExit(f"unknown source {n} (choose from {', '.join(SOURCES)})")
        got = []
        try:
            for r in SOURCES[n](a.query, a):
                use, credit = ("yes", STOCK[r["license"]]) if r["license"] in STOCK else judge(r["license"])
                if use == "no":
                    hidden["nc-nd"] += 1
                    continue
                if use == "sharealike" and not a.sharealike:
                    hidden["sharealike"] += 1
                    continue
                got.append({**r, "credit": credit, "sharealike": use == "sharealike"})
        except KeyError as e:
            print(f"{n}: skipped, needs {e.args[0]}")
            continue
        except (urllib.error.URLError, TimeoutError, ValueError) as e:
            print(f"{n}: no answer ({e})")
            continue
        lists.append(got)
    # take turns between the sources, so one of them does not fill the list
    res = [r for group in zip(*[g + [None] * (40 - len(g)) for g in (x[:40] for x in lists)]) for r in group if r] if lists else []
    unknown = [r for r in res[:a.max * 2] if not r["dur"] or not r["w"]]
    with ThreadPoolExecutor(6) as ex:
        for r, p in zip(unknown, ex.map(lambda r: _safe_probe(r["url"]), unknown)):
            if p:
                r["w"], r["h"], r["dur"], r["mb"] = p[0], p[1], p[2], round(p[3], 1) or r["mb"]

    def keep(r):
        if not r["dur"] or not r["w"] or r["dur"] < a.min_dur or min(r["w"], r["h"]) < a.min_size:
            return False
        return a.orient == "any" or (r["w"] >= r["h"]) == (a.orient == "wide")
    res = [r for r in res if keep(r)][:a.max]
    if hidden["nc-nd"]:
        print(f"left out: {hidden['nc-nd']} with a license that forbids this use or is unclear")
    if hidden["sharealike"]:
        print(f"left out: {hidden['sharealike']} ShareAlike (--sharealike shows them)")
    if not res:
        raise SystemExit("nothing usable found; try simpler English words, another source, or --min-size 480")
    d = root / "clips" / "search"
    d.mkdir(parents=True, exist_ok=True)
    name = slug(a.query)
    for i, r in enumerate(res, 1):
        r["n"] = i
    (d / f"{name}.json").write_text(json.dumps({"query": a.query, "results": res}, indent=1, ensure_ascii=False), encoding="utf-8")
    with ThreadPoolExecutor(6) as ex:
        ims = list(ex.map(lambda r: picture(r["thumb"]) if r.get("thumb") else None, res))
    tile([(im, [f"{r['n']}  {r['title']}", f"{r['dur']:.0f} s  {r['w']}x{r['h']}  {r['source']}  {r['license']}"]) for im, r in zip(ims, res)], 4, 400, 230, d / f"{name}.jpg")
    for r in res:
        print(f"{r['n']:2}  {r['title'][:58]:58} {r['dur']:6.1f} s {r['w']}x{r['h']} {r['source']:8} {r['license']}" + (f"  [{r['mb']:.0f} MB]" if r["mb"] else "") + (f"  ! {r['note']}" if r["note"] else ""))
    print(f"sheet: {d / (name + '.jpg')}")


def _safe_probe(url):
    try:
        return probe(url)
    except subprocess.TimeoutExpired:
        return None


def pick(root, name, n):
    f = root / "clips" / "search" / f"{slug(name)}.json"
    if not f.exists():
        raise SystemExit(f"no search {name}: run clips.py search first")
    r = next((r for r in json.loads(f.read_text(encoding="utf-8"))["results"] if r["n"] == int(n)), None)
    if not r:
        raise SystemExit(f"{name} has no result {n}")
    return r


def preview(a, root):
    for n in a.rest:
        r = pick(root, a.query, n)
        t0, t1 = a.start or 0.0, min(a.end or r["dur"], r["dur"])      # --start/--end: a closer look at one part
        at = [t0 + (t1 - t0) * (i + 0.5) / 6 for i in range(6)]

        def frame(t):
            if r["source"] == "commons":    # Commons renders stills at any time itself, which spares its file server
                d = get_json("https://commons.wikimedia.org/w/api.php?" + q(action="query", format="json", titles="File:" + urllib.parse.unquote(r["page"].split("/File:")[-1]),
                                                                            prop="videoinfo", viprop="url", viurlwidth=480, viurlparam=f"480px-seek={t:.0f}"))
                return picture(next(iter(d["query"]["pages"].values()))["videoinfo"][0]["thumburl"])
            p = subprocess.run(["ffmpeg", "-v", "error", "-user_agent", UA, "-ss", f"{t:.2f}", "-i", r["url"], "-frames:v", "1", "-vf", "scale=480:-2", "-f", "image2pipe", "-c:v", "png", "-"],
                               capture_output=True, timeout=90)
            return Image.open(io.BytesIO(p.stdout)).convert("RGB") if p.stdout else None
        with ThreadPoolExecutor(2) as ex:
            ims = list(ex.map(frame, at))
        if not any(ims):
            print(f"{n}: the server did not send any frame; try again in a minute or look at {r['page']}")
            continue
        out = root / "clips" / "search" / f"{slug(a.query)}-{n}.jpg"
        tall = r["h"] > r["w"]
        tile([(im, [f"{t:.1f} s"]) for im, t in zip(ims, at)], 6 if tall else 3, 270 if tall else 480, 480 if tall else 270, out, text=24)
        print(f"{n}: {r['title']} | {r['author']} | {r['license']}\n   {r['about']}\n   {r['page']}\n   {out}")


def get(a, root):
    if a.url:
        if not (a.license and a.page):
            raise SystemExit("--url needs --page and --license, so the source and the permission stay on record")
        free = re.match(r"(?i)(mixkit|pexels|pixabay|coverr|videvo|unsplash|own|user|permission)\b", a.license)
        use, credit = ("yes", False) if free and not re.search(r"(?i)restricted|editorial", a.license) else judge(a.license)
        if use == "no":
            raise SystemExit(f"license \"{a.license}\": unknown, or it does not allow an edited video. Pick another clip, or write \"permission of <name>\" when the owner agreed")
        r = {"source": urllib.parse.urlparse(a.page).netloc, "title": a.title or a.id or "clip", "page": a.page, "url": a.url, "license": a.license, "author": a.author or "", "credit": credit,
             "sharealike": use == "sharealike", "note": ""}
    else:
        if not a.query or len(a.rest) != 1:
            raise SystemExit("get needs a search name and one result number, or --url")
        r = pick(root, a.query, a.rest[0])
    cid = slug(a.id or r["title"])[:24]
    files = root / "clips" / "files"
    files.mkdir(parents=True, exist_ok=True)
    ext = Path(urllib.parse.urlparse(r["url"]).path).suffix.lower()
    part, whole = files / f"{cid}.part", files / f"{cid}-whole{ext if ext in VIDEO_EXT else '.mp4'}"
    cut = a.start is not None or a.end is not None
    t0, t1 = a.start or 0.0, a.end or r.get("dur")
    if cut and (not t1 or t1 <= t0 or t1 - t0 > 90):
        raise SystemExit("give --start and --end, at most 90 s apart")

    def download(dst):
        size = 0
        with connect(r["url"], timeout=60) as src, open(dst, "wb") as f:
            while chunk := src.read(1 << 20):
                size += len(chunk)
                if max(size, int(src.headers.get("Content-Length") or 0)) > a.max_mb * 1e6:
                    f.close()
                    Path(dst).unlink()
                    raise SystemExit(f"the file is over {a.max_mb:.0f} MB: fetch only a part with --start/--end, or raise --max-mb")
                f.write(chunk)
    if cut:
        # one plain download when the file is small, else only the range that is needed
        dst, src = files / f"{cid}.mp4", r["url"]
        if r.get("mb") and r["mb"] <= 120:
            download(whole)
            src = str(whole)
        p = subprocess.run(["ffmpeg", "-v", "error", "-y", *(["-user_agent", UA] if src == r["url"] else []), "-ss", f"{t0:.3f}", "-t", f"{t1 - t0:.3f}", "-i", src, "-c:v", "libx264", "-crf", "14",
                            "-preset", "fast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-f", "mp4", str(part)], capture_output=True, text=True, timeout=900)
        whole.unlink(missing_ok=True)
        if p.returncode:
            part.unlink(missing_ok=True)
            raise SystemExit(f"could not fetch that part: {p.stderr.strip()[-300:]}")
    else:
        dst = files / (cid + (ext if ext in VIDEO_EXT else ".mp4"))
        download(part)
    # a web page or a broken file must never reach the project as a clip
    ok = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(part)], capture_output=True, text=True)
    if not ok.stdout.strip().startswith("video"):
        part.unlink()
        raise SystemExit("the address did not return a video file")
    part.replace(dst)
    print(f"saved {dst.name}, {dst.stat().st_size / 1e6:.1f} MB", flush=True)
    cmd = [sys.executable, str(HERE / "footage.py"), "add", str(dst), "--project", str(root), "--id", cid, "--height", str(a.height)]
    if a.fps:
        cmd += ["--fps", str(a.fps)]
    subprocess.run(cmd, check=True)
    f = root / "clips" / "credits.json"
    data = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}
    data[cid] = {k: r.get(k) for k in ("title", "author", "license", "credit", "sharealike", "source", "page", "url", "note")} | {"used": [a.start or 0, a.end], "date": date.today().isoformat()}
    f.write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")
    write_credits(root, data)
    print(line(data[cid]) + (f"\n! {r['note']}" if r.get("note") else ""))


def line(c):
    by = f" by {c['author']}" if c.get("author") and c["author"] != "unknown" else ""
    return f"\"{c['title']}\"{by}, {c['license']}, {c['page']}"


def write_credits(root, data):
    must = [c for c in data.values() if c["credit"]]
    rest = [c for c in data.values() if not c["credit"]]
    out = ["# Clip credits", ""]
    if must:
        out += ["Required in the video description (edited: cut, cropped, colors changed):", ""] + [f"- {line(c)}" for c in must] + [""]
    if rest:
        out += ["Credit not required:", ""] + [f"- {line(c)}" for c in rest] + [""]
    if any(c["sharealike"] for c in data.values()):
        out += ["A ShareAlike clip is used: the finished video has to be published under the same license.", ""]
    (root / "clips" / "CREDITS.md").write_text("\n".join(out), encoding="utf-8")


def credits(a, root):
    f = root / "clips" / "credits.json"
    if not f.exists():
        raise SystemExit("no clips in this project")
    data = json.loads(f.read_text(encoding="utf-8"))
    used = set(json.loads((root / "footage" / "footage.json").read_text(encoding="utf-8"))["clips"]) if (root / "footage" / "footage.json").exists() else set()
    write_credits(root, {k: v for k, v in data.items() if k in used})
    print((root / "clips" / "CREDITS.md").read_text(encoding="utf-8"))


def main():
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["search", "preview", "get", "credits"])
    ap.add_argument("query", nargs="?", help="search words, or the name of a search")
    ap.add_argument("rest", nargs="*", help="result numbers")
    ap.add_argument("--project", default=".")
    ap.add_argument("--source", help="comma list; default: commons, nasa and every source with a key")
    ap.add_argument("--orient", choices=["any", "wide", "tall"], default="any")
    ap.add_argument("--max", type=int, default=12)
    ap.add_argument("--min-dur", type=float, default=3)
    ap.add_argument("--min-size", type=int, default=700, help="shorter side in px")
    ap.add_argument("--sharealike", action="store_true")
    ap.add_argument("--id")
    ap.add_argument("--start", type=float)
    ap.add_argument("--end", type=float)
    ap.add_argument("--fps", type=float)
    ap.add_argument("--height", type=int, default=1080)
    ap.add_argument("--max-mb", type=float, default=200)
    ap.add_argument("--url")
    ap.add_argument("--page")
    ap.add_argument("--license")
    ap.add_argument("--author")
    ap.add_argument("--title")
    a = ap.parse_args()
    root = Path(a.project).resolve()
    if a.cmd in ("search", "preview") and not a.query:
        raise SystemExit(f"{a.cmd} needs search words")
    {"search": search, "preview": preview, "get": get, "credits": credits}[a.cmd](a, root)


if __name__ == "__main__":
    main()
