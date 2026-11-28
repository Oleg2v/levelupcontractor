"""
Line geometry for the Process section kitchen drawing, registered to
2026_06_kitchen-1.jpeg (1600 x 1066). One-point perspective, VP measured by
edge voting (see vp.py). All receding lines are built through the VP so the
drawing is perspective-true.

Groups (draw order): guide -> room -> cab -> fix -> det
Weights: 3 = structure, 2 = objects, 1 = details
"""
import json, math, sys

W, H = 1600, 1066
VP = (797.5, 547.25)


def ray_y(p, x):
    return VP[1] + (p[1] - VP[1]) * (x - VP[0]) / (p[0] - VP[0])


def ray_x(p, y):
    return VP[0] + (p[0] - VP[0]) * (y - VP[1]) / (p[1] - VP[1])


def th_y(theta, x):
    return VP[1] + math.tan(math.radians(theta)) * (x - VP[0])


def kick_y(x):
    return ray_y((622, 880), x)


def th_x(theta, y):
    return VP[0] + (y - VP[1]) / math.tan(math.radians(theta))


E = []


def L(g, x1, y1, x2, y2, w=2, o=0):
    E.append(dict(g=g, t='l', a=[x1, y1, x2, y2], w=w, o=o))


def P(g, pts, w=2, closed=False, o=0):
    E.append(dict(g=g, t='pl', a=[list(p) for p in pts], w=w, c=closed, o=o))


def D(g, d, w=2, anchor=None):
    E.append(dict(g=g, t='p', d=d, w=w, anchor=anchor))


def Rx(g, p, x2, w=2, o=0):
    """Receding segment from p along its VP ray to x = x2."""
    L(g, p[0], p[1], x2, ray_y(p, x2), w, o)


def Rth(g, theta, xa, xb, w=2, o=0):
    L(g, xa, th_y(theta, xa), xb, th_y(theta, xb), w, o)


def V(g, x, y1, y2, w=2, o=0):
    L(g, x, y1, x, y2, w, o)


def Hh(g, y, x1, x2, w=2, o=0):
    L(g, x1, y, x2, y, w, o)


def rect(g, x1, y1, x2, y2, w=1):
    P(g, [(x1, y1), (x2, y1), (x2, y2), (x1, y2)], w, closed=True)


# ------------------------------------------------------------------ guide
# Horizon through the vanishing point, drawn outwards from the VP.
L('guide', VP[0], VP[1], 0, VP[1], 1)
L('guide', VP[0], VP[1], W, VP[1], 1)
# Construction rays from the VP through the room's key corners to the frame edge.
for p in [(465, 214.5), (1150, 214.5), (622, 880), (1003, 1066), (40, 437.3), (40, 946.6)]:
    # extend from VP through p to the image border
    dx, dy = p[0] - VP[0], p[1] - VP[1]
    ts = []
    for tx in ((0 - VP[0]) / dx if dx else 1e9, (W - VP[0]) / dx if dx else 1e9):
        if tx > 0: ts.append(tx)
    for ty in ((0 - VP[1]) / dy if dy else 1e9, (H - VP[1]) / dy if dy else 1e9):
        if ty > 0: ts.append(ty)
    t = min(ts)
    L('guide', VP[0], VP[1], VP[0] + dx * t, VP[1] + dy * t, 1)

