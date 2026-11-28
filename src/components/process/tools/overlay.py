import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json, re, math
from PIL import Image, ImageDraw

def path_points(d, steps=24):
    toks = re.findall(r'[MLHVCQZmlhvcqz]|-?\d*\.?\d+(?:e-?\d+)?', d)
    i = 0; cmd = None; cur = (0, 0); start = (0, 0); polys = []; pts = []
    def num():
        nonlocal i
        v = float(toks[i]); i += 1; return v
    while i < len(toks):
        t = toks[i]
        if re.match(r'[A-Za-z]', t):
            cmd = t; i += 1
            if cmd in 'Zz':
                pts.append(start); polys.append(pts); pts = []; cur = start
                continue
        if cmd == 'M':
            if pts: polys.append(pts)
            cur = (num(), num()); start = cur; pts = [cur]; cmd = 'L'
        elif cmd == 'L':
            cur = (num(), num()); pts.append(cur)
        elif cmd == 'H':
            cur = (num(), cur[1]); pts.append(cur)
        elif cmd == 'V':
            cur = (cur[0], num()); pts.append(cur)
        elif cmd == 'C':
            c1 = (num(), num()); c2 = (num(), num()); p = (num(), num())
            for k in range(1, steps + 1):
                u = k / steps
                x = (1-u)**3*cur[0] + 3*(1-u)**2*u*c1[0] + 3*(1-u)*u*u*c2[0] + u**3*p[0]
                y = (1-u)**3*cur[1] + 3*(1-u)**2*u*c1[1] + 3*(1-u)*u*u*c2[1] + u**3*p[1]
                pts.append((x, y))
            cur = p
        elif cmd == 'Q':
            c1 = (num(), num()); p = (num(), num())
            for k in range(1, steps + 1):
                u = k / steps
                x = (1-u)**2*cur[0] + 2*(1-u)*u*c1[0] + u*u*p[0]
                y = (1-u)**2*cur[1] + 2*(1-u)*u*c1[1] + u*u*p[1]
                pts.append((x, y))
            cur = p
        else:
            raise ValueError(cmd)
    if pts: polys.append(pts)
    return polys

def element_polys(e):
    t = e['t']
    if t == 'l':
        x1, y1, x2, y2 = e['a']
        return [[(x1, y1), (x2, y2)]]
    if t == 'pl':
        pts = [tuple(p) for p in e['a']]
        if e.get('c'): pts = pts + [pts[0]]
        return [pts]
    if t == 'e':
        cx, cy, rx, ry = e['a']
        return [[(cx + rx * math.cos(2 * math.pi * k / 48), cy + ry * math.sin(2 * math.pi * k / 48)) for k in range(49)]]
    if t == 'p':
        return path_points(e['d'])

if __name__ == '__main__':
    geo = json.load(open(sys.argv[1]))
    base = Image.open(sys.argv[2]).convert('RGB')
    out = sys.argv[3]
    mode = sys.argv[4] if len(sys.argv) > 4 else 'photo'
    if mode == 'white':
        base = Image.new('RGB', base.size, (245, 241, 234))
    elif mode == 'fade':
        base = Image.blend(base, Image.new('RGB', base.size, (255, 255, 255)), 0.35)
    S = 2
    big = base.resize((base.width * S, base.height * S), Image.LANCZOS)
    d = ImageDraw.Draw(big, 'RGBA')
    col = {'guide': (166, 74, 40, 200), 'room': (255, 0, 60, 255), 'cab': (0, 90, 255, 255), 'fix': (0, 170, 60, 255), 'det': (200, 0, 200, 255)}
    if mode == 'white':
        col = {k: (29, 28, 26, 230) for k in col}; col['guide'] = (166, 74, 40, 160)
    for e in geo['e']:
        for poly in element_polys(e):
            d.line([(x * S, y * S) for x, y in poly], fill=col[e['g']], width=max(1, e['w'] if mode != 'white' else e['w']))
    big.save(out)
