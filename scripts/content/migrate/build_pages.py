"""Build src/content/pages/<slug>.json from the scraped WordPress pages."""
import copy
import re

from lib import SRC, load, own_path, LINK_REMAP, POPUP_PREFIX, CONSULT, Edits, apply_replace, RANK_RE
from media import SUB_GALLERIES, TAG_TO_CAT
from page_specs import SPECS, TITLE_FIX, TOPIC, SERVICE_PAGES, PAGES, FAQ_FIX

CALC_RE = re.compile(r'cost-estimate|cost-calculator|cost-estimator', re.I)
YT_RE = re.compile(r'(?:v=|youtu\.be/|/shorts/)([A-Za-z0-9_-]{11})')
FILEISH = re.compile(r'^(?:[\w.-]*\d[\w.-]*|IMG[_ -]?\d+.*|DSC.*|Screenshot.*|WhatsApp.*|[a-z0-9]+(?:[-_—–][a-z0-9]+)+)$', re.I)


def topic_case(name):
    """'Bathroom Remodeling' -> 'Bathroom remodeling' (acronyms such as ADU stay)."""
    w = name.split()
    return ' '.join([w[0]] + [x if x.isupper() else x.lower() for x in w[1:]])


def meaningful_alt(a):
    a = (a or '').strip()
    if not a:
        return ''
    if FILEISH.match(a) or a.lower().startswith(('screenshot', 'whatsapp image', 'img_', 'dsc')):
        return ''
    return a


def clean_alt(alt, where, E):
    """Apply rules 3 and 5 to a WordPress alt text; log every change."""
    if '​' in alt:
        new = alt.replace('​', '')
        E.add(where, 'fix-typo', alt, new, '5', 'invisible zero-width space removed')
        alt = new
    m = re.match(r'^(best|top)\s+', alt, re.I)
    if m:
        new = alt[m.end():]
        E.add(where, 'delete-words', alt, new, '3', f'ranking word "{m.group(1)}" in the alt text')
        alt = new
    if RANK_RE.search(alt):
        raise ValueError(f'{where}: unhandled ranking word in alt {alt!r}')
    return alt


def norm_href(href, where, E, counters):
    """Own-site links become root-relative; known broken own-site paths are remapped; popup buttons -> #consultation."""
    if href is None:
        return None
    if href.startswith(POPUP_PREFIX):
        counters['popup'] += 1
        return CONSULT
    p = own_path(href)
    if p is not None:
        counters['own'] += 1
        if p in LINK_REMAP:
            E.add(where, 'remap-link', href, LINK_REMAP[p], '5', 'broken internal link remapped')
            return LINK_REMAP[p]
        return p
    return href


def parse_loc(loc):
    m = re.match(r'^blocks\[(\d+)\](.*)$', loc)
    return (int(m.group(1)), m.group(2)) if m else (None, loc)


