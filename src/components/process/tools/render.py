"""
Clay "3D model" render of the kitchen, registered to the photo.
Faces come from geom.py (kitchen.json). Per-face shading is taken from the photo's
own light (robust, edge-preserving masked blur of luminance, normalized per face)
so the render keeps the real light falloff (under-cabinet glow, ceiling gradient)
while every material becomes one warm-white clay. Creases get ambient occlusion.
usage: python3 -I render.py kitchen.json photo.jpg out.(png|jpg)
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json, math
import numpy as np
from PIL import Image, ImageDraw
from overlay import path_points

geo = json.load(open(sys.argv[1]))
photo = Image.open(sys.argv[2]).convert('RGB')
out = sys.argv[3]
W, H = photo.size
A = np.asarray(photo).astype(np.float32) / 255.0
Lum = 0.2126 * A[..., 0] + 0.7152 * A[..., 1] + 0.0722 * A[..., 2]
SS = 4  # supersampling for coverage masks


def box_blur(img, r):
    if r < 1:
        return img
    r = int(r)
    p = np.pad(img, ((0, 0), (r + 1, r)), mode='edge')
    c = np.cumsum(p, axis=1)
    img = (c[:, 2 * r + 1:] - c[:, :-2 * r - 1]) / (2 * r + 1)
    p = np.pad(img, ((r + 1, r), (0, 0)), mode='edge')
    c = np.cumsum(p, axis=0)
    return (c[2 * r + 1:, :] - c[:-2 * r - 1, :]) / (2 * r + 1)


def gblur(img, sigma):
    # 3 box passes approximate a Gaussian
    r = max(1, int(round(math.sqrt(12 * sigma * sigma / 3 + 1) / 2 - 0.5)))
    for _ in range(3):
        img = box_blur(img, r)
    return img


def coverage(face):
    im = Image.new('L', (W * SS, H * SS), 0)
    d = ImageDraw.Draw(im)
    if 'p' in face:
        polys = [[(x * SS, y * SS) for x, y in face['p']]]
    else:
        polys = [[(x * SS, y * SS) for x, y in poly] for poly in path_points(face['d'])]
    for poly in polys:
        if len(poly) >= 3:
            d.polygon(poly, fill=255)
    im = im.resize((W, H), Image.BOX)
    return np.asarray(im).astype(np.float32) / 255.0


MAT = {
    # albedo, mode, param, tint.  mode 'photo': param = shading gamma (photo light, robust blur);
    # mode 'grad': param = (dx, dy, k) synthetic gradient along a direction across the face
    'ceiling': (0.90, 'photo', 0.9, (1.0, 1.0, 1.0)),
    'wall': (0.93, 'photo', 0.8, (1.0, 1.0, 1.0)),
    'wall_l': (0.83, 'photo', 0.8, (1.0, 1.0, 1.0)),
    'wall_far': (0.92, 'grad', (0, 1, 0.10), (1.0, 1.0, 1.0)),
    'door': (0.70, 'grad', (0, 1, 0.08), (1.0, 1.0, 1.0)),
    'glass': (0.97, 'grad', (0, 1, 0.05), (0.97, 0.99, 1.02)),
    'prop': (0.97, 'grad', (1, 0.4, -0.16), (1.0, 1.0, 1.0)),
    'column': (0.56, 'grad', (0, 1, 0.12), (1.0, 1.0, 1.0)),
    'floor': (0.73, 'photo', 0.9, (1.03, 1.0, 0.95)),
    'kick': (0.34, 'grad', (1, 0, 0.1), (1.0, 1.0, 1.0)),
    'front': (0.905, 'grad', (0, 1, -0.10), (1.0, 1.0, 1.0)),
    'side': (0.71, 'grad', (1, -0.3, 0.16), (1.0, 1.0, 1.0)),
    'side_r': (0.70, 'grad', (0, 1, -0.08), (1.0, 1.0, 1.0)),
    'side_i': (0.75, 'grad', (-1, -0.3, 0.14), (1.0, 1.0, 1.0)),
    'appliance': (0.66, 'grad', (0, 1, -0.12), (0.985, 1.0, 1.02)),
    'appliance_top': (0.78, 'grad', (0, 1, 0.08), (0.985, 1.0, 1.02)),
    'appliance_side': (0.67, 'grad', (-1, -0.3, 0.12), (0.985, 1.0, 1.02)),
    'top': (0.985, 'photo', 0.45, (1.0, 1.0, 1.0)),
    'edge': (0.86, 'grad', (1, 0, 0.04), (1.0, 1.0, 1.0)),
    'edge_l': (0.84, 'grad', (1, -0.5, 0.06), (1.0, 1.0, 1.0)),
    'sink': (0.50, 'grad', (0, 1, 0.3), (1.0, 1.0, 1.0)),
    'under': (0.62, 'grad', (1, 0, 0.06), (1.0, 1.0, 1.0)),
    'frame': (0.78, 'grad', (0, 1, 0.06), (1.0, 1.0, 1.0)),
    'jamb': (0.94, 'grad', (0, 1, 0.04), (1.0, 1.0, 1.0)),
}

# palette stops (value -> warm clay rgb, cool-neutral shadows)
STOPS = np.array([0.0, 0.45, 0.75, 1.0], np.float32)
COLS = np.array([[58, 58, 60], [141, 139, 137], [214, 209, 201], [250, 247, 241]], np.float32) / 255.0


def palette(v):
    v = np.clip(v, 0, 1)
    out = np.zeros(v.shape + (3,), np.float32)
    for c in range(3):
        out[..., c] = np.interp(v, STOPS, COLS[:, c])
    return out


canvas = np.ones((H, W, 3), np.float32) * COLS[-1]
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)
for f in geo['f']:
    cov = coverage(f)
    mask = cov > 0.5
    if mask.sum() < 4:
        continue
    m = f['m']
    if m in ('sky', 'pglass'):
        continue
    alb, mode, prm, tint = MAT[m]
    if mode == 'photo':
        med = float(np.median(Lum[mask]))
        # pass 1: broad robust estimate around the face median
        w = mask * np.exp(-((Lum - med) / 0.12) ** 2)
        S1 = np.where(gblur(w, 30) > 1e-3, gblur(Lum * w, 30) / np.maximum(gblur(w, 30), 1e-6), med)
        # pass 2: reject anything that deviates from the broad light (objects, grain, handles)
        w2 = mask * np.exp(-((Lum - S1) / 0.05) ** 2)
        den = gblur(w2, 16)
        S = np.where(den > 1e-3, gblur(Lum * w2, 16) / np.maximum(den, 1e-6), S1)
        r = np.clip(S / max(med, 1e-3), 0.5, 1.6)
        v = alb * r ** prm
    else:
        dx, dy, k = prm
        n = math.hypot(dx, dy) or 1
        proj = (XX * dx + YY * dy) / n
        lo, hi = float(proj[mask].min()), float(proj[mask].max())
        t = (proj - lo) / max(hi - lo, 1e-3)
        v = alb * (1 + k * (t - 0.5))
    col = palette(v) * np.array(tint, np.float32)
    a = cov[..., None]
    canvas = canvas * (1 - a) + col * a

# window glass: soft sky gradient (a render's environment light)
for f in geo['f']:
    if f['m'] != 'sky':
        continue
    cov = coverage(f)
    ys = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    top = np.array([0.80, 0.86, 0.92], np.float32)
    bot = np.array([0.95, 0.965, 0.975], np.float32)
    t = np.clip((ys - 0.12) / 0.4, 0, 1)
    sky = (top * (1 - t[..., None]) + bot * t[..., None]) * np.ones((1, W, 1), np.float32)
    a = cov[..., None]
    canvas = canvas * (1 - a) + sky * a

# ambient occlusion along concave creases
ao = Image.new('F', (W, H), 0.0)
d = ImageDraw.Draw(ao)
for x1, y1, x2, y2, s in geo['crease']:
    d.line([(x1, y1), (x2, y2)], fill=float(s), width=2)
ao = np.asarray(ao, np.float32)
occl = 1.0 - 0.30 * np.clip(gblur(ao, 3.5) * 2.6, 0, 1) - 0.12 * np.clip(gblur(ao, 14.0) * 6.0, 0, 1)
canvas *= occl[..., None]

# pendant glass: lighten what is behind, keep it subtle
for f in geo['f']:
    if f['m'] != 'pglass':
        continue
    cov = coverage(f)[..., None]
    canvas = canvas * (1 - cov) + (canvas * 0.9 + 0.1) * cov

# lights: recessed cans (cool white) and the two pendant bulbs (warm glow)
def soft_spot(cx, cy, rx, ry, sigma):
    m = Image.new('F', (W, H), 0.0)
    ImageDraw.Draw(m).ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=1.0)
    return np.asarray(m, np.float32), gblur(np.asarray(m, np.float32), sigma)

for cx, cy, rx, ry in [(648, 122, 24, 8), (1558, 127, 25, 7)]:
    core, halo = soft_spot(cx, cy, rx, ry, 14)
    canvas = canvas + (1 - canvas) * np.clip(core * 0.9 + halo * 0.5, 0, 1)[..., None]
warm = np.array([1.0, 0.80, 0.55], np.float32)
for cx, cy, rx, ry, sg in [(1327, 350, 12, 22, 22), (1513, 270, 15, 28, 28)]:
    core, halo = soft_spot(cx, cy, rx, ry, sg)
    g = np.clip(halo * 2.8, 0, 1)[..., None] ** 1.3
    canvas = canvas * (1 - 0.62 * g) + warm * 0.62 * g
    c = np.clip(gblur(core, 3) * 1.2, 0, 1)[..., None]
    canvas = canvas * (1 - c) + np.array([1.0, 0.95, 0.86], np.float32) * c

# gentle lens vignette, like a presentation render
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
rr = ((xx - W * 0.5) / (W * 0.62)) ** 2 + ((yy - H * 0.52) / (H * 0.7)) ** 2
canvas *= (1 - 0.10 * np.clip(rr, 0, 1.6))[..., None]

img = Image.fromarray((np.clip(canvas, 0, 1) * 255 + 0.5).astype(np.uint8))
if out.lower().endswith(('.jpg', '.jpeg')):
    img.save(out, quality=95, subsampling=0)
else:
    img.save(out)
print('saved', out, img.size)
