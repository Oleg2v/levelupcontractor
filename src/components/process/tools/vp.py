import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sys, numpy as np
from edges import load_gray, blur, sobel
a, g = load_gray(sys.argv[1])
gb = blur(g, 1.2)
gx, gy = sobel(gb)
mag = np.hypot(gx, gy)
H, W = g.shape
thr = np.percentile(mag, 92)
ys, xs = np.nonzero(mag > thr)
# edge direction (perpendicular to gradient)
dx = -gy[ys, xs]; dy = gx[ys, xs]
n = np.hypot(dx, dy); dx /= n; dy /= n
ang = np.degrees(np.arctan2(dy, dx)) % 180
# keep oblique edges only (exclude within 8 deg of horizontal / vertical)
keep = (np.abs(ang - 90) > 8) & (ang > 8) & (ang < 172)
xs, ys, dx, dy, w = xs[keep], ys[keep], dx[keep], dy[keep], mag[ys[keep], xs[keep]]
rng = np.random.default_rng(1)
if len(xs) > 9000:
    idx = rng.choice(len(xs), 9000, replace=False, p=w / w.sum())
    xs, ys, dx, dy, w = xs[idx], ys[idx], dx[idx], dy[idx], np.ones(9000)
print('edge px', len(xs))
# accumulator grid
cx = np.arange(400, 1200, 2.0); cy = np.arange(300, 800, 2.0)
CX, CY = np.meshgrid(cx, cy)
acc = np.zeros_like(CX)
for i in range(0, len(xs), 300):
    px = xs[i:i+300, None, None]; py = ys[i:i+300, None, None]
    ddx = dx[i:i+300, None, None]; ddy = dy[i:i+300, None, None]
    # distance from cell to the line through p with direction d
    dist = np.abs((CX - px) * ddy - (CY - py) * ddx)
    acc += np.exp(-(dist ** 2) / (2 * 2.0 ** 2)).sum(0)
j = np.unravel_index(np.argmax(acc), acc.shape)
print('VP approx', cx[j[1]], cy[j[0]], 'score', acc[j])
# refine with a finer grid around the max
fx = np.arange(cx[j[1]] - 6, cx[j[1]] + 6, 0.25); fy = np.arange(cy[j[0]] - 6, cy[j[0]] + 6, 0.25)
FX, FY = np.meshgrid(fx, fy); acc2 = np.zeros_like(FX)
for i in range(0, len(xs), 300):
    px = xs[i:i+300, None, None]; py = ys[i:i+300, None, None]
    ddx = dx[i:i+300, None, None]; ddy = dy[i:i+300, None, None]
    dist = np.abs((FX - px) * ddy - (FY - py) * ddx)
    acc2 += np.exp(-(dist ** 2) / (2 * 1.5 ** 2)).sum(0)
j2 = np.unravel_index(np.argmax(acc2), acc2.shape)
print('VP refined', fx[j2[1]], fy[j2[0]])
