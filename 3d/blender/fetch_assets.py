import json, os, sys, urllib.request, concurrent.futures as cf
out = sys.argv[1]
models = ['jacaranda_tree', 'island_tree_01', 'tree_small_02', 'shrub_01', 'shrub_02', 'shrub_03', 'shrub_04', 'periwinkle_plant', 'shrub_sorrel_01', 'outdoor_table_chair_set_01', 'potted_plant_02', 'planter_box_01', 'grass_medium_01']
texs = ['japanese_cedar_planks', 'wood_chip_path', 'concrete_pavement', 'brushed_concrete_03', 'white_stucco', 'grass_ground', 'smooth_concrete_floor']
hdris = ['kloofendal_48d_partly_cloudy_puresky']
def get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0: return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    req = urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'})
    with urllib.request.urlopen(req, timeout=120) as r, open(path + '.part', 'wb') as f: f.write(r.read())
    os.replace(path + '.part', path)
def files(aid):
    req = urllib.request.Request('https://api.polyhaven.com/files/' + aid, headers={'User-Agent': 'asset-fetch/1.0'})
    return json.load(urllib.request.urlopen(req, timeout=60))
jobs = []
for m in models:
    f = files(m)['blend']
    res = '2k' if '2k' in f else '1k'
    b = f[res]['blend']
    d = os.path.join(out, 'models', m)
    jobs.append((b['url'], os.path.join(d, os.path.basename(b['url']))))
    for rel, inc in b.get('include', {}).items(): jobs.append((inc['url'], os.path.join(d, rel)))
for t in texs:
    f = files(t)
    d = os.path.join(out, 'tex', t)
    for kind, key in [('Diffuse', 'diff'), ('Rough', 'rough'), ('nor_gl', 'nor'), ('Displacement', 'disp')]:
        if kind in f and '2k' in f[kind]:
            e = f[kind]['2k'].get('jpg') or f[kind]['2k'].get('png') or next(iter(f[kind]['2k'].values()))
            jobs.append((e['url'], os.path.join(d, key + '.' + e['url'].rsplit('.', 1)[1])))
for h in hdris:
    e = files(h)['hdri']['4k']['hdr']
    jobs.append((e['url'], os.path.join(out, 'hdri', h + '.hdr')))
with cf.ThreadPoolExecutor(8) as ex:
    futs = {ex.submit(get, u, p): p for u, p in jobs}
    for fu in cf.as_completed(futs):
        try: fu.result()
        except Exception as e: print('FAIL', futs[fu], e)
print('jobs', len(jobs))
