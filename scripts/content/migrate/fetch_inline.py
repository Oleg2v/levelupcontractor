"""One-off: download the blog inline photos the scrape never fetched (run once, on December 1, 2026, when a
one-time download of exactly these files was allowed). Not part of a normal re-run: once the files are on disk,
nothing is requested again.

usage: python3 -I fetch_inline.py <out_dir>
  LU_SRC   the scrape; reads media/_work/resolved.json (the media library) for each photo's URLs
  writes   <out_dir>/<id>-<file name>        the original upload, untouched
           <out_dir>/download-log.jsonl       one line per request
           <out_dir>/inline-media.json        the manifest media.py reads when LU_INLINE=<out_dir>

What is requested, and nothing else: for each id in INLINE_IDS, the largest original the media library names
(`originalUrl`: the unscaled upload when WordPress made a -scaled copy, else the full-size file). Only if that
answers 404/410 is the file the post shows (`sourceUrl`) requested instead. Plain GET, no redirects followed,
one request at a time, at least 1 s between requests, and only https://levelupcontractor.com/wp-content/uploads/.
"""
import hashlib
import json
import os
import re
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(__file__))
from lib import SRC, load, dump  # noqa: E402

# The 52 inline photo uses (42 files, 38 posts) that `run.py plan` reported as missing after the scrape.
INLINE_IDS = [
    920, 921, 3761, 4221, 4229, 4247, 4251, 4291, 4460, 4471, 4503, 4563, 4570, 4578, 4588, 4620, 4778, 4787, 4788,
    4809, 4811, 4841, 4863, 4867, 4881, 4883, 4898, 4900, 4923, 4925, 4926, 4948, 4949, 5067, 5429, 5465, 5626,
    6979, 7026, 7409, 7410, 7422,
]
BASE = 'https://levelupcontractor.com/wp-content/uploads/'
GAP = 1.5  # seconds between the end of one request and the start of the next (at least 1 s)


def encode(url):
    """Percent-encode non-ASCII characters (some file names contain an em dash); the URL stays the same resource."""
    return re.sub(r'[^\x21-\x7e]', lambda m: ''.join(f'%{b:02X}' for b in m.group(0).encode('utf-8')), url)


class Fetcher:
    def __init__(self, out):
        self.out = out
        self.last = 0.0
        self.log = open(os.path.join(out, 'download-log.jsonl'), 'a', encoding='utf-8')
        self.count = 0

    def get(self, url, dest):
        if not url.startswith(BASE):
            raise SystemExit(f'refusing a URL outside {BASE}: {url}')
        wait = GAP - (time.time() - self.last)
        if wait > 0:
            time.sleep(wait)
        tmp = dest + '.part'
        t0 = time.time()
        r = subprocess.run(['curl', '-sS', '--proto', '=https', '--max-redirs', '0', '--max-time', '300', '-o', tmp,
                            '-w', '%{http_code}\t%{content_type}\t%{size_download}', encode(url)],
                           capture_output=True, text=True)
        self.last = time.time()
        self.count += 1
        parts = (r.stdout or '').split('\t')
        code = parts[0] if parts else ''
        ctype = parts[1] if len(parts) > 1 else ''
        size = int(float(parts[2])) if len(parts) > 2 and parts[2] else 0
        ok = r.returncode == 0 and code == '200' and ctype.startswith('image/') and size > 0
        if ok:
            os.replace(tmp, dest)
        elif os.path.exists(tmp):
            os.remove(tmp)
        rec = {'url': url, 'file': os.path.basename(dest), 'code': code, 'ctype': ctype, 'bytes': size, 'ok': ok,
               'secs': round(self.last - t0, 2), 'err': (r.stderr or '').strip()[:300], 'at': time.strftime('%Y-%m-%dT%H:%M:%S')}
        self.log.write(json.dumps(rec, ensure_ascii=False) + '\n')
        self.log.flush()
        print(f"{code or '---'} {size:>9} {rec['secs']:>6}s {url[len(BASE):]}", flush=True)
        return rec


def measure(path):
    from PIL import Image
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    with Image.open(path) as im:
        return {'width': im.width, 'height': im.height, 'format': im.format, 'bytes': os.path.getsize(path),
                'sha256': h.hexdigest()}


def main():
    out = os.path.abspath(sys.argv[1])
    os.makedirs(out, exist_ok=True)
    lib = load(f'{SRC}/media/_work/resolved.json')['media']
    F = Fetcher(out)
    manifest = []
    for mid in INLINE_IDS:
        L = lib[str(mid)]
        orig = L.get('originalUrl') or L['sourceUrl']
        tries = [orig] + ([L['sourceUrl']] if L['sourceUrl'] != orig else [])
        got = None
        for url in tries:
            dest = os.path.join(out, f"{mid}-{url.rsplit('/', 1)[1]}")
            if os.path.exists(dest) and os.path.getsize(dest) > 0:
                got = url, dest
                break
            rec = F.get(url, dest)
            if not rec['ok'] and (rec['code'] in ('', '000') or rec['code'].startswith('5')):
                time.sleep(5)
                rec = F.get(url, dest)  # one retry after a network error or a server error
            if rec['ok']:
                got = url, dest
                break
            if rec['code'] in ('403', '429'):
                raise SystemExit(f'stopped: {rec["code"]} for {url}')
            if rec['code'] not in ('404', '410'):
                break  # only a missing original falls back to the post's file
        if not got:
            print(f'NOT DOWNLOADED: {mid}', flush=True)
            continue
        url, dest = got
        m = measure(dest)
        manifest.append({'id': mid, 'file': os.path.basename(dest), **m, 'mime': L.get('mime'), 'sourceUrl': url,
                         'wpFullUrl': L['sourceUrl'], 'original': url == orig, 'bestVersionId': mid})
    dump(os.path.join(out, 'inline-media.json'), manifest)
    print(f'{len(manifest)} of {len(INLINE_IDS)} files on disk; {F.count} requests this run', flush=True)


if __name__ == '__main__':
    main()
