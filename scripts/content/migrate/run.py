"""Pipeline entry: python3 run.py plan|final
plan : build pages + posts, write work/media-plan.json and trial JSON (placeholders)
final: same + read work/dims.json, write src/content/{pages,blog}/*.json into the repo, write docs data."""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from lib import WORK, PAGES_OUT, BLOG_OUT, dump, load, SRC
from media import Media
import build_pages
import build_posts

mode = sys.argv[1] if len(sys.argv) > 1 else 'plan'
media = Media()
pages = build_pages.build_all(media)
posts = build_posts.build_all(media)
rows = media.plan()
dump(f'{WORK}/media-log.json', {'excluded': media.excluded, 'missing': media.missing, 'dupmap': media.dupmap,
                                'inline': media.inline_log})

# sanity: FAQ counts vs the extraction agent's
P = {p['slug']: p for p in load(f'{SRC}/blog/posts.json')}
faq_diff = []
for slug, d in posts.items():
    want = len(P[slug]['faq'] or [])
    got = len(d.get('faq') or [])
    dropped = sum(1 for e in d['edits'] if e['kind'] == 'delete-faq') // 2
    if want - dropped != got:
        faq_diff.append((slug, want, dropped, got))
print('pages', len(pages), 'posts', len(posts), 'photos planned', len(rows))
print('excluded refs', len(media.excluded), 'missing refs', len(media.missing), 'dedup refs', len(media.dupmap))
if media.inline:
    from collections import Counter
    print('LU_INLINE files', len(media.inline), 'uses', dict(Counter(x['result'] for x in media.inline_log)))
print('faq count mismatches:', faq_diff)

if mode == 'plan':
    for slug, d in pages.items():
        dump(f'{WORK}/trial/pages/{slug}.json', d)
    for slug, d in posts.items():
        dump(f'{WORK}/trial/blog/{slug}.json', d)
else:
    missing_dims = [r['id'] for r in rows if r['id'] not in media.dims]
    if missing_dims:
        raise SystemExit(f'dims missing for {len(missing_dims)} photos: run encode.mjs first')
    os.makedirs(PAGES_OUT, exist_ok=True)
    os.makedirs(BLOG_OUT, exist_ok=True)
    for f in os.listdir(PAGES_OUT):
        os.remove(os.path.join(PAGES_OUT, f))
    for f in os.listdir(BLOG_OUT):
        os.remove(os.path.join(BLOG_OUT, f))
    for slug, d in pages.items():
        dump(f'{PAGES_OUT}/{slug}.json', media.finalize(d, PAGES_OUT))
    for slug, d in posts.items():
        dump(f'{BLOG_OUT}/{slug}.json', media.finalize(d, BLOG_OUT))
    dump(f'{WORK}/final-index.json', {'pages': list(pages), 'posts': list(posts)})
    print('written', len(pages), 'pages and', len(posts), 'posts')