# ------------------------------------------------------------------ room
CEIL_Y = 214.5          # back wall / ceiling
CORNER_X = 465.5        # left wall / back wall corner
Hh('room', CEIL_Y, CORNER_X, 1150, 3, o=10)
L('room', ray_x((CORNER_X, CEIL_Y), 0), 0, CORNER_X, CEIL_Y, 3, o=10)   # left wall / ceiling
V('room', CORNER_X, CEIL_Y, 512, 3, o=8)                                  # wall corner (above backsplash)
V('room', 1150, CEIL_Y, 640, 3, o=8)                                      # end of back wall
V('room', 40, 0, H, 3)                                                    # near wall edge (left)
Hh('room', 385, 1150, W, 2, o=8)                                          # living-room wall / ceiling
# Back counter run: top surface back edge, front edge, front face bottom
Hh('room', 627, CORNER_X, 826, 3, o=8)
Hh('room', 637.5, 625, 826, 3, o=8)
Hh('room', 650, 622, 826, 2)
Hh('room', 637.5, 1057, 1183, 3, o=8)
Hh('room', 650, 1057, 1183, 2)
V('room', 1183, 637.5, 650, 2)
# Left counter run: wall junction, front edge (top), front face (bottom)
Rx('room', (CORNER_X, 627), 40, 3, o=10)
Rth('room', 152.2, 625, 40, 3, o=10)
Rth('room', 148.95, 622, 40, 3, o=6)
# Floor lines: back run kick + left run cabinet bottom
Hh('room', 877, 623.5, 826, 2)
Hh('room', 911, 605, 828, 3, o=8)
Rx('room', (622, 880), th_x(117.81, 1066), 3, o=8)
# Island top: far edge, left arris, thickness, far corner, cabinet corner
ISL_Y = 670.5
ISL_X = th_x(31.9, ISL_Y)
Hh('room', ISL_Y, ISL_X, W, 3, o=8)
Rth('room', 31.9, ISL_X, W, 3, o=8)
V('room', ISL_X, ISL_Y, th_y(35.15, ISL_X), 2)
Rth('room', 35.15, ISL_X, th_x(35.15, H), 2)
V('room', 1003, th_y(35.15, 1003), H, 3, o=8)

# ------------------------------------------------------------------ cab
# Back-wall uppers (to the ceiling): outer box, door gaps, underside
UP_B = 512
V('cab', 478, CEIL_Y, UP_B, 2, o=6)
V('cab', 797, CEIL_Y, UP_B, 2, o=6)
Hh('cab', UP_B, 478, 797, 2, o=6)
V('cab', 594.2, CEIL_Y + 4, UP_B - 1, 1)
V('cab', 709.6, CEIL_Y + 4, UP_B - 1, 1)
Rx('cab', (478, UP_B), ray_x((478, UP_B), 519.4), 1)
Hh('cab', 519.4, ray_x((478, UP_B), 519.4), 797, 1)
# Right tall upper: front, side panel
V('cab', 1057.5, CEIL_Y, 514, 2, o=6)
V('cab', 1147.5, CEIL_Y, 514, 2, o=6)
Hh('cab', 514, 1057.5, 1147.5, 2, o=6)
Rx('cab', (1057.5, CEIL_Y + 1.5), 1041, 1)
V('cab', 1041, ray_y((1057.5, CEIL_Y + 1.5), 1041), ray_y((1057.5, 514), 1041), 1)
Rx('cab', (1057.5, 514), 1041, 1)
# Left wall upper (close to camera): bottom edge, end
Rx('cab', (40, 437.3), 232, 2, o=6)
V('cab', 232, 0, ray_y((40, 437.3), 232), 2, o=6)
# Back base cabinets left of the range
V('cab', 622, 650, 877, 2)
V('cab', 713, 650, 877, 1)
Hh('cab', 693, 713, 826, 1)
# Left run base cabinets: far end, doors, dishwasher, near door gap
V('cab', 600, th_y(148.95, 600), kick_y(600), 2)
V('cab', 560, th_y(148.95, 560), kick_y(560), 1)
V('cab', 525, th_y(148.95, 525), H, 2)
V('cab', 425, th_y(148.95, 425), H, 2)
V('cab', 311, th_y(148.95, 311), H, 1)
# Island cabinet face: column gaps and drawer gaps
V('cab', 1050.5, th_y(35.15, 1050.5) + 50, H, 1)
V('cab', 1231, th_y(35.15, 1231), H, 2)
Rth('cab', 45.1, 1003, 1231, 1)
Rth('cab', 58.3, 1050.5, th_x(58.3, H), 1)
# Island dishwasher
V('cab', 1242, 936, H, 1)
Rth('cab', 40.85, 1242, th_x(40.85, H), 1)

