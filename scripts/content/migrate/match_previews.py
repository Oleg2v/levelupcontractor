"""Match the blog agent's 300 px previews of inline images that were never downloaded
against the downloaded originals (media/), by normalized cross-correlation of 24x24 grayscale thumbnails.
Writes work/preview-matches.json: {wpId: {best, ncc, second}}."""
import json, os, sys
import numpy as np
from PIL import Image, ImageOps
sys.path.insert(0, os.path.dirname(__file__))
from lib import SRC, WORK, load, dump

M = load(f'{SRC}/media/media.json')
N = 32


def vec(path):
    im = Image.open(path)
    im = ImageOps.exif_transpose(im).convert('L')
    im = im.resize((N, N), Image.LANCZOS)
    a = np.asarray(im, dtype=np.float64).ravel()
    a = a - a.mean()
    n = np.linalg.norm(a)
    return a / n if n else a


cache_path = f'{WORK}/vec-cache.npz'
ids, vecs = [], []
if os.path.exists(cache_path):
    z = np.load(cache_path)
    ids, vecs = list(z['ids']), list(z['vecs'])
else:
    for m in M:
        try:
            vecs.append(vec(f"{SRC}/media/{m['file']}"))
            ids.append(m['id'])
        except Exception as e:  # noqa
            print('skip', m['id'], e)
    np.savez(cache_path, ids=np.array(ids), vecs=np.array(vecs))
V = np.array(vecs)
out = {}
for d in ('previews', 'previews2'):
    for f in sorted(os.listdir(f'{SRC}/blog/_raw/{d}')):
        wid = f.split('.')[0]
        if not wid.isdigit():
            continue
        v = vec(f'{SRC}/blog/_raw/{d}/{f}')
        s = V @ v
        o = np.argsort(-s)
        out[wid] = {'best': int(ids[o[0]]), 'ncc': round(float(s[o[0]]), 4), 'second': int(ids[o[1]]), 'ncc2': round(float(s[o[1]]), 4), 'file': f'{d}/{f}'}
dump(f'{WORK}/preview-matches.json', out)
for k, v in sorted(out.items(), key=lambda kv: int(kv[0])):
    print(k, v)
