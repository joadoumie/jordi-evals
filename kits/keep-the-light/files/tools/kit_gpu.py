"""Pick the best Cycles device. In your own scripts: `from kit_gpu import use_gpu; use_gpu()`."""
import json
import os
import re

import bpy

BACKENDS = ("OPTIX", "HIP", "CUDA", "METAL", "ONEAPI")
# Laptops list the slow integrated GPU next to the real one.
INTEGRATED = re.compile(r"\b\d{3}M\b|Radeon(\(TM\))? Graphics|UHD|Iris", re.I)


def devices(backend):
    """The GPUs a backend can use, without the integrated one if there is a better one."""
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = backend
    except TypeError:  # this build of Blender doesn't have the backend
        return []
    prefs.refresh_devices()
    gpus = [d for d in prefs.devices if d.type == backend]
    return [d for d in gpus if not INTEGRATED.search(d.name)] or gpus


def find_backend():
    return next((b for b in BACKENDS if devices(b)), None)


def use_gpu(backend=None):
    """Render the current scene with Cycles on the GPU, or the CPU if there's no working one.

    Uses what `node kit.mjs doctor` found to work. Call it after loading a file or
    resetting the scene. Returns the name of the device.
    """
    if backend is None:
        try:
            with open(os.environ["KIT_MACHINE"], encoding="utf-8") as f:
                backend = json.load(f)["cycles"]["backend"]
        except (KeyError, OSError, ValueError):
            backend = find_backend() or "CPU"
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    chosen = devices(backend) if backend != "CPU" else []
    if not chosen:
        scene.cycles.device = "CPU"
        return "CPU"
    names = {d.id for d in chosen}
    for d in bpy.context.preferences.addons["cycles"].preferences.devices:
        d.use = d.id in names
    scene.cycles.device = "GPU"
    return ", ".join(d.name for d in chosen)