# ------------------------------------------------------------------ fix
# Hood: chimney, canopy, lip, underside
rect('fix', 886, CEIL_Y, 967, 367, 2)
P('fix', [(886, 367), (827, 385.5), (1041, 385.5), (967, 367)], 2)
P('fix', [(826, 385.5), (826, 400), (1041.5, 400), (1041.5, 385.5)], 2)
P('fix', [(826, 400), (ray_x((826, 400), 414), 414), (ray_x((1041.5, 400), 414), 414), (1041.5, 400)], 1)
# Range: backguard, cooktop, front, door, drawer
P('fix', [(828, 622), (828, 558), (1021, 558), (1021, 622)], 2)
P('fix', [(828, 622), (826, 640), (1057, 640), (1021, 622)], 2)
P('fix', [(826, 640), (826, 918), (1003, 918)], 2)
V('fix', 1057, 640, 677, 2)
Hh('fix', 677.5, 826, 1003, 1)
Hh('fix', 841, 826, 1003, 1)
Hh('fix', 871, 826, 1003, 1)
Hh('fix', 685, 836, 1003, 1)          # door handle
for kx in (863.5, 894, 944, 991, 1022):  # knobs
    E.append(dict(g='fix', t='e', a=[kx, 661, 8, 9.5], w=1))
# Sink cut-out (perspective-true)
sbl = (418, 652.5); sbr = (566, 652.5)
sfr = (ray_x(sbr, 685.5), 685.5); sfl = (ray_x(sbl, 685.5), 685.5)
P('fix', [sbl, sbr, sfr, sfl], 2, closed=True)
# Faucet
D('fix', 'M333 664 V621 H351 V664 M342 621 V523 C342 487 358 478 381 478 C406 478 425 493 427 520 V553', 2)
D('fix', 'M420 553 H436 V598 H420 Z M339 590 L420 557', 1)
# Window on the left wall
P('fix', [(235, 135), (383.5, 242.5), (383.5, 536), (235, 529)], 2)
P('fix', [(235, 154.2), (375, 252), (375, 524), (235, 516.3)], 1)
V('fix', 263, 173.7, 517.8, 1)
V('fix', 302, 200.9, 520, 1)
P('fix', [(235, 118.2), (398, 242.5), (398, 540), (235, 536)], 1)
# Pendants: rods, hubs, legs, sockets, glass
for (rx, ytop, hub, ll, rl, sock, glass) in [
    (1323, 0, 228, ((1318, 233), (1306, 320)), ((1328, 233), (1346, 305)), (1317, 290, 1335, 323),
     'M1309 292 C1293 310 1281 334 1281 361 C1281 391 1302 411 1331 411 C1360 411 1381 391 1381 361 C1381 334 1366 309 1347 291 C1336 283 1320 283 1309 292 Z'),
    (1509, 0, 104, ((1503, 112), (1482, 184)), ((1515, 112), (1545, 204)), (1497, 183, 1528, 230),
     'M1486 190 C1460 210 1441 240 1441 272 C1441 316 1474 350 1515 350 C1556 350 1590 316 1590 272 C1590 240 1570 210 1544 191 C1526 180 1504 180 1486 190 Z'),
]:
    V('fix', rx, ytop, hub, 1)
    L('fix', *ll[0], *ll[1], 1)
    L('fix', *rl[0], *rl[1], 1)
    rect('fix', *sock, 1)
    D('fix', glass, 2, anchor=(rx, hub))

# ------------------------------------------------------------------ det
# Upper door pulls
V('det', 591, 462, 498, 1)
V('det', 791.5, 462, 498, 1)
V('det', 1062, 462, 498, 1)
V('det', 230, 343, 432, 1)
# Back base pulls (top-edge pulls)
Hh('det', 655, 728, 817, 1)
Hh('det', 699, 728, 817, 1)
Hh('det', 647, 641, 705, 1)
# Left run pulls (along VP rays)
for p, x2 in [((417, 786), 337), ((419, 883), 330), ((200, 917), 40), ((300, 987), 193), ((527, 722), 420),
              ((563, 756), 530), ((597, 726), 573)]:
    Rx('det', p, x2, 1)
# Island pulls
for p, x2 in [((1010, 700), 1040), ((1086, 757), 1150), ((1010, 767), 1040), ((1088, 850), 1155), ((1088, 1040), 1115)]:
    Rx('det', p, x2, 1)
