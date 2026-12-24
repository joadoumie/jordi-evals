"""Checks run by `node kit.mjs doctor`. Prints one line: PROBE {json}."""
import json
import os
import sys
import tempfile
import time

import bpy
from kit_gpu import devices, find_backend, use_gpu


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=False)
    bpy.ops.mesh.primitive_monkey_add(location=(0, 0, 2))
    bpy.context.object.modifiers.new("s", "SUBSURF").render_levels = 2


def render(backend):
    scene()
    device = use_gpu(backend)
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = 960, 540
    s.render.resolution_percentage = 100
    s.cycles.samples = 64
    path = os.path.join(tempfile.mkdtemp(), "probe.png")
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)  # the first one also loads kernels
    start = time.time()
    bpy.ops.render.render(write_still=True)
    seconds = round(time.time() - start, 1)
    pixels = bpy.data.images.load(path).pixels[:]
    if max(pixels[0::4]) - min(pixels[0::4]) < 0.1:
        return {"error": "the test frame came out blank"}
    if backend != "CPU" and device == "CPU":
        return {"error": "fell back to the cpu"}
    return {"seconds": seconds, "device": device}


def export(path):
    scene()
    o = bpy.context.object
    image = bpy.data.images.new("t", 64, 64)
    image.generated_type = "COLOR_GRID"
    image.pack()
    mat = bpy.data.materials.new("m")
    mat.use_nodes = True
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    mat.node_tree.links.new(tex.outputs[0], bsdf.inputs["Base Color"])
    o.data.materials.append(mat)
    bpy.ops.export_scene.gltf(filepath=path)
    return {"ok": os.path.exists(path)}


def listing():
    backend = find_backend()
    return {
        "version": bpy.app.version_string,
        "backend": backend,
        "devices": [d.name for d in devices(backend)] if backend else [],
    }


try:
    result = {"list": listing, "render": render, "export": export}[sys.argv[1]](*sys.argv[2:])
except Exception as e:
    result = {"error": f"{type(e).__name__}: {e}".strip()}
print("\nPROBE " + json.dumps(result), flush=True)
