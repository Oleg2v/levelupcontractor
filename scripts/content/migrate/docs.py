"""Write docs/migration/content-edits.md and docs/migration/media.md from the final JSON + work files."""
import json, os, re, sys, glob
from collections import Counter, defaultdict, OrderedDict
sys.path.insert(0, os.path.dirname(__file__))
from lib import SRC, REPO, WORK, load, strip_tags, unescape, norm_ws
from html_split import split
from page_specs import PAGES

DOCS = os.path.join(REPO, 'docs/migration')
os.makedirs(DOCS, exist_ok=True)
RULE = {'1': 'deletion', '2': 'no prices', '3': 'no ranking claims', '4': 'no other companies', '5': 'narrow fix',
        '6': 'company facts', '7': 'hidden or device-only content', 'media': 'photo rules'}


def t(html):
    return norm_ws(unescape(strip_tags(html or '')))


def q(s, n=None):
    s = t(s).strip('“”"')
    if n and len(s) > n:
        s = s[:n].rsplit(' ', 1)[0] + '…'
    return f'“{s}”'


def start(s, n=9):
    w = t(s).strip('“”"').split()
    return '“' + ' '.join(w[:n]) + ('…”' if len(w) > n else '”')


# ------------------------------------------------------------ source context
def page_context(slug):
    d = load(f'{SRC}/content/{slug}.json')
    ctx = {}
    for i, b in enumerate(d['blocks']):
        kind = {'heading': 'heading', 'paragraph': 'paragraph', 'list': 'list', 'button': 'button', 'image': 'image',
                'gallery': 'gallery', 'faq': 'FAQ', 'quote': 'review', 'form': 'form', 'video': 'video', 'embed': 'map'}[b['type']]
        if b['type'] in ('heading', 'paragraph', 'button', 'quote'):
            ctx[i] = f"{kind} {start(b['text'])}"
        elif b['type'] == 'list':
            ctx[i] = f"{'table' if b.get('rows') else 'list'} {start(b['items'][0])}"
        elif b['type'] == 'faq':
            ctx[i] = 'FAQ'
            for j, it in enumerate(b['items']):
                ctx[(i, j)] = f"FAQ {start(it['q'], 12)}"
        else:
            ctx[i] = kind
    return d, ctx


def post_context(slug):
    items = split(open(f'{SRC}/blog/html/{slug}.html', encoding='utf-8').read())
    ctx = {}
    for i, (tag, h) in enumerate(items):
        name = {'p': 'paragraph', 'h2': 'heading', 'h3': 'heading', 'ul': 'list', 'ol': 'list', 'figure': 'image'}[tag]
        ctx[i] = name if tag == 'figure' else f'{name} {start(h)}'
    return ctx


def where_text(where, ctx, kind):
    m = re.match(r'^(?:blocks|body)\[(\d+)\](.*)$', where)
    if not m:
        return {'seo.title': 'search title', 'seo.description': 'search description', 'title': 'title',
                'excerpt': 'excerpt', 'hero': 'page header photo', 'featured': 'featured image',
                'featured.alt': 'featured image alt text', 'hero.alt': 'header photo alt text', 'h1': 'H1',
                'hiddenOnAllDevices': 'hidden content', 'links': 'links', 'draft': 'post status',
                'blocks': 'post list'}.get(where, where)
    i, rest = int(m.group(1)), m.group(2)
    base = ctx.get(i, f'block {i}')
    fm = re.match(r'^\.items\[(\d+)\]\.([qa])$', rest)
    if fm and (i, int(fm.group(1))) in ctx:
        return ctx[(i, int(fm.group(1)))] + (' (answer)' if fm.group(2) == 'a' else ' (question)')
    li = re.match(r'^\.(?:li|items)\[(\d+)\]', rest)
    if li:
        return f'{base}, item {int(li.group(1)) + 1}'
    im = re.match(r'^\.images\[(\d+)\]', rest)
    if im:
        return f'{base}, photo {int(im.group(1)) + 1}'
    if rest.startswith('.rows'):
        return f'{base}, a column'
    if rest.startswith('.fields'):
        return f'{base}, consent text'
    if rest == '.level':
        return base
    return base


