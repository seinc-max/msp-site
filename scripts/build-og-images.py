#!/usr/bin/env python3
"""Per-page Open Graph images (card sh02KfF4). One shared template, 1200x630, brand colours,
the page's real H1, no photos. Writes assets/og/<slug>.jpg. Pages covered: every free tool,
the five hubs, every service page with a calculator, home, About, legal, ai-governance,
fractional-ai-officer, cold-outreach, the blog index and every blog post. A new page of those kinds is picked
up automatically; run this script, then scripts/set-og-meta.py is not needed (the page template
only needs the og tags, see scripts/lib/check-og.js).

    python3 scripts/build-og-images.py

Needs Python Playwright with Chromium. Uses the site's own fonts from assets/fonts."""
import glob, html, http.server, os, re, socketserver, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'assets', 'og')
HUBS = ['free-tools.html', 'for-home-services.html', 'for-appointment-businesses.html',
        'for-law-firms-accountants-and-advisors.html', 'for-property-managers.html']

EXTRA_ROOT = ['index.html', 'about.html', 'ai-governance.html', 'fractional-ai-officer.html', 'cold-outreach.html', 'privacy.html', 'terms.html']

def pages():
    tools = sorted(glob.glob(os.path.join(ROOT, 'free-tools', '*.html')))
    tools = [os.path.relpath(f, ROOT) for f in tools] + ['ai-exposure-score.html', 'margin-leakage-calculator.html']
    svc = []
    for f in sorted(glob.glob(os.path.join(ROOT, '*.html'))):
        rel = os.path.relpath(f, ROOT)
        if rel in HUBS or rel in tools or rel in EXTRA_ROOT or rel == 'blog.html':
            continue
        if 'class="tl-calc-section"' in open(f, encoding='utf-8').read():
            svc.append(rel)
    # Card sh02KfF4 follow-up: home, About, legal, the two professional service pages, cold outreach, the blog index and every blog post.
    rest = [(r, 'Trueline IT') for r in EXTRA_ROOT]
    rest += [('blog.html', 'Blog')] + [(os.path.relpath(f, ROOT), 'Blog') for f in sorted(glob.glob(os.path.join(ROOT, 'blog', '*.html')))]
    return rest + [(r, 'Free tool') for r in tools] + [(r, 'Free tools' if r == 'free-tools.html' else 'For your business') for r in HUBS] + [(r, 'Service') for r in svc]

def h1(rel):
    t = open(os.path.join(ROOT, rel), encoding='utf-8').read()
    m = re.search(r'<h1[^>]*>(.*?)</h1>', t, re.S)
    if not m: raise SystemExit(rel + ': no H1')
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', m.group(1)))).strip()

def slug(rel): return rel[:-5].replace('/', '-')

CARD = """<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Fraunces;src:url(/assets/fonts/fraunces-latin-v38.woff2) format('woff2');font-weight:100 900}
@font-face{font-family:'DM Sans';src:url(/assets/fonts/tl-dm-sans-latin-v17.woff2) format('woff2');font-weight:100 1000}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;background:#1a2744;color:#fff;font-family:'DM Sans',sans-serif;position:relative;overflow:hidden}
.bar{position:absolute;left:0;top:0;bottom:0;width:18px;background:#f97316}
.glow{position:absolute;right:-180px;top:-220px;width:620px;height:620px;border-radius:50%;background:#243354}
.wrap{position:absolute;left:84px;right:84px;top:64px;bottom:64px;display:flex;flex-direction:column;justify-content:space-between}
.brand{font-family:Fraunces,serif;font-weight:700;font-size:40px;letter-spacing:-.5px}.brand i{color:#f97316;font-style:normal}
.tag{display:inline-block;background:#f97316;color:#1a2744;font-weight:700;font-size:26px;padding:8px 20px;border-radius:999px;margin-bottom:26px}
h1{font-family:Fraunces,serif;font-weight:700;line-height:1.12;letter-spacing:-1px;max-width:1000px}
.foot{font-size:28px;color:#c9d6f2}
</style><div class="bar"></div><div class="glow"></div><div class="wrap">
<div class="brand">Trueline<i>.</i>IT</div>
<div><div class="tag">@@TAG@@</div><h1 style="font-size:@@SIZE@@px">@@TITLE@@</h1></div>
<div class="foot">truelineit.com</div></div>"""

def size(t):
    n = len(t)
    return 76 if n <= 28 else 64 if n <= 48 else 54 if n <= 70 else 46

def main():
    os.makedirs(OUT, exist_ok=True)
    handler = lambda *a, **k: http.server.SimpleHTTPRequestHandler(*a, directory=ROOT, **k)
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(('127.0.0.1', 0), handler); port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    items = pages(); made = []
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1200, 'height': 630})
        for n, (rel, tag) in enumerate(items):
            t = h1(rel)
            doc = CARD.replace('@@TAG@@', html.escape(tag)).replace('@@SIZE@@', str(size(t))).replace('@@TITLE@@', html.escape(t))
            open(os.path.join(OUT, '_card.html'), 'w', encoding='utf-8').write(doc)
            pg.goto('http://127.0.0.1:%d/assets/og/_card.html?n=%d' % (port, n)); pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(250)
            shown = pg.evaluate('document.querySelector("h1").textContent')
            if shown != t: raise SystemExit(rel + ': card shows the wrong title (' + shown + ')')
            overflow = pg.evaluate('(()=>{const h=document.querySelector("h1").getBoundingClientRect();return h.bottom>560||h.right>1130})()')
            if overflow: raise SystemExit(rel + ': title does not fit the card: ' + t)
            pg.screenshot(path=os.path.join(OUT, slug(rel) + '.jpg'), type='jpeg', quality=86)
            made.append(slug(rel))
        b.close()
    os.remove(os.path.join(OUT, '_card.html')); srv.shutdown()
    print('made', len(made), 'images in assets/og')

if __name__ == '__main__':
    main()
