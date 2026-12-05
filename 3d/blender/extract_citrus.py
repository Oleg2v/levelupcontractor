"""Extract the three sprig meshes and their placements from Poly Haven's Island Tree 01.

blender -b island_tree_01.blend --python 3d/blender/extract_citrus.py -- sprigs.json
The JSON is a bake intermediate and belongs in 3d/.cache/.
"""
import json
from pathlib import Path
import sys

import bpy


def sprig(mesh):
    mesh.calc_loop_triangles()
    uv = mesh.uv_layers.active.data
    return {
        "vertices": [list(vertex.co) for vertex in mesh.vertices],
        "tris": [
            [[vertex, *uv[loop].uv] for vertex, loop in zip(face.vertices, face.loops)]
            for face in mesh.loop_triangles
        ],
    }


# Read the instances before the source geometry node merges them into one very large mesh.
graph = bpy.data.node_groups["island_tree_01_leaves"]
instances = graph.nodes["Realize Instances"].inputs["Geometry"].links[0].from_socket
graph.links.new(instances, graph.nodes["Group Output"].inputs[0])
tree_local = bpy.data.objects["island_tree_01_geometry_nodes"].matrix_world.inverted()
sprigs = {}
placements = []
for instance in bpy.context.evaluated_depsgraph_get().object_instances:
    obj = instance.object
    if not instance.is_instance or "leaves_" not in obj.name:
        continue
    if obj.name not in sprigs:
        sprigs[obj.name] = sprig(obj.data)
    placements.append([obj.name, [list(row) for row in tree_local @ instance.matrix_world]])

out = Path(sys.argv[sys.argv.index("--") + 1])
out.write_text(json.dumps({"sprigs": sprigs, "placements": placements}, separators=(",", ":")), encoding="utf8")