def render(e, ctx):
    k, b, a, w = e['kind'], e['before'], e['after'], e['where']
    rule = f"rule {e['rule']}, {RULE.get(e['rule'], e['rule'])}" if e['rule'] != 'media' else 'photo rules'
    loc = where_text(w, ctx, k)
    note = f" ({e['note']})" if e.get('note') else ''
    if k in ('delete-words', 'delete-sentence', 'delete-block', 'delete-faq', 'delete-item', 'delete-column'):
        if a:
            return f"Deleted words: {q(b)} → {q(a)}. In {loc}. [{rule}]{note}"
        what = {'delete-words': 'words', 'delete-sentence': 'sentence', 'delete-block': 'block', 'delete-faq': 'FAQ item',
                'delete-item': 'list item', 'delete-column': 'table column'}[k]
        if k == 'delete-faq':
            what = 'FAQ question' if t(b).rstrip().endswith('?') else 'FAQ answer'
        return f"Deleted {what}: {q(b)}. In {loc}. [{rule}]{note}"
    if k in ('fix-typo', 'fix-space', 'fix-spelling'):
        return f"Fixed: {q(b)} → {q(a)}. In {loc}. [{rule}]{note}"
    if k == 'drop-link':
        mm = re.search(r'href="([^"]*)"', b)
        href = mm.group(1) if mm else b
        label = t(a) if a else ''
        return (f"Link removed from {q(label)} (was {href}). In {loc}. [{rule}]{note}" if label else
                f"Link removed (was {href}). In {loc}. [{rule}]{note}")
    if k in ('remap-link', 'root-relative-link'):
        old = re.search(r'href="([^"]*)"', b)
        new = re.search(r'href="([^"]*)"', a)
        return f"Link {q(t(a))} now points to {new.group(1) if new else a} (was {old.group(1) if old else b}). In {loc}. [{rule}]{note}"
    if k == 'drop-cta':
        return f"Removed the button {q(b)}. [{rule}]{note}"
    if k == 'drop-image':
        return f"Photo removed ({b.split('/')[-1] if '/' in b else b}). In {loc}. [{rule}]{note}"
    if k == 'skip-image':
        return f"Body photo not repeated ({b.split('/')[-1]}). In {loc}. [{rule}]{note}"
    if k == 'drop-duplicate':
        return f"Duplicate upload shown once ({b.split('/')[-1]}). In {loc}. [{rule}]{note}"
    if k == 'replace-image':
        return f"**Photo replaced, pending Ray:** {b} → {a}. In {loc}.{note}"
    if k == 'heading-level':
        return f"Heading level {b} → {a} (text unchanged). In {loc}. [{rule}]{note}"
    if k == 'draft':
        return f"**Not built (draft: true).**{note} [{rule}]"
    if k in ('root-relative-links', 'popup-target', 'drop-hidden', 'note'):
        return f"{b}{' → ' + a if a else ''}.{note} [{rule}]"
    return f"{k}: {q(b)} → {q(a)} at {loc}. [{rule}]{note}"


