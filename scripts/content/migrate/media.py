"""Media resolution, exclusion, de-duplication and grouping.

Builders call Media.ref(...) for every image a page or post uses. ref() returns a placeholder
({'$img': id, ...}) or None when the image is excluded or not available locally. After all builders ran,
plan() assigns every canonical photo to exactly one folder under src/assets/photos/site/<group>/ and
finalize() swaps the placeholders for {src, width, height, ...} using the encoder's dims manifest.
"""
import os
import re
from collections import OrderedDict, defaultdict

from lib import SRC, WORK, PHOTO_ROOT, load, dump, slugify

# The blog inline originals the scrape never downloaded, fetched once by fetch_inline.py (December 1, 2026):
# a folder holding the files and their manifest, inline-media.json. Without it those photos are reported missing.
INLINE = os.path.abspath(os.environ['LU_INLINE']) if os.environ.get('LU_INLINE') else ''

SUB_GALLERIES = OrderedDict([
    ('adu-gallery', ('adu', 'ADU')),
    ('kitchen-remodeling-gallery', ('kitchen-remodeling', 'Kitchen Remodeling')),
    ('bathroom-remodeling-gallery', ('bathroom-remodeling', 'Bathroom Remodeling')),
    ('backyard-remodeling-gallery', ('backyard-remodeling', 'Backyard Remodeling')),
    ('room-addition-gallery', ('room-addition', 'Room Addition')),
    ('general-remodeling-gallery', ('general-remodeling', 'General Remodeling')),
])
TAG_TO_CAT = {name: cat for _, (cat, name) in SUB_GALLERIES.items()}

# Images that must not be used, with the reason (logged in docs/migration/media.md).
EXCLUDE = {
    4545: ('stock', 'Freepik stock photo (EXIF/XMP copyright "Freepik Company S.L."), not a Level Up project'),
    7543: ('ai', 'AI-generated (file name Gemini_Generated_Image_bazagpbazagpbaza.png; Level Up logo composited on an AI kitchen)'),
    7544: ('ai', 'AI-generated (file name Gemini_Generated_Image_hvh1zshvh1zshvh1.png; Level Up logo composited on an AI kitchen)'),
    7435: ('ai', 'AI-looking photoreal render at 1376x768 (typical image-generator size), not a verifiable project photo'),
    7434: ('ai', 'AI-looking photoreal render at 1376x768 with the Level Up logo, not a verifiable project photo'),
    8563: ('ai', 'AI-looking photoreal render at 1376x768 with the Level Up logo pasted in'),
    8510: ('ai', 'promo graphic: title text over an AI-looking house render'),
    8476: ('ai', 'promo graphic: title text and AI-looking interior renders'),
    8380: ('ai', 'promo graphic: title text over an AI-looking kitchen render'),
    8648: ('price', 'promo graphic with a price printed on it ("$1,500–$2,500")'),
    5320: ('watermark', '3D render with a third-party watermark ("Amit Ovadia Design")'),
    5330: ('watermark', '3D render with a third-party watermark ("Amit Ovadia Design")'),
    5329: ('watermark', 'render from the same "Amit Ovadia Design" series as 5320 and 5330 (and not downloaded)'),
    983: ('stock', 'stock- or AI-looking Tudor manor (not Los Angeles, not a Level Up project); About testimonial photo and /blog/ header'),
    961: ('stock', 'stock- or AI-looking rock garden, 640x480; About testimonial photo'),
    367: ('stock', 'small 300x200 stock-looking image (bathroom.webp)'),
    366: ('stock', 'small 300x200 stock-looking image (backyard-pool.webp)'),
    615: ('decoration', 'template decoration (dot pattern), not a photo'),
    4291: ('ai', 'AI-edited copy of gallery photo 2429 (backyard-gallery-25): the three workers in the original are '
                 'removed and the gap filled in, and it is enlarged 4x to 8000x6000 with no camera data'),
}

# Downloaded originals that hold the same photo as a never-downloaded blog inline image
# (verified by correlating the blog agent's 300 px preview with the original; see work/preview-matches.json).
PREVIEW_MATCH = {4638: 4631, 6978: 2095}

