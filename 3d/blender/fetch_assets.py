"""Fetch Poly Haven originals into a local cache. --portfolio selects the 1k set used by the still."""
import argparse, json, os, shutil, urllib.request, concurrent.futures as cf
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('out', help='Asset cache directory')
parser.add_argument('--portfolio', action='store_true', help='Use a separate cache for the compact Cycles scene')
args = parser.parse_args()
out = args.out
models = ['jacaranda_tree', 'island_tree_01', 'tree_small_02', 'shrub_01', 'shrub_02', 'shrub_03', 'shrub_04', 'periwinkle_plant', 'shrub_sorrel_01', 'outdoor_table_chair_set_01', 'potted_plant_02', 'planter_box_01', 'grass_medium_01']
texs = ['japanese_cedar_planks', 'wood_chip_path', 'concrete_pavement', 'brushed_concrete_03', 'white_stucco', 'grass_ground', 'sparse_grass', 'smooth_concrete_floor']
hdris = ['kloofendal_48d_partly_cloudy_puresky']
if args.portfolio:
    models = ['island_tree_01', 'jacaranda_tree', 'tree_small_02', 'shrub_02', 'shrub_04',
              'periwinkle_plant', 'outdoor_table_chair_set_01', 'potted_plant_02']
    texs = ['wood_chip_path', 'brushed_concrete_03', 'white_stucco', 'grass_ground', 'sparse_grass', 'smooth_concrete_floor']
def get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0: return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    req = urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'})
    with urllib.request.urlopen(req, timeout=120) as r, open(path + '.part', 'wb') as f:
        shutil.copyfileobj(r, f)
    os.replace(path + '.part', path)
def files(aid):
    req = urllib.request.Request('https://api.polyhaven.com/files/' + aid, headers={'User-Agent': 'asset-fetch/1.0'})
    return json.load(urllib.request.urlopen(req, timeout=60))
jobs = []
for m in models:
    f = files(m)['blend']
    res = '1k' if args.portfolio or '2k' not in f else '2k'
    b = f[res]['blend']
    d = os.path.join(out, 'models', m)
    jobs.append((b['url'], os.path.join(d, os.path.basename(b['url']))))
    for rel, inc in b.get('include', {}).items(): jobs.append((inc['url'], os.path.join(d, rel)))
for t in texs:
    f = files(t)
    d = os.path.join(out, 'tex', t)
    maps = [('Diffuse', 'diff'), ('Mask', 'mask')] if t == 'sparse_grass' else [('Diffuse', 'diff'), ('Rough', 'rough'), ('nor_gl', 'nor'), ('Displacement', 'disp')]
    resolution = '1k' if t == 'sparse_grass' or args.portfolio else '2k'
    for kind, key in maps:
        if args.portfolio and kind == 'Displacement': continue
        if kind in f and resolution in f[kind]:
            e = f[kind][resolution].get('jpg') or f[kind][resolution].get('png') or next(iter(f[kind][resolution].values()))
            jobs.append((e['url'], os.path.join(d, key + '.' + e['url'].rsplit('.', 1)[1])))
for h in hdris:
    e = files(h)['hdri']['2k' if args.portfolio else '4k']['hdr']
    jobs.append((e['url'], os.path.join(out, 'hdri', h + '.hdr')))
with cf.ThreadPoolExecutor(8) as ex:
    futs = {ex.submit(get, u, p): p for u, p in jobs}
    for fu in cf.as_completed(futs):
        try: fu.result()
        except Exception as e: raise RuntimeError('Download failed for ' + futs[fu]) from e
print('jobs', len(jobs))
