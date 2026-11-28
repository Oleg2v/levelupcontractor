"""
Export the line drawing for the site: one compact JSON with SVG path data.
- lines get their overshoot (architect's sketch: strokes run a little past corners)
- lines are oriented to start at the end nearest the vanishing point, so the
  drawing grows out of the VP
- every element gets an order key (distance from the VP) for the stagger
usage: python3 -I export_site.py kitchen.json out.json
"""
import json, math, sys

geo = json.load(open(sys.argv[1]))
VP = geo['vp']
out = []


def f(v):
    s = f'{v:.1f}'
    return s[:-2] if s.endswith('.0') else s


def dist(x, y):
    return math.hypot(x - VP[0], y - VP[1])


for e in geo['e']:
    t = e['t']
    if t == 'l':
        x1, y1, x2, y2 = e['a']
        if e['g'] != 'guide' and dist(x2, y2) < dist(x1, y1):
            x1, y1, x2, y2 = x2, y2, x1, y1
        o = e.get('o') or 0
        if o:
            L = math.hypot(x2 - x1, y2 - y1) or 1
            ux, uy = (x2 - x1) / L, (y2 - y1) / L
            x1, y1, x2, y2 = x1 - ux * o, y1 - uy * o, x2 + ux * o, y2 + uy * o
        d = f'M{f(x1)} {f(y1)}L{f(x2)} {f(y2)}'
        key = min(dist(x1, y1), dist(x2, y2))
    elif t == 'pl':
        pts = e['a']
        d = 'M' + 'L'.join(f'{f(x)} {f(y)}' for x, y in pts) + ('Z' if e.get('c') else '')
        key = min(dist(x, y) for x, y in pts)
    elif t == 'e':
        cx, cy, rx, ry = e['a']
        d = f'M{f(cx - rx)} {f(cy)}A{f(rx)} {f(ry)} 0 1 0 {f(cx + rx)} {f(cy)}A{f(rx)} {f(ry)} 0 1 0 {f(cx - rx)} {f(cy)}'
        key = dist(cx, cy)
    else:
        d = e['d'].replace(', ', ' ')
        nums = [float(n) for n in __import__('re').findall(r'-?\d+\.?\d*', d)]
        key = min(dist(nums[i], nums[i + 1]) for i in range(0, len(nums) - 1, 2))
    out.append(dict(g=e['g'], w=e['w'], d=d, k=round(key)))

order = ['guide', 'room', 'cab', 'fix', 'det']
out.sort(key=lambda e: (order.index(e['g']), e['k']))
for e in out:
    del e['k']
json.dump(dict(w=geo['w'], h=geo['h'], vp=VP, lines=out), open(sys.argv[2], 'w'), separators=(',', ':'))
print(len(out), 'paths', sum(len(e['d']) for e in out), 'chars of path data')
