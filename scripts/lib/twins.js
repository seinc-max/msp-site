'use strict';
/* Markdown twins (card kOjuZfie). Built from the finished page HTML, never hand-written.
   A twin is the page's <main> content as plain Markdown. Nav, footer, consent banner, forms,
   scripts and styling are dropped. Twins are noindexed (see _headers) and are not in the sitemap. */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');

const DROP = ['script', 'style', 'noscript', 'svg', 'form', 'button', 'select', 'textarea', 'template', 'iframe', 'canvas', 'audio', 'video', 'nav', 'header', 'footer', 'dialog'];

function decode(s) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…', times: '×', middot: '·', check: '✓', rarr: '→', larr: '←', copy: '©', trade: '™' };
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return isFinite(n) ? String.fromCodePoint(n) : m; }
    return Object.prototype.hasOwnProperty.call(named, e.toLowerCase()) ? named[e.toLowerCase()] : m;
  });
}

function mainOf(html) {
  const a = html.search(/<main[\s>]/); if (a < 0) return '';
  const b = html.lastIndexOf('</main>'); return html.slice(a, b < 0 ? html.length : b);
}

function stripBlocks(h) {
  DROP.forEach((t) => {
    const re = new RegExp('<' + t + '(?:\\s[^>]*)?>[\\s\\S]*?</' + t + '>', 'gi');
    let prev; do { prev = h; h = h.replace(re, ''); } while (h !== prev);
  });
  h = h.replace(/<!--[\s\S]*?-->/g, '');
  h = h.replace(/<(input|img|link|meta|source)\b[^>]*>/gi, '');
  /* hidden pieces (aria-hidden decorations, hidden attribute) */
  h = h.replace(/<([a-z0-9]+)\b[^>]*\shidden(?:=""|(?=[\s>]))[^>]*>[\s\S]*?<\/\1>/gi, '');
  return h;
}

function inline(h) {
  h = h.replace(/<\/(b|strong|small|time|span|label)>(?=[A-Za-z0-9$])/gi, '</$1> ').replace(/<\/(span|label|abbr)>(?=<(span|label|abbr)\b)/gi, '</$1> ');
  h = h.replace(/<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (m, href, t) => {
    const text = inline(t).trim(); if (!text) return '';
    if (/^(#|javascript:)/i.test(href)) return text;
    return '[' + text + '](' + href.replace(/\s/g, '%20') + ')';
  });
  h = h.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (m, t, x) => { const y = x.trim(); return y ? '**' + y + '**' : ''; });
  h = h.replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (m, t, x) => { const y = x.trim(); return y ? '*' + y + '*' : ''; });
  h = h.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, '`$1`');
  h = h.replace(/<br\s*\/?>/gi, '  \n');
  return h.replace(/<[^>]+>/g, '');
}

function clean(t) { return decode(t).replace(/[ \t\f\v ]+/g, ' ').replace(/ *\n */g, '\n').trim(); }

function table(h) {
  const rows = [...h.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1].matchAll(/<(td|th)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((c) => clean(inline(c[2])).replace(/\n+/g, ' ').replace(/\|/g, '\\|')));
  if (!rows.length) return '';
  const w = Math.max(...rows.map((r) => r.length));
  const pad = (r) => r.concat(Array(w - r.length).fill(''));
  const out = ['| ' + pad(rows[0]).join(' | ') + ' |', '| ' + Array(w).fill('---').join(' | ') + ' |'];
  rows.slice(1).forEach((r) => out.push('| ' + pad(r).join(' | ') + ' |'));
  return '\n\n' + out.join('\n') + '\n\n';
}

function blocks(h) {
  h = h.replace(/<table\b[^>]*>([\s\S]*?)<\/table>/gi, (m) => table(m));
  h = h.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (m, n, t) => { const x = clean(inline(t)).replace(/\n+/g, ' '); return x ? '\n\n' + '#'.repeat(+n) + ' ' + x + '\n\n' : ''; });
  h = h.replace(/<summary\b[^>]*>([\s\S]*?)<\/summary>/gi, (m, t) => { const x = clean(inline(t)).replace(/\n+/g, ' '); return x ? '\n\n### ' + x + '\n\n' : ''; });
  h = h.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (m, t) => { const x = clean(inline(t.replace(/<\/?(ul|ol)\b[^>]*>/gi, '\n'))).replace(/\n+/g, ' '); return x ? '\n- ' + x : ''; });
  h = h.replace(/<\/?(ul|ol)\b[^>]*>/gi, '\n\n');
  h = h.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (m, t) => '\n\n> ' + clean(inline(t)).replace(/\n+/g, ' ') + '\n\n');
  h = h.replace(/<\/(p|div|section|article|details|figure|figcaption|dd|dt|dl|aside|address|pre|main)>/gi, '\n\n');
  h = h.replace(/<(p|div|section|article|details|figure|figcaption|dd|dt|dl|aside|address|pre|main)\b[^>]*>/gi, '\n\n');
  h = inline(h);
  return decode(h).replace(/[ \t\f\v ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function get(html, re) { const m = html.match(re); return m ? decode(m[1]).trim() : ''; }

/* One twin from one built page. Returns the Markdown text. */
function twin(html) {
  const title = get(html, /<title>([\s\S]*?)<\/title>/i);
  const desc = get(html, /<meta\s+name="description"\s+content="([^"]*)"/i);
  const canon = get(html, /<link\s+rel="canonical"\s+href="([^"]*)"/i);
  const body = blocks(stripBlocks(mainOf(html)));
  const head = ['<!-- Markdown copy of ' + canon + '. Built from the page HTML. Do not edit; do not index. -->', 'title: ' + title, 'description: ' + desc, 'canonical: ' + canon, ''].join('\n');
  return head + '\n' + body + '\n';
}

/* Page file (e.g. "free-tools/texting-rules.html") -> twin path ("free-tools/texting-rules.md"). */
function twinPath(rel) { return rel === 'index.html' ? 'index.md' : rel.replace(/\.html$/, '.md'); }

/* Indexable pages = the sitemap's URLs, mapped to built files. */
function indexablePages() {
  const xml = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  return [...xml.matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map((m) => {
    const p = m[1].replace(/\/$/, '');
    return p === '' ? 'index.html' : p.slice(1) + '.html';
  }).filter((rel) => fs.existsSync(path.join(ROOT, rel)));
}

module.exports = { twin, twinPath, indexablePages, mainOf, decode };