# Blog inline originals from LU_INLINE that are the same photo as one already stored: the stored photo is used.
# Found with the media step's duplicate test (dHash of the border-trimmed 192 px grayscale within 12 bits, aspect
# within 4 %, NCC >= 0.93 at 48 px; all of these score 0.984 or more) and checked by eye. Where the download is the
# larger file (4787, 4788, 4923, 4948), the stored photo is already at the 2400 px cap, so it is kept as it is.
# 4620 is a lower-resolution screenshot of 4949, which was downloaded in the same run.
INLINE_SAME = {
    920: 5044, 921: 2497, 3761: 4785, 4926: 4785, 4460: 4459, 4563: 1968, 4570: 4587, 4588: 4860, 4620: 4949,
    4787: 2551, 4788: 2554, 4923: 2548, 4925: 4924, 4948: 7865, 7409: 2486, 7410: 1824,
}

# Photos that pass the exclusion rules but whose file names someone else as the author: used, rights to confirm.
RIGHTS_TO_CONFIRM = {
    4247: 'its EXIF and XMP data name "German Prokopev" as artist and copyright holder (a photographer, not a stock '
          'agency; no visible watermark)',
}

LETTERBOXED = {923, 915}  # black bars top and bottom: trimmed in the web copy


def letterbox_crop(path):
    """Bounding box without the black letterbox bars (rows whose brightest pixel is below 24)."""
    import numpy as np
    from PIL import Image
    a = np.asarray(Image.open(path).convert('L')).astype(int)
    rows = np.where(a.max(axis=1) >= 24)[0]
    cols = np.where(a.max(axis=0) >= 24)[0]
    top, bottom = int(rows[0]), int(rows[-1])
    left, right = int(cols[0]), int(cols[-1])
    return {'left': left, 'top': top, 'width': right - left + 1, 'height': bottom - top + 1}


