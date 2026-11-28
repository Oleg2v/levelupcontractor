# Process section — how the drawing and the 3D model were made

Source photo: `src/assets/photos/process/kitchen.jpg` (client photo, 1600×1066).
Python 3 + Pillow + NumPy only. Run from the repo root.

1. `vp.py <photo>` — finds the vanishing point by edge voting (797.5, 547.25). Hard-coded in geom.py.
2. `geom.py <out.json>` — the drawing, hand-measured on the photo and built through the VP:
   lines by group (guide, room, cab, fix, det), faces for the model, creases for occlusion.
3. `export_site.py <geom.json> src/components/process/kitchen-lines.json` — SVG path data for the site
   (overshoot on structure lines, strokes oriented away from the VP, ordered for the stagger).
4. `render.py <geom.json> <photo> src/assets/photos/process/kitchen-model.jpg` — the clay "3D model":
   every face becomes one warm-white material, lit by the photo's own light, plus ambient occlusion.
5. `overlay.py <geom.json> <photo> <out.png> fade` — check registration (lines over the photo at 2×).

Swapping the photo means re-measuring geom.py; the site code does not change.