def build_page(slug, media):
    d = load(f'{SRC}/content/{slug}.json')
    E = Edits()
    counters = {'own': 0, 'popup': 0}
    topic = TOPIC[slug]
    blocks = [copy.deepcopy(b) for b in d['blocks']]
    dropped = set()
    dropped_items = {}   # i -> set(j)
    dropped_cols = {}    # i -> col
    occ = {}             # (i, text) -> occurrence
    link_ops = {}        # (i, text) -> new href or None
    hero_override = None
    image_override = {}
    level_ops = {}

    title = d['title']
    if slug in TITLE_FIX:
        b4, af = TITLE_FIX[slug]
        title = apply_replace(title, b4, af, 'title')
        E.add('title', 'fix-space', b4, af, '5', 'double space in the WordPress page title')

    seo = {'title': d['seo']['title'], 'description': d['seo']['description']}

    if d.get('hiddenOnAllDevices'):
        n = len(d['hiddenOnAllDevices'])
        E.add('hiddenOnAllDevices', 'drop-hidden', f'{n} block(s) hidden on all devices in WordPress', '', '7',
              'never shown to visitors; not migrated')

    # ---- manual spec
    spec = list(SPECS.get(slug, []))
    if slug in SERVICE_PAGES:
        for i, b in enumerate(blocks):
            if b['type'] == 'heading' and b['text'] == 'Frequently Asked Question':
                spec.append(('rep', f'blocks[{i}].text',) + FAQ_FIX[2:])
    for op in spec:
        kind = op[0]
        if kind == 'rep':
            _, loc, before, after, rule, ekind, note = op
            if loc in ('seo.title', 'seo.description'):
                key = loc.split('.')[1]
                seo[key] = apply_replace(seo[key], before, after, f'{slug} {loc}')
            else:
                i, rest = parse_loc(loc)
                b = blocks[i]
                if rest == '.text':
                    b['text'] = apply_replace(b['text'], before, after, f'{slug} {loc}')
                elif re.match(r'^\.items\[\d+\]$', rest):
                    j = int(re.findall(r'\d+', rest)[0])
                    b['items'][j] = apply_replace(b['items'][j], before, after, f'{slug} {loc}')
                elif re.match(r'^\.items\[\d+\]\.[qa]$', rest):
                    j = int(re.findall(r'\d+', rest)[0])
                    f = rest[-1]
                    b['items'][j][f] = apply_replace(b['items'][j][f], before, after, f'{slug} {loc}')
                elif re.match(r'^\.fields\[\d+\]\.text$', rest):
                    j = int(re.findall(r'\d+', rest)[0])
                    b['fields'][j]['text'] = apply_replace(b['fields'][j]['text'], before, after, f'{slug} {loc}')
                else:
                    raise ValueError(f'{slug}: unsupported locator {loc}')
            E.add(loc, ekind, before, after, rule, note)
        elif kind == 'drop':
            _, loc, rule, ekind, note = op
            i, _ = parse_loc(loc)
            dropped.add(i)
            E.add(loc, ekind, block_text(blocks[i]), '', rule, note)
        elif kind == 'dropitem':
            _, loc, rule, ekind, note = op
            i, rest = parse_loc(loc)
            j = int(re.findall(r'\d+', rest)[0])
            dropped_items.setdefault(i, set()).add(j)
            it = blocks[i]['items'][j]
            E.add(loc, ekind, it if isinstance(it, str) else f"{it['q']} — {it['a']}", '', rule, note)
        elif kind == 'dropcol':
            _, loc, col, rule, ekind, note = op
            i, _ = parse_loc(loc)
            rows = blocks[i]['rows']
            dropped_cols[i] = col
            E.add(f'{loc}.rows[*][{col}]', ekind, ' | '.join(r[col] for r in rows), '', rule, note)
        elif kind == 'link':
            _, loc, text, new, rule, ekind, note = op
            i, _ = parse_loc(loc)
            link_ops[(i, text)] = new
            old = blocks[i].get('href') if text == '__heading__' else next(
                l['href'] for l in blocks[i]['links'] if l['text'] == text)
            E.add(f'{loc}.links', ekind, old, new or '', rule, note)
        elif kind == 'level':
            _, loc, lvl, rule, ekind, note = op
            i, _ = parse_loc(loc)
            level_ops[i] = lvl
            E.add(f'{loc}.level', ekind, f"h{blocks[i]['level']}", f'h{lvl}', rule, note)
        elif kind == 'occ':
            _, loc, text, n = op
            i, _ = parse_loc(loc)
            occ[(i, text)] = n
        elif kind == 'hero':
            hero_override = (op[1], op[2])
        elif kind == 'image':
            i, _ = parse_loc(op[1])
            image_override[i] = (op[2], op[3])
        else:
            raise ValueError(op)

    # ---- automatic drops: calculator buttons; empty paragraphs after deletions
    for i, b in enumerate(blocks):
        if b['type'] == 'button' and CALC_RE.search(b.get('href') or ''):
            dropped.add(i)
            E.add(f'blocks[{i}]', 'drop-cta', b['text'], '', '2', f"cost-calculator button ({b['href']})")
        if b['type'] == 'paragraph' and i not in dropped and not b['text'].strip():
            dropped.add(i)

    # ---- page-level media
    res_items = media.pages.get(slug, {}).get('items', [])
    hero = None
    backgrounds = []
    quote_images = []
    poster = None
    for it in res_items:
        if not it['displayed']:
            continue
        roles = it['roles']
        if 'background' in roles:
            if hero is None and hero_override is None:
                hero = ('bg', it['mediaId'])
            elif hero is None and hero_override is not None:
                hero = ('bg', it['mediaId'])  # original, replaced below
            else:
                if slug == 'about-us' and it['mediaId'] in (983, 880, 885, 961):
                    quote_images.append(it['mediaId'])
                elif slug == 'about-us' and it['mediaId'] == 121:
                    backgrounds.append((5, it['mediaId']))
        if 'video-overlay-image' in roles:
            poster = it['mediaId']

    out_hero = None
    if hero:
        mid = hero[1]
        if hero_override:
            new_id, note = hero_override
            ex = media.exclusion(mid)
            media.excluded.append({'id': mid, 'excludedAs': ex[0] if ex else mid,
                                   'kind': (ex[1][0] if ex else 'replaced'), 'reason': ex[1][1] if ex else note,
                                   'where': f'{slug} hero'})
            E.add('hero', 'replace-image', f'media {mid}', f'media {new_id}', 'media',
                  f'replacement, pending Ray: {note}')
            mid = new_id
            alt_src = 'generated'
            alt = f'{title} page header photo'
            lib = meaningful_alt(media.lib_alt(new_id))
            if lib:
                alt, alt_src = clean_alt(lib, 'hero.alt', E), 'wordpress'
            out_hero = media.ref(mid, where=f'{slug} hero', owner=owner_for(slug), role='hero', alt=alt,
                                 alt_source=alt_src, extra={'replacement': True})
        else:
            lib = meaningful_alt(media.lib_alt(mid))
            alt, alt_src = (clean_alt(lib, 'hero.alt', E), 'wordpress') if lib else (f'{title} page header photo', 'generated')
            out_hero = media.ref(mid, where=f'{slug} hero', owner=owner_for(slug), role='hero', alt=alt, alt_source=alt_src)
            if out_hero is None:
                raise ValueError(f'{slug}: hero {mid} excluded without a replacement')

    # ---- blocks
    out_blocks = []
    faq_items = []
    ctas = []
    photos = None
    filters = None
    gallery_count = {'n': 0}
    for i, b in enumerate(blocks):
        if i in dropped:
            continue
        if slug == 'blog' and b.get('ui') in ('post-card', 'pagination') or (
                slug == 'blog' and b['type'] == 'list' and b.get('ui') == 'sidebar'):
            continue
        t = b['type']
        o = {'type': t}
        if t == 'heading':
            o['level'] = level_ops.get(i, b['level'])
            o['text'] = b['text']
            if b.get('href'):
                if (i, '__heading__') in link_ops:
                    pass  # link dropped
                else:
                    o['href'] = norm_href(b['href'], f'blocks[{i}].href', E, counters)
        elif t == 'paragraph':
            o['text'] = b['text']
            links = keep_links(b, i, link_ops, occ, E, counters)
            if links:
                o['links'] = links
        elif t == 'list':
            o['ordered'] = b['ordered']
            if b.get('rows'):
                col = dropped_cols.get(i)
                rows = [[c for k, c in enumerate(r) if k != col] for r in b['rows']]
                o['rows'] = rows
                o['items'] = [' | '.join(r) for r in rows]
            else:
                o['items'] = [x for j, x in enumerate(b['items']) if j not in dropped_items.get(i, set())]
            links = keep_links(b, i, link_ops, occ, E, counters)
            if links:
                o['links'] = links
        elif t == 'button':
            o['text'] = b['text']
            o['href'] = norm_href(b['href'], f'blocks[{i}].href', E, counters)
            cta = {'label': b['text'], 'target': o['href']}
            if cta not in ctas:
                ctas.append(cta)
        elif t == 'image':
            mid = media.resolve(b['src'])
            note = None
            if i in image_override:
                new_id, note = image_override[i]
                E.add(f'blocks[{i}]', 'replace-image', f'media {mid}', f'media {new_id}', 'media',
                      f'replacement, pending Ray: {note}')
                ex = media.exclusion(mid)
                media.excluded.append({'id': mid, 'excludedAs': ex[0] if ex else mid, 'kind': ex[1][0] if ex else 'replaced',
                                       'reason': ex[1][1] if ex else note, 'where': f'{slug} blocks[{i}]'})
                mid = new_id
            alt, alt_src = image_alt(b.get('alt'), mid, media, f'blocks[{i}].alt', E,
                                     generated=generated_block_alt(slug, blocks, i, title))
            img = media.ref(mid, where=f'{slug} blocks[{i}]', owner=owner_for(slug), role='image', alt=alt,
                            alt_source=alt_src, src_url=b['src'], extra={'replacement': True} if note else None)
            if img is None:
                E.add(f'blocks[{i}]', 'drop-image', b['src'], '', 'media', 'image excluded (see media.md)')
                continue
            o.update(img)
            if b.get('link'):
                o['link'] = norm_href(b['link'], f'blocks[{i}].link', E, counters)
            if b.get('caption'):
                o['caption'] = b['caption']
        elif t == 'gallery':
            o, ph = build_gallery(slug, b, i, media, E, counters, title, blocks)
            if o is None:
                continue
            if ph is not None:
                photos, filters = ph
        elif t == 'faq':
            for j, it in enumerate(b['items']):
                if j in dropped_items.get(i, set()):
                    continue
                if not it['a'].strip():
                    E.add(f'blocks[{i}].items[{j}]', 'delete-faq', it['q'], '', '2', 'answer empty after the deletions')
                    continue
                fi = {'q': it['q'], 'a': it['a']}
                for l in (it.get('links') or []):
                    if l['text'] not in it['a']:
                        E.add(f'blocks[{i}].items[{j}].links', 'drop-link', l['href'], '', '1',
                              f"the linked words \"{l['text']}\" were deleted with their sentence")
                links = [l for l in (it.get('links') or []) if l['text'] in it['a']]
                if links:
                    fi['links'] = [{'text': l['text'], 'href': norm_href(l['href'], f'blocks[{i}].items[{j}].links', E, counters)}
                                   for l in links]
                faq_items.append(fi)
            o['ui'] = b.get('ui', 'accordion')
        elif t == 'video':
            m = YT_RE.search(b['src'])
            o['provider'] = b['provider']
            o['src'] = b['src']
            o['youtubeId'] = m.group(1) if m else None
            st = re.search(r'[?&]t=(\d+)s?', b['src'])
            if st:
                o['start'] = int(st.group(1))
            if poster:
                img = media.ref(poster, where=f'{slug} video poster', owner=owner_for(slug), role='poster',
                                alt=f'{topic} video cover photo', alt_source='generated')
                if img:
                    o['poster'] = img
        elif t == 'quote':
            o['text'] = b['text']
            o['cite'] = b['cite']
            if b.get('stars'):
                o['stars'] = b['stars']
            if slug == 'about-us':
                k = b.get('slide', 0) - 1
                if 0 <= k < len(quote_images):
                    qid = quote_images[k]
                    img = media.ref(qid, where=f'{slug} blocks[{i}] review photo', owner=owner_for(slug), role='image',
                                    alt=f"Photo shown with the review by {b['cite']}", alt_source='generated')
                    if img:
                        o['image'] = img
                    else:
                        E.add(f'blocks[{i}].image', 'drop-image', f'media {qid}', '', 'media',
                              'stock-looking review photo removed; the review stays (no replacement: not a hero)')
        elif t == 'form':
            o['provider'] = b['provider']
            for k in ('formName', 'submitTo', 'submitText', 'hiddenFields'):
                if b.get(k) is not None:
                    o[k] = b[k]
            if b['provider'] == 'wordpress-search':
                o.pop('submitTo', None)
                E.add(f'blocks[{i}].submitTo', 'note', b['submitTo'], '', '1',
                      'the sidebar search box sent queries to WordPress search; the new site needs its own search')
            fields = []
            for j, f in enumerate(b['fields']):
                ff = {k: v for k, v in f.items() if k != 'links'}
                if f.get('links'):
                    ff['links'] = [{'text': l['text'], 'href': norm_href(l['href'], f'blocks[{i}].fields[{j}].links', E, counters)}
                                   for l in f['links']]
                fields.append(ff)
            o['fields'] = fields
        elif t == 'embed':
            o['kind'] = b['kind']
            o['src'] = b['src']
            o['title'] = b['title']
        else:
            raise ValueError(t)
        for k in ('ui', 'group', 'slide'):
            if k in b and k not in o:
                o[k] = b[k]
        o['section'] = b.get('section')
        out_blocks.append(o)

    if slug == 'blog':
        # the live /blog/ page is an archive: H1, a post-card loop with pagination, and a sidebar
        # (search, categories, newest posts). Only the static text is data; the loops are built from the posts.
        out_blocks = [ob for ob in out_blocks if ob.get('ui') not in ('post-card', 'pagination')]
        loop = {'type': 'loop', 'source': 'blog', 'ui': 'post-card', 'section': blocks[1].get('section')}
        out_blocks.insert(1, loop)
        for ob in out_blocks:
            if ob['type'] == 'list' and ob.get('ui') == 'sidebar':
                ob.clear()
        out_blocks = [ob for ob in out_blocks if ob]
        cat_i = next(k for k, ob in enumerate(out_blocks) if ob['type'] == 'heading' and ob['text'] == 'Categories')
        out_blocks.insert(cat_i + 1, {'type': 'loop', 'source': 'blog', 'ui': 'categories',
                                      'section': out_blocks[cat_i].get('section')})
        rel_i = next(k for k, ob in enumerate(out_blocks) if ob['type'] == 'heading' and ob['text'] == 'Related Post')
        out_blocks.insert(rel_i + 1, {'type': 'loop', 'source': 'blog', 'ui': 'newest',
                                      'section': out_blocks[rel_i].get('section')})
        E.add('blocks', 'note', 'post cards, pagination, category list and the "Related Post" list', '', '1',
              'generated from the blog collection at build time, so they are not stored as text')

    # ---- link normalization summary
    if counters['own']:
        E.add('links', 'root-relative-links', f"{counters['own']} own-site link(s) as https://levelupcontractor.com/…",
              '/… (root-relative, trailing slash)', '5', 'own-site links made root-relative')
    if counters['popup']:
        E.add('links', 'popup-target', f"{counters['popup']} button(s) opening WordPress popup 2225 (consultation form)",
              CONSULT, '5', 'the target names the consultation form instead of an Elementor popup action')

    h1 = next((ob['text'] for ob in out_blocks if ob['type'] == 'heading' and ob['level'] == 1), None)
    if h1 is None:
        h1 = title
        E.add('h1', 'note', 'no H1 on the live page (the hero title is plain text)', title, '5',
              'the WordPress page title is used as the H1 (same words as the hero title)')

    data = {
        'slug': slug,
        'path': f'/{slug}/',
        'title': title,
        'h1': h1,
        'seo': seo,
    }
    if out_hero:
        data['hero'] = out_hero
    if backgrounds:
        data['backgrounds'] = []
        for sec, mid in backgrounds:
            lib = meaningful_alt(media.lib_alt(mid))
            alt, alt_src = (clean_alt(lib, f'backgrounds.section{sec}.alt', E), 'wordpress') if lib else (
                f'{title} page, background photo of section {sec}', 'generated')
            img = media.ref(mid, where=f'{slug} section {sec} background', owner=owner_for(slug), role='background',
                            alt=alt, alt_source=alt_src)
            if img:
                data['backgrounds'].append({'section': sec, 'image': img})
    data['blocks'] = out_blocks
    if faq_items:
        data['faq'] = faq_items
    data['ctas'] = ctas
    if photos is not None:
        data['photos'] = photos
        if filters:
            data['filters'] = filters
    data['edits'] = E.items
    return data


