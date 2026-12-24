"""A throwaway scene that proves the kit works. Never shown to a model under test."""
import os

import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_cylinder_add(radius=3, depth=10, location=(0, 0, 5))
bpy.context.object.name = "Tower"
bpy.ops.mesh.primitive_torus_add(location=(0, -4, 2), rotation=(1.57, 0, 0))
bpy.context.object.name = "Lens"
os.makedirs("dist", exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath("world.blend"))
bpy.ops.export_scene.gltf(filepath="dist/world.glb", export_apply=True)
