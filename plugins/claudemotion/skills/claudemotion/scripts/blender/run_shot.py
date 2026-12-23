"""Runs inside Blender (started by blender3d.py): builds the shot, then renders stills,
the frame sequence, or saves a .blend. Settings come from CMB_* environment variables."""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import cmb  # noqa: E402

shot = os.environ["CMB_SHOT"]
mode = os.environ.get("CMB_MODE", "still")
out = os.path.abspath(os.environ.get("CMB_OUT", "out/b3d"))
scale = int(os.environ.get("CMB_SCALE", "100"))
os.makedirs(out, exist_ok=True)
sys.path.insert(0, os.path.dirname(os.path.abspath(shot)))
code = open(shot, encoding="utf-8").read()
glb = {"__name__": "__shot__", "__file__": os.path.abspath(shot), "B": cmb, "cmb": cmb}
t0 = time.time()
exec(compile(code, shot, "exec"), glb)
t1 = time.time()
cmb.finish()
print(f"CMB built scene in {t1 - t0:.1f} s, finish {time.time() - t1:.1f} s", flush=True)
sc = bpy.context.scene
if os.environ.get("CMB_ENGINE"):
    cmb.set_engine(os.environ["CMB_ENGINE"], int(os.environ.get("CMB_SAMPLES", "96")))
sc.render.resolution_percentage = scale
if mode == "blend":
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, "shot.blend"))
    print("CMB saved", os.path.join(out, "shot.blend"))
elif mode == "still":
    sc.render.image_settings.file_format = "JPEG"
    sc.render.image_settings.quality = 92
    for t in [float(x) for x in os.environ.get("CMB_AT", "0").split()]:
        sc.frame_set(cmb.f(t))
        sc.render.filepath = os.path.join(out, f"s{t:06.2f}.jpg")
        ts = time.time()
        bpy.ops.render.render(write_still=True)
        print(f"CMB still {sc.render.filepath} ({time.time() - ts:.1f} s)", flush=True)
else:
    a, b = os.environ.get("CMB_FRAMES", f"{sc.frame_start}-{sc.frame_end}").split("-")
    sc.frame_start, sc.frame_end = int(a), int(b)
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_depth = os.environ.get("CMB_DEPTH", "8")
    sc.render.image_settings.compression = 15
    sc.render.filepath = os.path.join(out, "f######")
    sc.render.use_overwrite = os.environ.get("CMB_RESUME") != "1"
    sc.render.use_placeholder = os.environ.get("CMB_RESUME") == "1"
    print(f"CMB render frames {a}-{b} at {sc.render.fps} fps -> {out}", flush=True)
    bpy.ops.render.render(animation=True)
    print("CMB done", flush=True)