def owner_for(slug):
    if slug in SUB_GALLERIES:
        return ('gallery-sub', SUB_GALLERIES[slug][0])
    if slug == 'gallery':
        return ('gallery-grid', 'general-remodeling')
    if slug in SERVICE_PAGES or slug == 'our-services':
        return ('service', slug)
    if slug == 'about-us':
        return ('about', 'about')
    if slug == 'contact-us':
        return ('contact', 'contact')
    if slug == 'blog':
        return ('blog-index', 'blog')
    return ('about', 'about')


def block_text(b):
    t = b['type']
    if t in ('heading', 'paragraph', 'button', 'quote'):
        return b.get('text', '')
    if t == 'list':
        return ' | '.join(b['items'])
    if t == 'image':
        return f"image {b.get('src')}"
    if t == 'faq':
        return ' / '.join(f"{it['q']} {it['a']}" for it in b['items'])
    if t == 'gallery':
        return f"gallery of {len(b['images'])} image(s)"
    return t


def keep_links(b, i, link_ops, occ, E, counters):
    out = []
    text = b.get('text') if b['type'] == 'paragraph' else ' \n '.join(b.get('items', []))
    for j, l in enumerate(b.get('links') or []):
        key = (i, l['text'])
        if key in link_ops:
            new = link_ops[key]
            if new is None:
                continue
            href = new
        else:
            if l['text'] not in text:
                E.add(f'blocks[{i}].links[{j}]', 'drop-link', l['href'], '', '1',
                      f"the linked words \"{l['text']}\" were deleted with their sentence")
                continue
            href = norm_href(l['href'], f'blocks[{i}].links[{j}]', E, counters)
        ol = {'text': l['text'], 'href': href}
        n = occ.get(key)
        if n and n != 1:
            ol['occurrence'] = n
        elif text.count(l['text']) > 1:
            ol['occurrence'] = 1
        out.append(ol)
    return out