# Ceiling: recessed lights, vent
E.append(dict(g='det', t='e', a=[648, 122, 26, 9], w=1))
E.append(dict(g='det', t='e', a=[1558, 127, 27, 8], w=1))
rect('det', 824, 92, 904, 123, 1)
# Outlets
rect('det', 503, 548, 518, 577, 1)
rect('det', 1081, 548, 1120, 577, 1)
# Living room: door, sidelight, picture
rect('det', 1320, 437, 1457, 600, 1)
V('det', 1339, 457, 600, 1)
V('det', 1362, 457, 600, 1)
V('det', 1437, 457, 600, 1)
Hh('det', 457, 1339, 1437, 1)
rect('det', 1161, 458, 1246, 563, 1)
rect('det', 1166.5, 463.5, 1241.5, 557.5, 1)
# Floor planks between the runs (VP rays)
for x912 in (637, 689, 741, 794, 847, 900, 953):
    L('det', x912, 912, ray_x((x912, 912), H), H, 1)
# Under-cabinet light line, backsplash/counter of hood wall
Hh('det', 627, 1057, 1150, 1)

# Pot filler
D('fix', 'M897 483 V506 M903 486 H972 M903 501 H968 M972 486 V501 M984 474 V491 M971 506 V526', 1)
# Crocks on the back counter (utensils) and by the sink (canisters)
D('det', 'M738 590 V620 Q738 626 744 626 H773 Q779 626 779 620 V590 M738 590 H779', 1)
D('det', 'M779 592 H817 V621 Q817 626 812 626 H779', 1)
D('det', 'M442.5 588 V633 Q442.5 640 449 640 H486 Q492.5 640 492.5 633 V588 C492.5 583 442.5 583 442.5 588 C442.5 592 492.5 592 492.5 588', 1)
D('det', 'M455 576 C455 571 507.5 571 507.5 576 V631 Q507.5 637.5 502 637.5 H492.5', 1)
# Vase and a loose sketch of the grass in it
D('det', 'M172 627 C175 638 178 646 176 652 C162 662 158 684 165 700 C170 709 181 712 203 712 C225 712 237 709 241 700 C248 684 244 662 230 652 C228 645 231 636 236 626 C215 622 192 622 172 627 Z', 1)
for d in ['M196 624 Q160 560 127 466', 'M199 623 Q182 540 170 455', 'M204 622 Q210 540 214 456', 'M208 622 Q230 500 262 392',
          'M212 622 Q250 520 300 458', 'M216 620 Q268 560 320 548', 'M192 624 Q150 590 114 548', 'M206 622 Q236 470 290 384']:
    D('det', d, 1)
# Sofa in the living room (loose)
D('det', 'M1150 612 C1165 600 1180 596 1196 598 C1240 596 1300 598 1350 601 C1385 600 1410 604 1424 614 V668 M1272 646 H1424 M1272 646 V668', 1)
# Fruit bowl on the island
D('det', 'M1426 728 C1432 762 1510 780 1600 781 M1430 752 C1446 786 1520 798 1600 798', 1)

# ================================================================== faces (for the clay render)
# (name, material, polygon) painted in order (back to front)
F = []


def face(name, mat, pts):
    if isinstance(pts, str):
        F.append(dict(n=name, m=mat, d=pts))
    else:
        F.append(dict(n=name, m=mat, p=[[round(x, 1), round(y, 1)] for x, y in pts]))


