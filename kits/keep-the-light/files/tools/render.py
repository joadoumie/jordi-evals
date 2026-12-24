"""Contact-sheet views of a .blend or .glb. Run through `node kit.mjs render`."""
import argparse
import json
import math
import os

import bpy
from kit_gpu import use_gpu
from mathutils import Vector

p = argparse.ArgumentParser()
p.add_argument("file")
p.add_argument("--dir", required=True)
p.add_argument("--clay", action="store_true")
p.add_argument("--lit", action="store_true")
p.add_argument("--only")
p.add_argument("--from", dest="eye")
p.add_argument("--to")
p.add_argument("--fov", type=float, default=50)
p.add_argument("--samples", type=int, default=32)
p.add_argument("--size", default="800x600")
a = p.parse_args()

if a.file.lower().endswith((".glb", ".gltf")):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=a.file)
else:
    bpy.ops.wm.open_mainfile(filepath=a.file)

scene = bpy.context.scene
layer = bpy.context.view_layer
print("device:", use_gpu())
scene.cycles.samples = a.samples
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = map(int, a.size.split("x"))
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.use_compositing = False
scene.render.use_sequencer = False

solid = [o for o in scene.objects if o.type in {"MESH", "CURVE", "SURFACE", "FONT", "META"} and not o.hide_render]
if a.only:
    # the named object and everything parented under it; * matches anything
    from fnmatch import fnmatch

    keep = set()
    for o in scene.objects:
        if fnmatch(o.name, a.only):
            keep |= {o, *o.children_recursive}
    for o in solid:
        o.hide_render = o not in keep
    solid = [o for o in solid if o in keep]
if not solid:
    raise SystemExit("nothing to render" + (f" matching '{a.only}'" if a.only else ""))

graph = bpy.context.evaluated_depsgraph_get()
corners = [o.matrix_world @ Vector(c) for o in solid for c in o.evaluated_get(graph).bound_box]
low = Vector(min(c[i] for c in corners) for i in range(3))
high = Vector(max(c[i] for c in corners) for i in range(3))
center = (low + high) / 2
radius = max((high - low).length / 2, 0.001)
print("size (m):", " x ".join(f"{v:.3f}" for v in high - low), "| objects:", len(solid))

if a.clay:
    clay = bpy.data.materials.new("kit-clay")
    clay.use_nodes = True
    bsdf = next(n for n in clay.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (0.55, 0.55, 0.55, 1)
    bsdf.inputs["Roughness"].default_value = 0.8
    layer.material_override = clay

if not a.lit:  # neutral studio light instead of the file's own
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 0
    for o in scene.objects:
        if o.type == "LIGHT":
            o.hide_render = True
    world = bpy.data.worlds.new("kit")
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.5, 0.55, 0.6, 1)
    bg.inputs[1].default_value = 0.5
    scene.world = world
    sun = bpy.data.objects.new("kit-sun", bpy.data.lights.new("kit-sun", "SUN"))
    sun.data.energy = 2.5
    sun.data.angle = 0.1
    sun.rotation_euler = (math.radians(50), 0, math.radians(35))
    scene.collection.objects.link(sun)

camera = bpy.data.objects.new("kit-cam", bpy.data.cameras.new("kit-cam"))
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.angle = math.radians(a.fov)


def shot(name, eye, target):
    camera.location = eye
    camera.rotation_euler = (target - eye).to_track_quat("-Z", "Y").to_euler()
    distance = (target - eye).length
    camera.data.clip_start = min(0.05, distance / 100)
    camera.data.clip_end = distance + radius * 4 + 1000
    scene.render.filepath = os.path.join(a.dir, name + ".png")
    bpy.ops.render.render(write_still=True)


if a.eye:
    eye = Vector(map(float, a.eye.split(",")))
    target = Vector(map(float, a.to.split(","))) if a.to else center
    shot("custom", eye, target)
    views = ["custom"]
else:
    fit = radius / math.sin(min(camera.data.angle_x, camera.data.angle_y) / 2) * 1.02
    directions = {
        "front": (0, -1, 0.05),
        "right": (1, 0, 0.05),
        "back": (0, 1, 0.05),
        "three-quarter": (0.8, -1, 0.6),
        "below": (-0.8, -1, -0.5),
        "top": (0, -0.001, 1),
    }
    for name, d in directions.items():
        shot(name, center + Vector(d).normalized() * fit, center)
    views = list(directions)
with open(os.path.join(a.dir, "views.json"), "w") as f:
    json.dump(views, f)