def content_edits():
    pages = {s: load(f'{REPO}/src/content/pages/{s}.json') for s in PAGES}
    posts = {os.path.basename(f)[:-5]: load(f) for f in sorted(glob.glob(f'{REPO}/src/content/blog/*.json'))}
    P = load(f'{SRC}/blog/posts.json')
    order = [p['slug'] for p in P]  # newest first, as on /blog/
    by_rule = Counter()
    by_kind = Counter()
    for d in list(pages.values()) + list(posts.values()):
        for e in d['edits']:
            by_rule[e['rule']] += 1
            by_kind[e['kind']] += 1
    L = []
    L.append('# Content edits (pages and blog), for Ray\n')
    L.append('Prepared on December 1, 2026 from the copy of levelupcontractor.com taken that morning. The new site uses this '
             'text **word for word**. The only changes are deletions and narrow fixes, each one listed below with the rule '
             'that required it. Nothing was rewritten and no sentence was added.\n')
    L.append('**The rules** (from your instructions):\n')
    L.append('1. Text stays verbatim. Only deletions (words, sentences, list items, FAQ items, blocks) and the narrow fixes of rule 5.')
    L.append('2. No prices: every price, cost range, dollar figure, rent figure and cost-calculator button is removed. When a '
             'sentence cannot stand without its figure, the whole sentence goes; an FAQ item whose answer was only a price is '
             'removed; a cost article that loses its substance is kept as a draft (not published).')
    L.append('3. No ranking claims about the company ("No.1", "#1", "best", "top", "top-rated", "premier", "leading", '
             '"one of the finest", "the highest quality" and the like). Superlatives about other things stay '
             '("the best time to remodel").')
    L.append('4. Nothing about other companies.')
    L.append('5. Narrow fixes only: obvious typos, British to American spelling, missing spaces, broken internal links '
             'remapped, dead or malformed outside links unlinked (the words stay), own-site links made root-relative.')
    L.append('6. Facts must match the company facts (in business since 2011, CSLB license 1053375 class B, (855) 665-0708, '
             '6700 Fallbrook Ave #224B, West Hills, CA 91307, info@levelupcontractor.com). Sentences that contradict them are removed.')
    L.append('7. Content hidden on every device in WordPress is not used; where desktop and mobile differ, the desktop version is kept.\n')
    L.append('Photo changes are summarized here and explained in [media.md](media.md). Open questions, each with what we did '
             'in the meantime, are in [questions-for-ray.md](questions-for-ray.md).\n')
    L.append('## Summary\n')
    L.append('| Rule | Edits |\n|---|---:|')
    for r in ['2', '3', '4', '5', '6', '7', '1', 'media']:
        if by_rule[r]:
            L.append(f"| {r if r != 'media' else '–'} {RULE[r]} | {by_rule[r]} |")
    L.append(f"| **Total** | **{sum(by_rule.values())}** |\n")
    drafts = [s for s, d in posts.items() if d['draft']]
    L.append(f'- Pages: {len(pages)}. Posts: {len(posts)}, of which {len(drafts)} draft: ' + ', '.join(f'`/{s}/`' for s in drafts) + '.')
    L.append(f"- FAQ items removed because the answer was only a price: {sum(1 for d in pages.values() for e in d['edits'] if e['kind']=='delete-faq')} on pages, "
             f"{sum(1 for d in posts.values() for e in d['edits'] if e['kind']=='delete-faq') // 2} in posts.")
    L.append(f"- Dead or malformed outside links unlinked: {sum(1 for d in posts.values() for e in d['edits'] if e['kind']=='drop-link' and e['rule']=='5')} "
             '(mostly the energy.ca.gov Title 24 page, which returns 404).')
    L.append(f"- Photos replaced (pending your OK): {by_kind['replace-image']}.\n")
    L.append('## Pages\n')
    for slug in PAGES:
        d = pages[slug]
        _, ctx = page_context(slug)
        L.append(f"### {d['title']} — `{d['path']}`\n")
        if not d['edits']:
            L.append('No edits.\n')
            continue
        for n, e in enumerate(d['edits'], 1):
            L.append(f'{n}. {render(e, ctx)}')
        L.append('')
    L.append('## Blog posts\n')
    L.append('Newest first. Posts with no edits are listed at the end.\n')
    clean = []
    for slug in order:
        d = posts[slug]
        real = [e for e in d['edits']]
        if not real:
            clean.append(slug)
            continue
        ctx = post_context(slug)
        L.append(f"### {d['title']} — `{d['path']}`{' — **draft**' if d['draft'] else ''}\n")
        for n, e in enumerate(real, 1):
            L.append(f'{n}. {render(e, ctx)}')
        L.append('')
    if clean:
        L.append('### Posts with no edits\n')
        for s in clean:
            L.append(f"- {posts[s]['title']} — `/{s}/`")
        L.append('')
    open(os.path.join(DOCS, 'content-edits.md'), 'w', encoding='utf-8').write('\n'.join(L) + '\n')
    return pages, posts