KICK_B = th_x(117.81, H)
ISL_B = th_x(35.15, H)
face('ceiling', 'ceiling', [(ray_x((CORNER_X, CEIL_Y), 0), 0), (W, 0), (W, 385), (1150, 385), (1150, CEIL_Y), (CORNER_X, CEIL_Y)])
face('wall_left', 'wall_l', [(40, 0), (ray_x((CORNER_X, CEIL_Y), 0), 0), (CORNER_X, CEIL_Y), (CORNER_X, 627), (40, ray_y((CORNER_X, 627), 40))])
face('wall_back', 'wall', [(CORNER_X, CEIL_Y), (1150, CEIL_Y), (1150, 640), (CORNER_X, 640)])
face('wall_living', 'wall_far', [(1150, 385), (W, 385), (W, 672), (1150, 672)])
face('door', 'door', [(1320, 437), (1457, 437), (1457, 672), (1320, 672)])
face('door_glass', 'glass', [(1339, 457), (1362, 457), (1362, 600), (1339, 600)])
face('picture', 'prop', [(1161, 458), (1246, 458), (1246, 563), (1161, 563)])
face('sofa', 'prop', 'M1150 612 C1165 600 1180 596 1196 598 C1240 596 1300 598 1350 601 C1385 600 1410 604 1424 614 V668 H1150 Z')
face('column', 'column', [(0, 0), (40, 0), (40, H), (0, H)])
face('floor', 'floor', [(605, 911), (1003, 911), (1003, H), (KICK_B, H)])
face('kick_back', 'kick', [(623.5, 877), (826, 877), (828, 911), (605, 911)])
face('base_back', 'front', [(622, 650), (826, 650), (826, 877), (623.5, 877)])
face('base_left', 'side', [(622, th_y(148.95, 622)), (40, th_y(148.95, 40)), (40, H), (KICK_B, H), (622, 880)])
face('dw_left', 'appliance', [(425, th_y(148.95, 425)), (525, th_y(148.95, 525)), (525, H), (425, H)])
face('counter_top', 'top', [(CORNER_X, 627), (826, 627), (826, 637.5), (625, 637.5), (40, th_y(152.2, 40)), (40, ray_y((CORNER_X, 627), 40))])
face('counter_edge_b', 'edge', [(622, 637.5), (826, 637.5), (826, 650), (622, 650)])
face('counter_edge_l', 'edge_l', [(625, 637.5), (40, th_y(152.2, 40)), (40, th_y(148.95, 40)), (622, th_y(148.95, 622))])
face('sink', 'sink', [sbl, sbr, sfr, sfl])
face('counter_r_top', 'top', [(1057, 627), (1183, 627), (1183, 637.5), (1057, 637.5)])
face('counter_r_edge', 'edge', [(1057, 637.5), (1183, 637.5), (1183, 650), (1057, 650)])
face('base_right', 'front', [(1057, 650), (1170, 650), (1170, 672), (1057, 672)])
face('uppers', 'front', [(478, CEIL_Y), (797, CEIL_Y), (797, UP_B), (478, UP_B)])
face('uppers_under', 'under', [(478, UP_B), (797, UP_B), (797, 519.4), (ray_x((478, UP_B), 519.4), 519.4)])
face('tall_upper', 'front', [(1057.5, CEIL_Y), (1147.5, CEIL_Y), (1147.5, 514), (1057.5, 514)])
face('tall_side', 'side_r', [(1057.5, CEIL_Y + 1.5), (1041, ray_y((1057.5, CEIL_Y + 1.5), 1041)), (1041, ray_y((1057.5, 514), 1041)), (1057.5, 514)])
face('upper_left', 'side', [(40, 0), (232, 0), (232, ray_y((40, 437.3), 232)), (40, 437.3)])
face('window_frame', 'frame', [(235, 135), (383.5, 242.5), (383.5, 536), (235, 529)])
face('window_glass', 'sky', [(235, 154.2), (375, 252), (375, 524), (235, 516.3)])
face('window_jamb', 'jamb', [(383.5, 242.5), (398, 242.5), (398, 540), (383.5, 536)])
face('hood_chimney', 'appliance', [(886, CEIL_Y), (967, CEIL_Y), (967, 367), (886, 367)])
face('hood_canopy', 'appliance_top', [(886, 367), (827, 385.5), (1041, 385.5), (967, 367)])
face('hood_lip', 'appliance', [(826, 385.5), (1041.5, 385.5), (1041.5, 400), (826, 400)])
face('hood_under', 'under', [(826, 400), (ray_x((826, 400), 414), 414), (ray_x((1041.5, 400), 414), 414), (1041.5, 400)])
face('range_back', 'appliance', [(828, 558), (1021, 558), (1021, 622), (828, 622)])
face('range_top', 'appliance_top', [(828, 622), (1021, 622), (1057, 640), (826, 640)])
face('range_front', 'appliance', [(826, 640), (1057, 640), (1057, 677.5), (1003, 677.5), (1003, 918), (826, 918)])
face('island_top', 'top', [(ISL_X, ISL_Y), (W, ISL_Y), (W, th_y(31.9, W)), (ISL_X, ISL_Y)])
face('island_edge', 'edge_l', [(ISL_X, ISL_Y), (W, th_y(31.9, W)), (W, H), (ISL_B, H), (ISL_X, th_y(35.15, ISL_X))])
face('island_face', 'side_i', [(1003, th_y(35.15, 1003)), (ISL_B, H), (1003, H)])
face('island_dw', 'appliance_side', [(1231, th_y(35.15, 1231)), (ISL_B, H), (1231, H)])
# props
face('vase', 'prop', 'M172 627 C175 638 178 646 176 652 C162 662 158 684 165 700 C170 709 181 712 203 712 C225 712 237 709 241 700 C248 684 244 662 230 652 C228 645 231 636 236 626 C215 622 192 622 172 627 Z')
face('crock1', 'prop', 'M738 590 V620 Q738 626 744 626 H773 Q779 626 779 620 V590 Z')
face('crock2', 'prop', 'M779 592 H817 V621 Q817 626 812 626 H779 Z')
face('can2', 'prop', 'M455 576 C455 571 507.5 571 507.5 576 V631 Q507.5 637.5 502 637.5 H455 Z')
face('can1', 'prop', 'M442.5 588 V633 Q442.5 640 449 640 H486 Q492.5 640 492.5 633 V588 C492.5 583 442.5 583 442.5 588 Z')
face('glass1', 'pglass', 'M1309 292 C1293 310 1281 334 1281 361 C1281 391 1302 411 1331 411 C1360 411 1381 391 1381 361 C1381 334 1366 309 1347 291 C1336 283 1320 283 1309 292 Z')
face('glass2', 'pglass', 'M1486 190 C1460 210 1441 240 1441 272 C1441 316 1474 350 1515 350 C1556 350 1590 316 1590 272 C1590 240 1570 210 1544 191 C1526 180 1504 180 1486 190 Z')

