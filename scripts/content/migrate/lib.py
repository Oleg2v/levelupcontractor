"""Shared helpers for the content + media migration (WordPress scrape -> Astro content collections).

Everything here is deterministic: the same inputs always give the same outputs.
"""
import json
import os
import re
import unicodedata

import tempfile

# LU_SRC: the WordPress scrape (content/, blog/, media/, seo/). LU_WORK: scratch files (plan, dims, logs).
SRC = os.environ.get('LU_SRC') or ''
if not SRC or not os.path.isdir(SRC):
    raise SystemExit('Set LU_SRC to the scrape directory (the one holding content/, blog/ and media/).')
REPO = os.environ.get('LU_REPO') or os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
WORK = os.environ.get('LU_WORK') or os.path.join(tempfile.gettempdir(), 'content-migrate')
os.makedirs(WORK, exist_ok=True)

PHOTO_ROOT = os.path.join(REPO, 'src/assets/photos/site')
PAGES_OUT = os.path.join(REPO, 'src/content/pages')
BLOG_OUT = os.path.join(REPO, 'src/content/blog')

SITE = 'https://levelupcontractor.com'


def load(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def dump(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write('\n')


# ---------------------------------------------------------------- text checks
# Any dollar figure, "dollars", a price per square foot, "starting at <number>", or a k-amount.
PRICE_RE = re.compile(
    r"\$\s?\d"
    r"|\b\d[\d,.]*\s?(?:k|K)\b(?=[^a-z]|$)"
    r"|\b(?:dollars?|USD)\b"
    r"|\bper (?:square foot|sq\.? ?ft\.?)\b"
    r"|\bstart(?:ing|s)? at (?:around |about )?\$?\d",
)
# Ranking / superlative words that must not describe the company.
RANK_RE = re.compile(
    r"#\s?1\b|\bNo\.?\s?1\b|\bnumber[- ]one\b|\bbest\b|\btop[- ]rated\b|\btop[- ]notch\b|\btop[- ]quality\b"
    r"|\btop\b|\bleading\b|\bleaders?\b|\bpremier\b|\bfinest\b|\bhighest\b|\bunmatched\b|\bunrivaled\b"
    r"|\baward[- ]winning\b|\bmost (?:trusted|reliable|experienced)\b|\bthe name to trust\b",
    re.I,
)
COMPANY_RE = re.compile(r"\b(?:Level[ -]Up|we|we[’']re|we[’']ve|our|us|Ray)\b", re.I)

SENT_SPLIT = re.compile(r'(?<=[.!?])["”’)]?\s+(?=[A-Z“"‘(0-9])')


def sentences(text):
    return [s for s in SENT_SPLIT.split(text) if s.strip()]


def strip_tags(html):
    return re.sub(r'<[^>]+>', '', html)


def unescape(s):
    import html as _h
    return _h.unescape(s)


def norm_ws(s):
    return re.sub(r'\s+', ' ', s.replace(' ', ' ')).strip()


def slugify(s):
    s = re.sub(r'[\u2010-\u2015]', '-', s)
    s = unicodedata.normalize('NFKD', s)
    s = s.encode('ascii', 'ignore').decode('ascii').lower()
    s = re.sub(r'[^a-z0-9]+', '-', s).strip('-')
    return re.sub(r'-{2,}', '-', s)


WORD = re.compile(r"[\w’'-]+")


def word_count(s):
    return sum(1 for w in WORD.findall(s.replace(' ', ' ')) if re.search(r'[A-Za-z0-9]', w))


# ---------------------------------------------------------------- links
OWN_HOSTS = ('levelupcontractor.com', 'www.levelupcontractor.com')
LINK_REMAP = {
    '/garage-conversion-contractor/': '/garage-conversion-los-angeles/',
    '/kitchen-remodeling/': '/kitchen-remodeling-los-angeles/',
    '/bathroom-remodeling/': '/bathroom-remodeling-los-angeles/',
}
POPUP_PREFIX = '#elementor-action'
CONSULT = '#consultation'


def own_path(href):
    """Return the root-relative path (with trailing slash) for an own-site URL, else None."""
    m = re.match(r'^(?:https?:)?//(?:www\.)?levelupcontractor\.com(/[^?#]*)?([?#].*)?$', href or '')
    if not m:
        return None
    path = m.group(1) or '/'
    if not path.endswith('/') and '.' not in path.rsplit('/', 1)[-1]:
        path += '/'
    return path + (m.group(2) or '')


class Edits:
    """Collects edits as {where, kind, before, after, rule}."""

    def __init__(self):
        self.items = []

    def add(self, where, kind, before, after, rule, note=None):
        e = {'where': where, 'kind': kind, 'before': before, 'after': after, 'rule': rule}
        if note:
            e['note'] = note
        self.items.append(e)
        return e


def apply_replace(text, before, after, where='?'):
    """Replace exactly one occurrence of `before` in `text`; collapse the whitespace a deletion leaves."""
    n = text.count(before)
    if n != 1:
        raise ValueError(f'{where}: expected exactly one occurrence of {before!r}, found {n} in {text[:160]!r}')
    out = text.replace(before, after, 1)
    out = re.sub(r'[ \t]{2,}', ' ', out)
    out = re.sub(r' +\n', '\n', out)
    out = re.sub(r'\n +', '\n', out)
    return out.strip()


RULE_LABEL = {
    '1': 'Rule 1: deletion only',
    '2': 'Rule 2: no prices',
    '3': 'Rule 3: no ranking claims',
    '4': 'Rule 4: no other companies',
    '5': 'Rule 5: narrow fix',
    '6': 'Rule 6: facts must match the company facts',
    '7': 'Rule 7: hidden or device-specific content',
}