class Media:
    def __init__(self):
        res = load(f'{SRC}/media/_work/resolved.json')
        self.lib = {int(k): v for k, v in res['media'].items()}
        self.pages = res['pages']
        self.local = {m['id']: m for m in load(f'{SRC}/media/media.json')}
        self.url = {}
        for mid, m in self.lib.items():
            for u in (m.get('sourceUrl'), m.get('originalUrl')):
                if u:
                    self.url[u] = mid
            for s in (m.get('sizes') or {}).values():
                if isinstance(s, list) and len(s) >= 3:
                    self.url[s[2]] = mid
        self.inline = {}
        if INLINE:
            for m in load(f'{INLINE}/inline-media.json'):
                m = dict(m, file=os.path.join(INLINE, m['file']))  # absolute: these files live outside the scrape
                self.inline[m['id']] = m
                self.local.setdefault(m['id'], m)
        for mid, m in self.local.items():
            for u in (m.get('sourceUrl'), m.get('wpFullUrl')):
                if u:
                    self.url[u] = mid
        self.uses = defaultdict(list)      # canonical id -> [usage dicts]
        self.excluded = []                 # [{id, reason, kind, where}]
        self.missing = []                  # [{id, src, where}]
        self.dupmap = []                   # [{from, to, where}]
        self.inline_log = []               # [{id, where, result, to}] for the files from LU_INLINE
        self.plan_rows = None
        self.dims = {}
        p = f'{WORK}/dims.json'
        if os.path.exists(p):
            self.dims = {int(k): v for k, v in load(p).items()}

    # ------------------------------------------------------------ lookup
    def resolve(self, url):
        if not url:
            return None
        if url in self.url:
            return self.url[url]
        u = re.sub(r'-\d+x\d+(?=\.[a-z]+$)', '', url)
        if u in self.url:
            return self.url[u]
        u2 = re.sub(r'-scaled(?=\.[a-z]+$)', '', u)
        if u2 in self.url:
            return self.url[u2]
        return None

    def canonical(self, mid):
        if mid in PREVIEW_MATCH:
            mid = PREVIEW_MATCH[mid]
        if self.inline and mid in INLINE_SAME:
            mid = INLINE_SAME[mid]
        m = self.local.get(mid)
        if m and m.get('bestVersionId'):
            return m['bestVersionId']
        return mid

    def lib_alt(self, mid):
        m = self.lib.get(mid) or {}
        return (m.get('alt') or '').strip()

    def file_of(self, mid):
        m = self.local.get(mid)
        if not m:
            return None
        return m['file'] if os.path.isabs(m['file']) else f"{SRC}/media/{m['file']}"

    def exclusion(self, mid):
        for x in (mid, self.canonical(mid)):
            if x in EXCLUDE:
                return x, EXCLUDE[x]
        return None

    # ------------------------------------------------------------ usage
    def ref(self, mid, *, where, owner, role, alt, alt_source, max_edge=2400, src_url=None, extra=None):
        """Register one use of media `mid`. Returns a placeholder dict or None (excluded / unavailable)."""
        if mid is None:
            self.missing.append({'id': None, 'src': src_url, 'where': where})
            return None
        ex = self.exclusion(mid)
        if ex:
            self.excluded.append({'id': mid, 'excludedAs': ex[0], 'kind': ex[1][0], 'reason': ex[1][1], 'where': where})
            self.note_inline(mid, where, 'excluded')
            return None
        cid = self.canonical(mid)
        if cid not in self.local:
            self.missing.append({'id': mid, 'src': src_url, 'where': where})
            self.note_inline(mid, where, 'missing')
            return None
        if cid != mid:
            self.dupmap.append({'from': mid, 'to': cid, 'where': where})
        self.uses[cid].append({'owner': owner, 'role': role, 'where': where, 'maxEdge': max_edge})
        self.note_inline(mid, where, 'used', cid)
        ph = {'$img': cid, 'alt': alt, 'altSource': alt_source}
        if mid != cid:
            ph['$from'] = mid
        if extra:
            ph.update(extra)
        return ph

    def note_inline(self, mid, where, result, cid=None):
        """Log what became of each use of a file from LU_INLINE (for docs/migration/media.md)."""
        if mid in self.inline:
            self.inline_log.append({'id': mid, 'where': where, 'result': result, 'to': cid})

    # ------------------------------------------------------------ plan
    GROUP_ORDER = ['gallery-sub', 'gallery-grid', 'service', 'about', 'contact', 'blog-index', 'featured', 'inline']

    def group_for(self, cid):
        uses = self.uses[cid]
        best = None
        for u in uses:
            kind, key = u['owner']
            rank = self.GROUP_ORDER.index(kind)
            if best is None or rank < best[0]:
                best = (rank, kind, key)
        _, kind, key = best
        if kind in ('gallery-sub', 'gallery-grid'):
            return f'gallery/{key}'
        if kind == 'service':
            return f'services/{key}'
        if kind in ('about', 'contact'):
            return kind
        if kind in ('featured', 'blog-index'):
            return 'blog/featured'
        return 'blog/inline'

    def plan(self):
        rows = []
        for cid in sorted(self.uses):
            m = self.local[cid]
            group = self.group_for(cid)
            stem = os.path.splitext(os.path.basename(m['file']))[0]
            stem = re.sub(r'^\d+-', '', stem)
            name = f'{cid}-{slugify(stem)[:60]}.jpg'
            max_edge = max(u['maxEdge'] for u in self.uses[cid])
            rows.append({
                'id': cid,
                'src': self.file_of(cid),
                'group': group,
                'out': f'{group}/{name}',
                'maxEdge': max_edge,
                'crop': letterbox_crop(self.file_of(cid)) if cid in LETTERBOXED else None,
                'srcWidth': m['width'],
                'srcHeight': m['height'],
                'srcBytes': m['bytes'],
                'uses': len(self.uses[cid]),
            })
        self.plan_rows = {r['id']: r for r in rows}
        dump(f'{WORK}/media-plan.json', rows)
        return rows

    # ------------------------------------------------------------ finalize
    def finalize(self, obj, json_dir):
        """Replace placeholders in obj (recursively). json_dir: directory of the JSON file (for relative src)."""
        if isinstance(obj, list):
            return [self.finalize(x, json_dir) for x in obj]
        if isinstance(obj, dict):
            if '$img' in obj:
                cid = obj['$img']
                row = self.plan_rows[cid]
                dims = self.dims.get(cid)
                rel = os.path.relpath(os.path.join(PHOTO_ROOT, row['out']), json_dir)
                out = {}
                for k, v in obj.items():
                    if k == '$img':
                        out['src'] = rel
                    elif k == '$from':
                        continue
                    elif k == 'altSource':
                        out['altSource'] = v
                        out['width'] = dims['width'] if dims else None
                        out['height'] = dims['height'] if dims else None
                        out['wpId'] = cid
                    else:
                        out[k] = self.finalize(v, json_dir)
                return out
            return {k: self.finalize(v, json_dir) for k, v in obj.items()}
        return obj
