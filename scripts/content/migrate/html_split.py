"""Split a clean post body (blog/html/<slug>.html) into its top-level elements: [(tag, outer_html), ...]."""
from html.parser import HTMLParser


class Top(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.depth = 0
        self.items = []
        self.cur = None

    def handle_starttag(self, tag, attrs):
        txt = self.get_starttag_text()
        if self.depth == 0:
            self.cur = [tag, '']
        if self.cur is not None:
            self.cur[1] += txt
        if tag not in ('img', 'br'):
            self.depth += 1

    def handle_startendtag(self, tag, attrs):
        txt = self.get_starttag_text()
        if self.depth == 0:
            self.items.append([tag, txt])
        elif self.cur is not None:
            self.cur[1] += txt

    def handle_endtag(self, tag):
        if self.cur is not None:
            self.cur[1] += f'</{tag}>'
        self.depth -= 1
        if self.depth == 0 and self.cur is not None:
            self.items.append(self.cur)
            self.cur = None

    def handle_data(self, data):
        if self.cur is not None:
            self.cur[1] += data

    def handle_entityref(self, name):
        if self.cur is not None:
            self.cur[1] += f'&{name};'

    def handle_charref(self, name):
        if self.cur is not None:
            self.cur[1] += f'&#{name};'


def split(html):
    t = Top()
    t.feed(html)
    return t.items
