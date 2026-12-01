"""Build src/content/blog/<slug>.json for the 88 posts from posts.json + the clean HTML bodies."""
import math
import re

from lib import SRC, load, Edits, apply_replace, strip_tags, unescape, norm_ws, word_count, LINK_REMAP, own_path
from html_split import split
from post_specs import SPECS, DEAD_LINKS, MALFORMED_PREFIXES, OTHER_COMPANY_LINKS

A_RE = re.compile(r'<a href="([^"]*)">(.*?)</a>', re.S)
# File-name alts count as missing. A slug may end in a separator ("los-angeles-adu-level-up-contractor-").
FILEISH = re.compile(r'^(?:[\w.()\- ]*\d{3,}[\w.()\- ]*|IMG[_ -]?\d+.*|DSC.*|Screenshot.*|WhatsApp.*|'
                     r'[A-Za-z0-9]+(?:[-_—–][A-Za-z0-9.]+)+[-_—–]?)$', re.I)


def meaningful_alt(a):
    a = (a or '').replace(' ', ' ').strip()
    if not a:
        return ''
    if FILEISH.match(a) or a.lower().startswith(('screenshot', 'whatsapp image', 'img_', 'dsc')):
        return ''
    return a


def inner(tag, outer):
    m = re.match(rf'^<{tag}[^>]*>(.*)</{tag}>$', outer.strip(), re.S)
    return m.group(1).strip() if m else outer


def parse_items(html):
    """Top-level elements -> working blocks with editable inner HTML."""
    out = []
    for i, (t, h) in enumerate(split(html)):
        if t == 'p':
            out.append({'i': i, 'type': 'p', 'html': inner('p', h)})
        elif t in ('h2', 'h3', 'h4'):
            m = re.match(rf'^<{t}(?: id="([^"]*)")?>(.*)</{t}>$', h.strip(), re.S)
            out.append({'i': i, 'type': t, 'id': m.group(1), 'html': m.group(2).strip()})
        elif t in ('ul', 'ol'):
            lis = []
            for li in re.findall(r'<li>(.*?)</li>', h, re.S):
                ps = re.findall(r'<p>(.*?)</p>', li, re.S)
                lis.append([x.strip() for x in ps] if ps else li.strip())
            out.append({'i': i, 'type': t, 'items': lis})
        elif t == 'figure':
            m = re.search(r'<img src="([^"]*)" alt="([^"]*)" width="(\d+)" height="(\d+)"', h)
            out.append({'i': i, 'type': 'figure', 'src': m.group(1), 'alt': unescape(m.group(2)),
                        'width': int(m.group(3)), 'height': int(m.group(4))})
        else:
            raise ValueError(f'unexpected top-level tag {t}')
    return out


def text_of(html):
    return norm_ws(unescape(strip_tags(html)))


def fix_links(html, where, E):
    def sub(m):
        href, label = m.group(1), m.group(2)
        hu = unescape(href)
        if hu in DEAD_LINKS or hu.rstrip('/') in DEAD_LINKS:
            E.add(where, 'drop-link', m.group(0), label, '5', f'dead external link {hu} ({DEAD_LINKS.get(hu) or DEAD_LINKS.get(hu.rstrip("/"))}); text kept')
            return label
        if hu.startswith(MALFORMED_PREFIXES):
            E.add(where, 'drop-link', m.group(0), label, '5', f'malformed link "{hu[:90]}"; text kept')
            return label
        if hu in OTHER_COMPANY_LINKS:
            E.add(where, 'drop-link', m.group(0), label, '4', f'link to {OTHER_COMPANY_LINKS[hu]}; text kept')
            return label
        p = own_path(hu)
        if p is not None or hu.startswith('/'):
            path = p if p is not None else hu
            new = LINK_REMAP.get(path, path)
            if new != hu:
                kind = 'remap-link' if path in LINK_REMAP else 'root-relative-link'
                E.add(where, kind, m.group(0), f'<a href="{new}">{label}</a>', '5',
                      'broken internal link remapped' if path in LINK_REMAP else 'own-site link made root-relative')
                return f'<a href="{new}">{label}</a>'
        return m.group(0)
    return A_RE.sub(sub, html)