def media_doc(pages, posts):
    plan = {r['id']: r for r in load(f'{WORK}/media-plan.json')}
    dims = {int(k): v for k, v in load(f'{WORK}/dims.json').items()}
    log = load(f'{WORK}/media-log.json')
    M = {m['id']: m for m in load(f'{SRC}/media/media.json')}
    lib = {int(k): v for k, v in load(f'{SRC}/media/_work/resolved.json')['media'].items()}
    from media import EXCLUDE, PREVIEW_MATCH
    total = sum(v['bytes'] for v in dims.values() if v['out'] in {r['out'] for r in plan.values()})
    groups = defaultdict(lambda: [0, 0])
    for r in plan.values():
        groups[r['group']][0] += 1
        groups[r['group']][1] += dims[r['id']]['bytes']
    L = ['# Photos for the migrated pages and posts\n']
    L.append('Web-ready copies of the photos used by the 20 pages and 88 posts, made from the original uploads scraped from '
             'levelupcontractor.com (no request was sent to the live site in this step). Each photo is stored once, under '
             '`src/assets/photos/site/<group>/`, and every page or post that shows it points at the same file.\n')
    L.append('## Settings\n')
    L.append('- sharp 0.35.6 (libvips 8.18), one image at a time, libvips concurrency 1.')
    L.append('- Auto-rotated from EXIF, converted to sRGB, all metadata stripped (EXIF, GPS, XMP, ICC).')
    L.append('- Longest edge at most 2400 px for heroes, gallery photos and featured images; 1800 px for photos used only inside '
             'blog posts (every inline photo in use is also a gallery or featured photo, so all are stored at up to 2400 px). '
             'Smaller originals are never enlarged.')
    L.append('- JPEG, mozjpeg, quality 82. Transparent PNG screenshots are flattened on white.')
    L.append('- File names: `<WordPress media id>-<original file name>.jpg`, so every file traces back to the media library.')
    L.append('- One letterboxed photo (923 living-room-1-1, 800x600 with black bars) is cropped to its picture (800x536).\n')
    L.append('## Size\n')
    L.append(f'**{len(plan)} files, {total / 1e6:.1f} MB** (originals: {sum(r["srcBytes"] for r in plan.values()) / 1e6:.0f} MB).\n')
    L.append('| Group | Files | MB |\n|---|---:|---:|')
    for g in sorted(groups):
        L.append(f'| `{g}` | {groups[g][0]} | {groups[g][1] / 1e6:.1f} |')
    L.append('\nGroups follow where a photo first belongs: a gallery category if it is in a gallery, else the service page, '
             'About, Contact, then blog featured. The `contact` and `blog/inline` groups are empty: the Contact header photo '
             'and every blog inline photo are also gallery or featured photos and are stored there once.\n')

    # exclusions
    L.append('## Excluded photos\n')
    L.append('Not used anywhere on the new site.\n')
    L.append('| Media id | File | Why | Where it was used |\n|---:|---|---|---|')
    ex_where = defaultdict(set)
    for e in log['excluded']:
        ex_where[e['excludedAs'] if isinstance(e['excludedAs'], int) else e['id']].add(re.sub(r' (?:blocks|body)\[.*$', '', e['where']).replace('post ', '/') )
    for mid in sorted(EXCLUDE):
        f = M[mid]['file'].split('/')[-1] if mid in M else (lib.get(mid, {}).get('file', '') or '').split('/')[-1]
        wh = sorted(ex_where.get(mid, [])) or (['about-us (decoration next to the CEO card)'] if mid == 615 else [])
        L.append(f"| {mid} | {f} | {EXCLUDE[mid][1]} | {', '.join(wh) if wh else 'hidden or unused'} |")
    L.append('\nAlso not used (rule 7, hidden on every device in WordPress): the About team headshots (586-590), the "Meet Our '
             'Partners" review-site logos (458-463) and the About background 126 (126 is still used as the visible Our '
             'Services header). The site logos (75, 76) are not needed: the repo has the vector logo.\n')

    # replacements
    L.append('## Replacements, pending Ray\n')
    L.append('Where a page or post lost its header or featured photo, a replacement was chosen from your own project photos of '
             'the same topic, preferring one the live site already uses for that topic. Each one is marked '
             '`"replacement": true` in the JSON.\n')
    L.append('| Page or post | Original | Replacement | Why this photo |\n|---|---:|---:|---|')
    for d in list(pages.values()) + list(posts.values()):
        for e in d['edits']:
            if e['kind'] == 'replace-image':
                where = e['where']
                L.append(f"| `{d['path']}` ({where}) | {e['before'].replace('media ', '')} | {e['after'].replace('media ', '')} | "
                         f"{e['note'].replace('replacement, pending Ray: ', '')} |")
    L.append('\nAbout page reviews: the photos next to the reviews by Gena F. (983) and Erna R. (961) are removed with no '
             'replacement (they are not header or featured photos); those two reviews show without a photo. The photos '
             'next to Susan R. and Aleksei D. are kept (stored as their full-size originals 2551 and 4785).\n')

    # missing
    L.append('## Blog photos that could not be migrated\n')
    miss = defaultdict(list)
    for m in log['missing']:
        slug = m['where'].split(' ')[1]
        miss[slug].append(m)
    n_missing = sum(len(v) for v in miss.values())
    n_files = len({m['src'] for v in miss.values() for m in v})
    L.append(f'{n_missing} photo uses ({n_files} distinct files) inside {len(miss)} posts were never downloaded during the scrape (only the pages\' photos '
             'and the posts\' featured images were), and the rules do not allow new requests to the live site. They are left '
             'out of the posts for now; the text around them is unchanged. Send the originals, or allow a one-time download '
             'from the WordPress media library, and they can be added with the same settings.\n')
    for slug in sorted(miss):
        files = ', '.join(sorted(set(m['src'].split('/uploads/')[-1] for m in miss[slug] if m.get('src'))))
        L.append(f'- `/{slug}/`: {files}')
    L.append(f'\nTwo more were recovered: their 300 px previews match photos that were downloaded (4638 → 4631 and 6978 → 2095, '
             'correlation 0.99 or higher), so the downloaded original is used.\n')

    # dedupe
    L.append('## Re-uploads shown once\n')
    L.append('The same photo was uploaded several times under different media ids (re-encodes, downscaled or letterboxed '
             'copies). Each is stored once, as the largest original, and every use points at it.\n')
    L.append('| Used as | Stored as | Size of the stored file |\n|---|---|---|')
    pairs = Counter((d['from'], d['to']) for d in log['dupmap'])
    for (a, b), n in sorted(pairs.items(), key=lambda x: (x[0][1], x[0][0])):
        if a in M:
            fa = f"{a} {M[a]['file'].split('/')[-1]} ({M[a]['width']}x{M[a]['height']})"
        else:
            li = lib.get(a, {})
            fa = f"{a} {(li.get('file') or '').split('/')[-1]} ({li.get('width')}x{li.get('height')}, never downloaded; matched by its preview)"
        fb = plan[b]['out']
        L.append(f'| {fa} | `{fb}` | {dims[b]["width"]}x{dims[b]["height"]} |')
    L.append('')

    # low res
    L.append('## Small photos in use\n')
    L.append('Under 1600 px on the long side. They are used as on the live site but will look soft in large layouts.\n')
    small = sorted((max(dims[i]['width'], dims[i]['height']), i) for i in plan if max(dims[i]['width'], dims[i]['height']) < 1600)
    L.append('| Media id | File | Size |\n|---:|---|---|')
    for _, i in small:
        L.append(f"| {i} | `{plan[i]['out']}` | {dims[i]['width']}x{dims[i]['height']} |")
    L.append('')

    # alts
    L.append('## Alt text\n')
    gen = []
    wp = 0
    def walk(v, where, path):
        nonlocal wp
        if isinstance(v, dict):
            if 'altSource' in v:
                if v['altSource'] == 'generated':
                    gen.append((where, v['src'].split('/site/')[-1], v['alt']))
                else:
                    wp += 1
            for k, x in v.items():
                if k != 'edits':
                    walk(x, where, path)
        elif isinstance(v, list):
            for x in v:
                walk(x, where, path)
    for d in list(pages.values()) + list(posts.values()):
        walk(d, d['path'], '')
    L.append(f'- {wp} photo uses keep the WordPress alt text (`"altSource": "wordpress"`), after removing ranking words '
             '("best", "top") and one invisible character. Many are keyword phrases ("kitchen remodeling los angeles"), and '
             'some do not match the photo (backyard photos labeled "garage conversion contractor los angeles"); they are kept '
             'as WordPress has them until you decide.')
    L.append('- File-name alts ("IMG_2400 (1)", "Screenshot 2025-07-25 at 4.05.58 AM", "los-angeles—kitchen-level-up-contractor") '
             'count as missing.')
    L.append(f'- {len(gen)} photo uses had no usable alt. They get a neutral, factual alt from the page topic and position, '
             'never a claim, marked `"altSource": "generated"`: gallery photos "<Category> project, photo n of N", before/after '
             'photos "<Topic> project, before photo 1 of 2", headers "<Page> page header photo", blog photos "<Post title>, '
             'featured photo" or "<Post title>, photo n of N".\n')
    L.append('<details><summary>Every generated alt</summary>\n')
    L.append('| Page or post | File | Alt |\n|---|---|---|')
    for where, f, alt in gen:
        L.append(f'| `{where}` | `{f}` | {alt} |')
    L.append('\n</details>\n')
    open(os.path.join(DOCS, 'media.md'), 'w', encoding='utf-8').write('\n'.join(L) + '\n')
    return total


if __name__ == '__main__':
    pages, posts = content_edits()
    total = media_doc(pages, posts)
    print('docs written; photos MB', round(total / 1e6, 1))