# Concave creases for ambient occlusion (x1, y1, x2, y2, strength)
CREASE = [
    (ray_x((CORNER_X, CEIL_Y), 0), 0, CORNER_X, CEIL_Y, 1.0), (CORNER_X, CEIL_Y, 1150, CEIL_Y, 1.0),
    (CORNER_X, CEIL_Y, CORNER_X, 640, 1.0), (1150, 385, W, 385, 0.6),
    (CORNER_X, 627, 826, 627, 0.9), (1057, 627, 1150, 627, 0.9), (CORNER_X, 627, 40, ray_y((CORNER_X, 627), 40), 0.9),
    (478, UP_B, 797, UP_B, 0.5), (ray_x((478, UP_B), 519.4), 519.4, 797, 519.4, 1.0),
    (605, 911, 828, 911, 1.0), (622, 880, KICK_B, H, 1.0), (623.5, 877, 826, 877, 0.7),
    (622, 650, 826, 650, 0.9), (622, th_y(148.95, 622), 40, th_y(148.95, 40), 1.0), (1057, 650, 1170, 650, 0.9),
    (1003, th_y(35.15, 1003), ISL_B, H, 1.0), (826, 918, 1003, 918, 0.9),
    (826, 400, 1041.5, 400, 0.4), (1041, 236, 1041, 516, 0.5), (797, CEIL_Y, 797, UP_B, 0.5),
    (172, 711, 241, 711, 1.0), (443, 640, 492, 640, 1.0), (738, 626, 817, 626, 1.0),
    (1150, 668, 1424, 668, 0.8), (1003, 911, 1003, H, 0.6), (1231, th_y(35.15, 1231), 1231, H, 0.4),
]

if __name__ == '__main__':
    out = sys.argv[1]
    for e in E:
        if 'a' in e and e['t'] in ('l', 'e'):
            e['a'] = [round(v, 1) for v in e['a']]
        if e['t'] == 'pl':
            e['a'] = [[round(v, 1) for v in p] for p in e['a']]
    json.dump(dict(w=W, h=H, vp=VP, e=E, f=F, crease=[[round(v, 1) for v in c] for c in CREASE]), open(out, 'w'))
    print(len(E), 'elements', {g: sum(1 for e in E if e['g'] == g) for g in ['guide', 'room', 'cab', 'fix', 'det']})
