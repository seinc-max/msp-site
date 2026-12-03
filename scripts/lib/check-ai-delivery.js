'use strict';
/* Blocking check for AI-crawler delivery (card kOjuZfie). Called by check-site-consistency.js.
   1. Every indexable page has a Markdown twin, a rel=alternate link to it, and an llms.txt line.
   2. Twins are noindex (_headers) and never in sitemap.xml.
   3. A twin must match its page: canonical, H1, H2 list, every price, every phone number,
      every FAQ answer and every date in the page text.
   4. Every JS-dependent page shows a real example result in the raw HTML. */
const fs = require('fs'), path = require('path');
const twins = require('./twins');

const rd = (p) => fs.readFileSync(p, 'utf8');
const squash = (s) => twins.decode(s).replace(/<[^>]+>/g, ' ').replace(/[*_`>#|\\]|\[|\]|\(\/[^)]*\)|\(https?:[^)]*\)|\(tel:[^)]*\)|\(mailto:[^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();

function visibleMain(html) {
  return twins.mainOf(html)
    .replace(/<(script|style|noscript|svg|form|button|select|textarea|template|nav|header|footer)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<([a-z0-9]+)\b[^>]*\shidden(?:=""|(?=[\s>]))[^>]*>[\s\S]*?<\/\1>/gi, ' ');
}
const heads = (txt, n) => [...txt.matchAll(new RegExp('<h' + n + '\\b[^>]*>([\\s\\S]*?)</h' + n + '>', 'gi'))].map((m) => squash(m[1])).filter(Boolean);
const tokens = (text, re) => (text.match(re) || []).map((t) => t.replace(/\s+/g, ' '));
const PRICE = /\$\s?\d[\d,]*(?:\.\d+)?/g, PHONE = /\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g;
const DATE = /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.? \d{1,2},? \d{4}\b|\b20\d{2}-\d{2}-\d{2}\b/g;

module.exports = function checkAiDelivery(DIR, err, shippedPages) {
  const sitemap = fs.existsSync(path.join(DIR, 'sitemap.xml')) ? rd(path.join(DIR, 'sitemap.xml')) : '';
  const headers = fs.existsSync(path.join(DIR, '_headers')) ? rd(path.join(DIR, '_headers')) : '';
  const llms = fs.existsSync(path.join(DIR, 'llms.txt')) ? rd(path.join(DIR, 'llms.txt')) : '';
  if (/\.md\b/.test(sitemap)) err('sitemap.xml', 'Markdown twins must not be listed in sitemap.xml');
  if (!/\/\*\.md\s*\n\s*X-Robots-Tag:\s*noindex/i.test(headers) || !/\/\*\/\*\.md\s*\n\s*X-Robots-Tag:\s*noindex/i.test(headers)) err('_headers', 'X-Robots-Tag: noindex is required for /*.md and /*/*.md');

  const pages = [...new Set(twins.indexablePages().filter((rel) => fs.existsSync(path.join(DIR, rel))))];
  let compared = 0;
  pages.forEach((rel) => {
    const html = rd(path.join(DIR, rel)), tw = twins.twinPath(rel), twFile = path.join(DIR, tw);
    const canon = (html.match(/<link rel="canonical" href="([^"]*)"/) || [, ''])[1];
    if (!html.includes('<link rel="alternate" type="text/markdown" href="/' + tw + '">')) err(rel, 'missing <link rel="alternate" type="text/markdown" href="/' + tw + '">');
    if (!llms.includes('https://truelineit.com/' + tw)) err(rel, 'llms.txt does not list the Markdown twin /' + tw);
    if (!fs.existsSync(twFile)) { err(rel, 'Markdown twin /' + tw + ' is missing'); return; }
    const md = rd(twFile);
    compared++;
    if (!md.includes('canonical: ' + canon + '\n')) err(tw, 'canonical differs from the page (' + canon + ')');
    [['title', /<title>([\s\S]*?)<\/title>/i], ['description', /<meta\s+name="description"\s+content="([^"]*)"/i]].forEach(([k, re]) => {
      const want = twins.decode((html.match(re) || [, ''])[1]).trim();
      if (!md.includes('\n' + k + ': ' + want + '\n')) err(tw, k + ' differs from the page');
    });
    const mainTxt = visibleMain(html);
    const h1 = heads(mainTxt, 1), h1md = (md.match(/^# (.+)$/gm) || []).map((x) => squash(x.slice(2)));
    if (JSON.stringify(h1) !== JSON.stringify(h1md)) err(tw, 'H1 differs from the page: page "' + h1.join(' / ') + '" vs twin "' + h1md.join(' / ') + '"');
    const h2 = heads(mainTxt, 2), h2md = (md.match(/^## (.+)$/gm) || []).map((x) => squash(x.slice(3)));
    if (JSON.stringify(h2) !== JSON.stringify(h2md)) err(tw, 'H2 list differs from the page (page ' + h2.length + ' headings, twin ' + h2md.length + ')');
    const body = md.slice(md.indexOf('\n\n', md.indexOf('canonical:')) + 2);
    const pageText = squash(mainTxt), twinText = squash(body);
    [['price', PRICE], ['phone number', PHONE], ['date', DATE]].forEach(([label, re]) => {
      const count = (txt) => { const m = new Map(); tokens(txt, re).forEach((t) => { const k = t.replace(/\s/g, ''); m.set(k, (m.get(k) || 0) + 1); }); return m; };
      const want = count(pageText), have = count(twinText);
      new Set([...want.keys(), ...have.keys()]).forEach((k) => {
        if ((want.get(k) || 0) !== (have.get(k) || 0)) err(tw, label + ' "' + k + '" appears ' + (want.get(k) || 0) + 'x on the page but ' + (have.get(k) || 0) + 'x in the twin');
      });
    });
    /* FAQ answers: every <details> answer on the page must appear in the twin. */
    [...mainTxt.matchAll(/<details\b[^>]*>([\s\S]*?)<\/details>/gi)].forEach((m) => {
      const ans = squash(m[1].replace(/<summary\b[\s\S]*?<\/summary>/i, ' '));
      if (ans && !twinText.includes(ans.slice(0, 160))) err(tw, 'an FAQ answer differs from the page: "' + ans.slice(0, 60) + '..."');
    });
    /* 4. JS-dependent page must show an example in raw HTML */
    const needsJs = /\/assets\/tools\.js|\/assets\/tool-shell\.js|\/js\/calculator\.js/.test(html);
    if (needsJs) {
      const calc = /class="tl-calc-section"/.test(html), staticEx = /data-static-example/.test(html);
      if (calc) {
        const out = (html.match(/data-out="main">([^<]*)</) || [, ''])[1];
        if (!/\d/.test(out)) err(rel, 'calculator result is empty without JavaScript (no static example)');
      } else if (!staticEx) err(rel, 'JavaScript-dependent page has no static example block (data-static-example) in its HTML');
    }
  });
  return compared;
};