def image_alt(page_alt, mid, media, where, E, generated):
    a = meaningful_alt(page_alt)
    if a:
        return clean_alt(a, where, E), 'wordpress'
    lib = meaningful_alt(media.lib_alt(mid)) if mid else ''
    if lib:
        return clean_alt(lib, where, E), 'wordpress'
    return generated, 'generated'


def generated_block_alt(slug, blocks, i, title):
    if slug == 'about-us':
        if i == 1:
            return 'Ray Kalini, CEO and Founder'
        imgs = [k for k, b in enumerate(blocks) if b['type'] == 'image' and k > 4]
        return f'About Us, photo {imgs.index(i) + 1} of {len(imgs)}' if i in imgs else 'About Us photo'
    # card images: the next heading names the card
    nxt = next((b['text'] for b in blocks[i + 1:i + 3] if b['type'] == 'heading'), None)
    if slug == 'gallery' and nxt:
        return f'{topic_case(nxt)} gallery cover photo'
    if nxt:
        return f'{topic_case(nxt)} project photo'
    return f'{title} photo'


def build_gallery(slug, b, i, media, E, counters, title, blocks):
    """Returns (block, (photos, filters) | None). Sub-gallery grids and the /gallery/ grid become page photos."""
    topic = TOPIC[slug]
    ui = b.get('ui')
    if slug in SUB_GALLERIES or (slug == 'gallery' and b.get('filters')):
        cat_slug, cat_name = SUB_GALLERIES.get(slug, (None, None))
        photos = []
        seen = {}
        # positions within each category, for generated alts
        for j, im in enumerate(b['images']):
            mid = media.resolve(im['src'])
            tags = im.get('tags') or [cat_name]
            cats = tags
            owner = ('gallery-sub', cat_slug) if cat_slug else ('gallery-grid', TAG_TO_CAT[tags[0]])
            cid = media.canonical(mid) if mid else None
            if cid in seen and cid is not None:
                first = seen[cid]
                for c in cats:
                    if c not in first[1]['categories']:
                        first[1]['categories'].append(c)
                E.add(f'blocks[{i}].images[{j}]', 'drop-duplicate', im['src'], '', 'media',
                      f're-upload of the same photo as images[{first[0]}] (kept once, largest original; '
                      f'categories merged)')
                continue
            alt = meaningful_alt(im.get('alt'))
            if alt:
                alt, alt_src = clean_alt(alt, f'blocks[{i}].images[{j}].alt', E), 'wordpress'
            else:
                lib = meaningful_alt(media.lib_alt(mid))
                alt, alt_src = (clean_alt(lib, f'blocks[{i}].images[{j}].alt', E), 'wordpress') if lib else (None, 'generated')
            ph = media.ref(mid, where=f'{slug} blocks[{i}].images[{j}]', owner=owner, role='gallery', alt=alt,
                           alt_source=alt_src, src_url=im['src'], extra={'categories': cats})
            if ph is None:
                E.add(f'blocks[{i}].images[{j}]', 'drop-image', im['src'], '', 'media', 'image excluded (see media.md)')
                continue
            ph['categories'] = list(cats)
            seen[cid] = (j, ph)
            photos.append(ph)
        # generated alts: "<Category> project, photo n of N" (position within the category)
        by_cat = {}
        for p in photos:
            by_cat.setdefault(p['categories'][0], []).append(p)
        for cat, lst in by_cat.items():
            for n, p in enumerate(lst, 1):
                if p['alt'] is None:
                    p['alt'] = f'{topic_case(cat)} project, photo {n} of {len(lst)}'
        o = {'type': 'gallery', 'source': 'photos', 'layout': b.get('layout'), 'linkTo': b.get('linkTo')}
        filters = b.get('filters')
        if filters:
            o['filters'] = filters
        return o, (photos, filters)
    # inline galleries: before/after sliders and the 6-photo teasers
    imgs = []
    pairs = [k for k, bb in enumerate(blocks) if bb['type'] == 'gallery' and bb.get('ui') == 'before-after']
    for j, im in enumerate(b['images']):
        mid = media.resolve(im['src'])
        if ui == 'before-after':
            gen = f"{topic} project, {im.get('label', '').lower()} photo {pairs.index(i) + 1} of {len(pairs)}"
        else:
            gen = f'{topic} project, photo {j + 1} of {len(b["images"])}'
        alt, alt_src = image_alt(im.get('alt'), mid, media, f'blocks[{i}].images[{j}].alt', E, gen)
        ph = media.ref(mid, where=f'{slug} blocks[{i}].images[{j}]', owner=owner_for(slug), role=ui or 'gallery',
                       alt=alt, alt_source=alt_src, src_url=im['src'])
        if ph is None:
            E.add(f'blocks[{i}].images[{j}]', 'drop-image', im['src'], '', 'media', 'image excluded (see media.md)')
            continue
        if im.get('label'):
            ph['label'] = im['label']
        if im.get('link'):
            ph['link'] = norm_href(im['link'], f'blocks[{i}].images[{j}].link', E, counters)
        imgs.append(ph)
    o = {'type': 'gallery'}
    if ui:
        o['ui'] = ui
    if b.get('layout'):
        o['layout'] = b['layout']
    if b.get('link'):
        o['link'] = norm_href(b['link'], f'blocks[{i}].link', E, counters)
    o['images'] = imgs
    return o, None


def build_all(media):
    return {slug: build_page(slug, media) for slug in PAGES}
