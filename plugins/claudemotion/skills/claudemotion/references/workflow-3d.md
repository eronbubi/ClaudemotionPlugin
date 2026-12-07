# 3D: product films and 3D motion

Two engines. Pick by what the shot needs, and mix them in one video:

| | Blender (Cycles) | three.js (browser) |
|---|---|---|
| look | photoreal: path-traced reflections, soft shadows, depth of field, real bevels | clean real-time 3D, stylized |
| use for | hero product shots, macro details, chips, devices, glass, anything that must look like an Apple film | logos and type in 3D, abstract shapes, data in 3D, fast motion that follows the beat frame by frame |
| speed | about 2-8 s per 1080p frame on an RTX GPU (64-128 samples, OptiX denoise) | about 0.05 s per frame |
| files | `scripts/blender3d.py`, `scripts/blender/cmb.py`, shots in `shots/*.py` | `templates/3d.html`, `engine/3d/cm3d.js`, `engine/3d/three.bundle.js` |
| result | `renders/<id>.mp4`, added as footage and cut in `templates/3d-film.html` | the page itself, rendered with `render.py` |

Never build a product hero shot in three.js: primitive geometry rendered in real time reads as a toy. Use Blender for products.

## Steps

1. **Setup check** (`check_env.py` reports Blender and WebGL). Blender 4.2+ must be installed for photoreal shots; if it is missing, say so and offer three.js only.
2. **Ask first** (AskUserQuestion), on top of the usual questions:
   - the product: what it is, its real proportions, colors and finishes, its name and facts; a 3D model if the user has one (.glb/.fbx/.obj/.stl/.blend, `B.import_model`), a logo as .svg (`B.logo_svg`), screen content as images or as a page we render first
   - the look: dark (black void, mirrored floor, rim light) or light (soft white sweep) or a brand color backdrop
   - length, music, end text, format (16:9 default, 9:16 for shorts)
3. **Plan shots like a product film** (see the shot grammar below): a table
   `time | shot | camera move | lens | what the product does | light | title | sound`.
   Every shot is its own Blender file of 1.5-5 s. Show the plan and wait for OK.
4. **Write the shots** in `shots/` (one `common.py` for the shared studio and product, one file per shot). Review with
   `python <skill>/scripts/blender3d.py still shots/<shot>.py --at 0 1 2 --scale 50`
   and look at every still: framing, light, does the product read, does the move have room. Fix and repeat. A still costs seconds; a full shot costs minutes.
5. **Render** every shot in the background, one after the other (one Blender uses the whole GPU):
   `python <skill>/scripts/blender3d.py render shots/<shot>.py --id <shot> [--samples 96]`
   It writes `renders/<shot>.mp4` and adds it as footage. `--resume` continues an interrupted render.
6. **Cut and title** in `video.html` from `templates/3d-film.html` (edit mode with the studio look): `CM.edl` for the shots and transitions, `CM3D.text` + `CM3D.show` for titles, sound events per cut and title. Then `render.py sheet/full`, `events`, `edit_audio.py`/`mix.py`, `mux.py` as in edit mode (`workflow-edit.md`).
7. **Deliver** as usual. Report every invented product detail and name as a placeholder.

## Mixing 2D and 3D

