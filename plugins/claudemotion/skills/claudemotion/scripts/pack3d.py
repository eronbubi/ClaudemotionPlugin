"""Pack a file for a 3D page: models, fonts, logos and images.

A page opened from disk (file://) cannot fetch files, and WebGL refuses images
from file:// as cross-origin. So every asset a 3D page needs is packed once into
a small script that the page loads with a plain <script> tag:

  python pack3d.py <file> [--name name] [--project .]
  python pack3d.py list [--project .]

Writes assets3d/<name>.js, which sets window.ASSETS3D[name] = {type, mime, b64}.
Use it in the page with
  <script src="assets3d/<name>.js"></script>
and in code with
  CM3D.glb(name)        .glb models (glTF binary; convert .gltf/.fbx/.obj to .glb first, e.g. in Blender)
  CM3D.text3d(str, { font: name })   .ttf / .otf fonts for extruded 3D text
  CM3D.logo3d(name)     .svg logos, extruded (filled paths only)
  CM3D.texture(name)    .png / .jpg / .webp images (labels, wallpapers, decals)

Default name: the file name without extension, lowercased, non-alphanumerics as "_".
"""
import argparse
import base64
import json
import re
from pathlib import Path

TYPES = {
    ".glb": ("glb", "model/gltf-binary"),
    ".ttf": ("font", "font/ttf"),
    ".otf": ("font", "font/otf"),
    ".svg": ("svg", "image/svg+xml"),
    ".png": ("image", "image/png"),
    ".jpg": ("image", "image/jpeg"),
    ".jpeg": ("image", "image/jpeg"),
    ".webp": ("image", "image/webp"),
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("file")
    ap.add_argument("--name")
    ap.add_argument("--project", default=".")
    a = ap.parse_args()
    out_dir = Path(a.project) / "assets3d"
    if a.file == "list":
        for f in sorted(out_dir.glob("*.js")) if out_dir.exists() else []:
            head = f.read_text(encoding="utf-8")[:300]
            m = re.search(r'"type": "(\w+)"', head)
            print(f"{f.stem:24} {m.group(1) if m else '?':6} {f.stat().st_size / 1e6:7.2f} MB")
        return
    src = Path(a.file)
    if not src.exists():
        raise SystemExit(f"not found: {src}")
    ext = src.suffix.lower()
    if ext not in TYPES:
        raise SystemExit(f"unsupported type {ext}; supported: {', '.join(TYPES)}"
                         + ("  (.gltf: export as .glb, one file with its textures)" if ext == ".gltf" else ""))
    typ, mime = TYPES[ext]
    name = a.name or re.sub(r"[^a-z0-9]+", "_", src.stem.lower()).strip("_") or "asset"
    data = src.read_bytes()
    if typ == "glb" and data[:4] != b"glTF":
        raise SystemExit(f"{src} is not a binary glTF (missing the glTF header)")
    size = len(data) / 1e6
    if size > 40:
        print(f"WARNING: {size:.1f} MB is large; every render worker parses it. Reduce textures (e.g. gltf-transform resize) if loading is slow.")
    out_dir.mkdir(parents=True, exist_ok=True)
    meta = json.dumps({"type": typ, "mime": mime, "source": src.name})
    js = (f"/* packed by pack3d.py from {src.name} */\n"
          f"(window.ASSETS3D = window.ASSETS3D || {{}})[{json.dumps(name)}] = Object.assign({meta}, "
          f"{{ b64: \"{base64.b64encode(data).decode('ascii')}\" }});\n")
    out = out_dir / f"{name}.js"
    out.write_text(js, encoding="utf-8")
    use = {"glb": f"const model = await CM3D.glb('{name}')  // or CM3D.glb('{name}').then(m => S3.root.add(m))",
           "font": f"CM3D.text3d('Hello', {{ font: '{name}' }})",
           "svg": f"CM3D.logo3d('{name}', {{ size: 1 }})",
           "image": f"CM3D.texture('{name}').then(tex => ...)"}[typ]
    print(f"packed {src.name} ({size:.2f} MB) -> {out}")
    print(f'  page:  <script src="assets3d/{name}.js"></script>')
    print(f"  code:  {use}")


if __name__ == "__main__":
    main()