def build_post(p, media):
    slug = p['slug']
    E = Edits()
    html = open(f'{SRC}/blog/html/{slug}.html', encoding='utf-8').read()
    blocks = parse_items(html)
    by_i = {b['i']: b for b in blocks}
    title = p['title']
    seo = {'title': p['seo']['title'] or title, 'description': p['seo']['description'] or ''}
    excerpt = p['excerpt']
    dropped = set()
    featured_override = None
    draft = False
    draft_note = None
    body_reps = []

    for op in SPECS.get(slug, []):
        kind = op[0]
        if kind == 'rep':
            _, loc, before, after, rule, ekind, note = op
            if loc == 'title':
                title = apply_replace(title, before, after, f'{slug} title')
            elif loc in ('seo.title', 'seo.description'):
                k = loc.split('.')[1]
                seo[k] = apply_replace(seo[k], before, after, f'{slug} {loc}')
            else:
                m = re.match(r'^body\[(\d+)\](?:\.li\[(\d+)\])?$', loc)
                b = by_i[int(m.group(1))]
                if m.group(2) is None:
                    b['html'] = apply_replace(b['html'], before, after, f'{slug} {loc}')
                else:
                    j = int(m.group(2))
                    li = b['items'][j]
                    if isinstance(li, list):
                        hits = [k for k, x in enumerate(li) if before in x]
                        if len(hits) != 1:
                            raise ValueError(f'{slug} {loc}: {before!r} in {len(hits)} paragraphs')
                        li[hits[0]] = apply_replace(li[hits[0]], before, after, f'{slug} {loc}')
                    else:
                        b['items'][j] = apply_replace(li, before, after, f'{slug} {loc}')
                body_reps.append((before, after, rule, ekind, note))
            E.add(loc, ekind, before, after, rule, note)
        elif kind == 'drop':
            _, loc, rule, ekind, note = op
            i = int(re.findall(r'\d+', loc)[0])
            b = by_i[i]
            dropped.add(i)
            E.add(loc, ekind, b.get('html') if 'html' in b else ' | '.join(
                x if isinstance(x, str) else ' / '.join(x) for x in b.get('items', [])), '', rule, note)
        elif kind == 'dropli':
            _, loc, rule, ekind, note = op
            i, j = map(int, re.findall(r'\d+', loc))
            b = by_i[i]
            li = b['items'][j]
            E.add(loc, ekind, li if isinstance(li, str) else ' / '.join(li), '', rule, note)
            b['items'][j] = None
        elif kind == 'featured':
            featured_override = (op[1], op[2])
        elif kind == 'draft':
            draft = True
            draft_note = op[1]
        else:
            raise ValueError(op)

    # links (dead / malformed / other company / internal remaps)
    for b in blocks:
        if b['i'] in dropped:
            continue
        loc = f"body[{b['i']}]"
        if 'html' in b:
            b['html'] = fix_links(b['html'], loc, E)
        if b['type'] in ('ul', 'ol'):
            for j, li in enumerate(b['items']):
                if li is None:
                    continue
                if isinstance(li, list):
                    b['items'][j] = [fix_links(x, f'{loc}.li[{j}]', E) for x in li]
                else:
                    b['items'][j] = fix_links(li, f'{loc}.li[{j}]', E)

    # excerpt: apply the body edits that touch it
    for before, after, rule, ekind, note in body_reps:
        tb = text_of(before)
        if tb and tb in excerpt:
            excerpt = norm_ws(excerpt.replace(tb, text_of(after), 1))
            E.add('excerpt', ekind, tb, text_of(after), rule, note)

    # ------------------------------------------------------------ images
    fi = p['featuredImage']
    feat_id = fi.get('wpId')
    body_skip = fi.get('bodyImageIndex')
    featured = None
    if featured_override:
        new_id, note = featured_override
        ex = media.exclusion(feat_id)
        media.excluded.append({'id': feat_id, 'excludedAs': ex[0] if ex else feat_id, 'kind': ex[1][0] if ex else 'replaced',
                               'reason': ex[1][1] if ex else note, 'where': f'post {slug} featured'})
        E.add('featured', 'replace-image', f'media {feat_id}', f'media {new_id}', 'media', f'replacement, pending Ray: {note}')
        lib = meaningful_alt(media.lib_alt(new_id))
        alt, src = (lib, 'wordpress') if lib else (f'{title}, featured photo', 'generated')
        alt = clean_alt(alt, 'featured.alt', E) if src == 'wordpress' else alt
        featured = media.ref(new_id, where=f'post {slug} featured', owner=('featured', slug), role='featured', alt=alt,
                             alt_source=src, extra={'replacement': True})
    else:
        if media.exclusion(feat_id):
            raise ValueError(f'{slug}: featured {feat_id} is excluded but has no replacement')
        a = meaningful_alt(fi.get('alt'))
        alt, src = (clean_alt(a, 'featured.alt', E), 'wordpress') if a else (f'{title}, featured photo', 'generated')
        featured = media.ref(feat_id, where=f'post {slug} featured', owner=('featured', slug), role='featured', alt=alt,
                             alt_source=src, src_url=fi.get('src'))
        if featured is None:
            raise ValueError(f'{slug}: featured {feat_id} not available')

    figs = [b for b in blocks if b['type'] == 'figure']
    keep_figs = []
    for k, b in enumerate(figs):
        if b['i'] in dropped:
            continue
        if k == body_skip:
            dropped.add(b['i'])
            E.add(f"body[{b['i']}]", 'skip-image', b['src'], '', 'media',
                  'same image as the original featured image, which is excluded' if featured_override else
                  'repeats the featured image (shown once, as the featured image)')
            continue
        im = p['images'][k] if k < len(p['images']) else {}
        mid = im.get('wpId') or media.resolve(b['src'])
        keep_figs.append((b, im, mid))
    n_inline = 0
    inline_refs = []
    for b, im, mid in keep_figs:
        a = meaningful_alt(im.get('alt') or b.get('alt'))
        ref = media.ref(mid, where=f"post {slug} body[{b['i']}]", owner=('inline', slug), role='inline',
                        alt=a, alt_source='wordpress' if a else 'generated', max_edge=1800, src_url=b['src'])
        if ref is None:
            ex = media.exclusion(mid) if mid else None
            why = ('excluded: ' + ex[1][1]) if ex else 'original file not available locally (never downloaded); pending Ray'
            dropped.add(b['i'])
            E.add(f"body[{b['i']}]", 'drop-image', b['src'], '', 'media', why)
            continue
        if a:
            ref['alt'] = clean_alt(a, f"body[{b['i']}].alt", E)
        b['ref'] = ref
        inline_refs.append(ref)
    total = len(inline_refs)
    for n, ref in enumerate(inline_refs, 1):
        if ref['altSource'] == 'generated':
            ref['alt'] = f'{title}, photo {n} of {total}'

    # ------------------------------------------------------------ blocks
    out = []
    for b in blocks:
        if b['i'] in dropped:
            continue
        t = b['type']
        if t == 'p':
            if not text_of(b['html']):
                E.add(f"body[{b['i']}]", 'delete-block', '', '', '1', 'paragraph empty after the deletions')
                continue
            out.append({'type': 'p', 'html': b['html']})
        elif t in ('h2', 'h3', 'h4'):
            out.append({'type': t, 'id': b['id'], 'html': b['html']})
        elif t in ('ul', 'ol'):
            items = [x for x in b['items'] if x is not None]
            if items:
                out.append({'type': t, 'items': items})
        elif t == 'figure':
            if 'ref' in b:
                o = {'type': 'img'}
                o.update(b['ref'])
                out.append(o)

    # ------------------------------------------------------------ faq
    faq, faq_range = parse_faq(out, p.get('faqHeading'))

    outline = [{'level': int(b['type'][1]), 'text': text_of(b['html']), 'id': b['id']}
               for b in out if b['type'] in ('h2', 'h3', 'h4')]
    words = 0
    for b in out:
        if 'html' in b:
            words += word_count(text_of(b['html']))
        elif 'items' in b:
            for x in b['items']:
                for y in (x if isinstance(x, list) else [x]):
                    words += word_count(text_of(y))
    cta = None
    if p.get('cta'):
        c = p['cta'][0]
        href = own_path(c['href']) or c['href']
        cta = {'label': c['text'], 'href': href}
    date = p['date'] + ('Z' if not p['date'].endswith('Z') else '')
    modified = (p.get('modified') or p['date']) + ('Z' if not (p.get('modified') or p['date']).endswith('Z') else '')
    if draft:
        E.add('draft', 'draft', 'published', 'draft: true (not built)', '2', draft_note)

    data = {
        'slug': slug,
        'path': f'/{slug}/',
        'title': title,
        'seo': seo,
        'date': date,
        'modified': modified,
        'categories': p['categories'],
        'excerpt': excerpt,
        'readingMinutes': max(1, math.ceil(words / 230)),
        'wordCount': words,
        'byline': 'Ray Kalini',
        'featured': featured,
        'outline': outline,
        'blocks': out,
    }
    if faq:
        data['faq'] = faq
        data['faqRange'] = faq_range
    data['cta'] = cta
    data['draft'] = draft
    data['edits'] = E.items
    return data