Everything ends up as clips on one timeline, so 2D and 3D mix freely:
- **2D on a 3D screen**: render a Claudemotion page (an app UI, a chart, a dashboard) to numbered frames at the shot's fps and pass the folder as `screen=` to `B.phone(...)` (or as `image=` to `B.tile`). The UI then plays on the device inside the photoreal shot.
- **2D over 3D**: titles, lower thirds, captions, counters and the morphing shape lie over the Blender shots in the film page (`CM3D.text`, the engine's states; `CM.noShape()` only when no shape is used).
- **2D between 3D shots**: render a 2D scene as its own video (`render.py full --mode long ...`), add it with `footage.py add out2d/video.mp4 --id info`, and cut it into the EDL like a shot, with a transition (`zoom`, `whip`, `dip`). `templates/3d-film.html` shows this with an optional clip `info`.
- **three.js and Blender**: a three.js page rendered to MP4 is footage too.
Keep the look consistent across the mix: the same background family (black film = dark 2D scenes, e.g. the glass style on a dark color or the studio style), the same font (Inter) and one accent color.

## Shot grammar (what makes it look like Apple)

Camera
- Long lenses: 70-100 mm for the product, 100-135 mm for macro details, 35-50 mm only for wide establishing moves. Never wide-angle close to a product (it distorts).
- One move per shot, slow and continuous: a push of 5-15 % of the distance, an orbit of 15-40 degrees, a glide along an edge, a rise. Use `B.orbit_keys` / `B.line_keys` with `mode='flow'`: the move eases in and lands softly over the WHOLE shot, it never stops in the middle.
- The product moves less than the camera: a slow turn of 10-30 degrees against the camera move gives parallax. Hero spins (180-360 degrees) only once per film.
- Depth of field: f/2.8-4 on macro (focus on the detail), f/5.6-8 on the full product.
- Motion blur is on (shutter 0.45); fast whips and drops get it for free.

Light
- Dark films open in black: the product is found by rim light first (`B.key_energy(L['key'], [(0, 0), (1.2, 0), (3, 1)])`), then the key fades up.
- Light sweeps: rotate the studio reflections over metal and glass (`B.key_world([(0, -70), (3, 25)])`). One sweep per shot at most.
- Screens wake up with `B.key_screen(phone, [(1.6, 0), (2.4, 1.5)])`.

Shot types (combine 4-8 per film, never the same type twice in a row)
- reveal from black (rim light, light sweep, slow push)
- macro glide over a detail (cameras, ports, a chip's etching, an edge)
- hero 3/4 orbit with the screen on
- turntable spin (product turns, camera still)
- exploded or assembled view (parts fly apart or click together; key their locations)
- float and drift (product hovers, rotates slowly, text beside it)
- color or model lineup (several finishes side by side, lateral dolly)
- drop and land (product falls into frame, lands on the floor reflection)
- top-down graphic (camera straight down, the product as a shape)

Edit
- Cuts on the beat; hard cuts between shots, one dip through white or black as the chapter break.
- Shot length 1.5-3 s in energetic films, 3-5 s in calm ones. Text holds at least 1.2 s.
- Titles are short and big (one idea per card): 120-200 px names, 40-60 px lines, Inter, tight tracking, gradient on the name. Titles sit where the product is not.

## Blender library (`import cmb as B`, available in every shot file)

```
B.reset(seconds, fps=30, w=1920, h=1080, samples=96)   # empty scene, AgX color, motion blur
L = B.studio('dark' | 'light' | '#hex')                # world strips, key, rims, floor; L['key'], L['rimL'] ...
B.phone(color=B.FINISH['blue'], frame='titanium', screen='ui.png' or a folder of frames, lenses=3)
B.chip(label, sub, size, font='C:/Windows/Fonts/segoeuib.ttf')   # AI accelerator with etched name
B.tile(face_color, size, image)                       # app-icon tile
B.glass_shape('sphere' | 'torus' | 'capsule' | 'cube', size, color, rough, loc=...)
B.text3d(text, font, size, depth, mat)                # stands up, faces the camera
B.logo_svg(path, size, depth, mat)                    # extruded logo
B.import_model(path, size=1.4)                        # the user's own model
B.slab(name, w, h, d, r, bevel, mat)                  # any rounded slab (custom products)
materials: B.mat_titanium/aluminium/steel/chrome/gold/frosted_glass/gloss/black_glass/glass/sapphire/matte/rubber/ceramic/emit
camera: B.fit(size, lens, fill)  B.orbit(angle, dist, height, target)
        B.cam_keys(items, mode='ease'|'flow'|'linear', fstop)  B.orbit_keys(...)  B.line_keys(...)
animation: B.key_loc / key_rot (degrees) / key_scale (obj, [(seconds, value), ...], mode)
           B.key_energy(light, [(s, factor)])  B.key_world([(s, degrees)])  B.key_screen(phone, [(s, strength)])
           B.hide_between(obj, [(t0, t1)])
```
Units: 1 unit = 10 cm, Z up, products face -Y, the camera starts at -Y. Times are seconds. Products stand on z = 0; the dark floor mirrors them automatically (`B.finish()` runs after the shot).

Screen content: render a UI page to PNG first (`render.py at ...` on a Claudemotion page, or the user's screenshot) and pass the image; for a moving screen pass a folder of numbered frames rendered at the shot's fps.

## three.js (fast 3D motion in the page)

`templates/3d.html` shows the API: `CM3D.stage`, `CM3D.lights`, materials, `CM3D.canvasTex` (screens drawn per frame), `CM3D.text3d` (a .ttf packed with `scripts/pack3d.py`), `CM3D.logo3d` (.svg), `CM3D.glb` (a packed .glb), `CM3D.path` and `CM3D.camera` (keys with flow easing), `CM3D.cuts`. `render.py` turns on the GPU for pages that load `three.bundle.js`. Use it for 3D logos and type, abstract shapes and moves locked to every beat; leave products to Blender.

## Render time

Plan it before rendering and tell the user, and give honest progress (count the frames in renders/<id>/). Measured on an RTX 3060 Ti: the phone at 1920x1080, 48 samples, motion blur, persistent data: about 2-4 s per frame; 960x540 with 32 samples: about 1.5-2 s. A 30 s film (900 frames at 30 fps) takes 30-60 minutes at full size. Offer a half-size preview render first (`--scale 50 --samples 32`) when the user is waiting. Render shots at 30 fps (cinematic, half the time); the 60 fps final repeats frames, motion blur keeps it smooth. Drafts: `--scale 50 --samples 32`. EEVEE (`--engine eevee`) is several times faster but reflections are less exact; fine for drafts and for abstract shots.