def clean_alt(alt, where, E):
    from build_pages import clean_alt as ca
    return ca(alt, where, E)


Q_RE = re.compile(r'^(?:<strong>|<em>)*\s*Q\s*:\s*(?:</strong>|</em>)*\s*')
A_PREFIX = re.compile(r'^A\s*:\s*')


def parse_faq(blocks, heading):
    if not heading:
        return None, None
    h = next((k for k, b in enumerate(blocks) if b['type'] in ('h2', 'h3') and text_of(b['html']) == norm_ws(heading)), None)
    if h is None:
        return None, None
    end = next((k for k in range(h + 1, len(blocks)) if blocks[k]['type'] == 'h2'), len(blocks))
    open_end = end == len(blocks)
    sec = list(range(h + 1, end))
    h3s = [k for k in sec if blocks[k]['type'] == 'h3']
    qps = [k for k in sec if blocks[k]['type'] == 'p' and re.match(r'^Q\s*:', text_of(blocks[k]['html']))]
    if h3s:
        qs = h3s
    elif qps:
        qs = qps
    else:
        qs = [k for k in sec if blocks[k]['type'] == 'p' and text_of(blocks[k]['html']).endswith('?')]
    items = []
    last = h
    for n, k in enumerate(qs):
        stop = qs[n + 1] if n + 1 < len(qs) else end
        ans = list(range(k + 1, stop))
        if n + 1 == len(qs) and open_end:
            ans = ans[:1]
        items.append((k, ans))
    faq = []
    for k, ans in items:
        q = text_of(Q_RE.sub('', blocks[k]['html']))
        parts = []
        for x in ans:
            b = blocks[x]
            if 'html' in b:
                parts.append(A_PREFIX.sub('', b['html']) if x == ans[0] else b['html'])
            elif 'items' in b:
                for it in b['items']:
                    parts.extend(it if isinstance(it, list) else [it])
        if not parts:
            continue
        faq.append({'q': q, 'a': '\n\n'.join(parts)})
        last = max([last, k] + ans)
    if not faq:
        return None, None
    return faq, [h, last]


def build_all(media):
    P = load(f'{SRC}/blog/posts.json')
    return {p['slug']: build_post(p, media) for p in P}
