#!/usr/bin/env node
// Blocking five-pillar check for every standalone free-tool page (Ben t2221u, 2026-11-30).
// Run: npm run check:five-pillars        (blocking; exit 1 on any fail)
//      node scripts/check-five-pillars.js --all   (also prints the rest of the site as warnings, never fails)
// It reads the BUILT files (the same files build-pages.js writes) and first confirms they are not stale.
//
// New pages start from templates/tool-starter/_tool-template.html (not a live URL).
// Scope = the TOOLS set in scripts/build-pages.js (hub + every tool). A new tool must also be added to
// KEYWORDS below, to sitemap.xml (automatic after rebuild) and to llms.txt (by hand).
//
// SEO  one unique title <=60 chars, ending "| Trueline IT", with the primary keyword; unique meta <=160 with the keyword;
//      exactly one H1; absolute self canonical; index,follow; in sitemap.xml; JSON-LD parses; og/twitter match title+meta.
// AEO  (tools, not hub) a visible question H2 whose next <p> is 40-60 words; a visible FAQ whose questions match FAQPage
//      schema; >=3 answers in 40-60 words; at most ONE short (15-39 words) privacy/storage FAQ answer; no other short answers.
// GEO  URL in llms.txt; no province/city names in <main>; no USD/CAD/"Canadian dollars"/"US dollars" words in <main>.
// AIO  WebApplication + FAQPage + BreadcrumbList JSON-LD, all valid (hub: valid JSON-LD only).
// AIO  (AI-crawler delivery, card kOjuZfie, blocking) Markdown twin on disk + <link rel="alternate" type="text/markdown"> +
//      twin URL in llms.txt; every tool page (not the hub) shows a real example result in its raw HTML (data-static-example).
// SXO  no <form> in <main>; no "Book My AI Consultation" or meeting/Calendly/HubSpot-meetings URL in <main>;
//      "How to use the result" and "Worked example" headings; every <img> in <main> has non-empty alt.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = 'https://truelineit.com';
const SRC = fs.readFileSync(path.join(__dirname, 'build-pages.js'), 'utf8');
const TOOLS = [...SRC.match(/const TOOLS = new Set\(\[([\s\S]*?)\]\);/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

// Primary keyword per page (the keyword already in the title today). Match ignores case, hyphens and punctuation.
const KEYWORDS = {
  'free-tools.html': 'free tools',
  'ai-exposure-score.html': 'ai exposure score',
  'margin-leakage-calculator.html': 'margin leakage calculator',
  'free-tools/estimate-checklist.html': 'job estimate',
  'free-tools/lead-path-map.html': 'lead path map',
  'free-tools/appointment-reminder-checker.html': 'appointment reminder',
  'free-tools/google-review-card.html': 'google review card',
  'free-tools/voicemail-greeting.html': 'voicemail greeting',
  'free-tools/markup-vs-margin.html': 'markup vs margin',
  'free-tools/cancellation-policy.html': 'cancellation policy',
  'free-tools/intake-consent-forms.html': 'photo release form',
  'free-tools/ai-use-policy.html': 'ai use policy',
  'free-tools/quote-follow-up-messages.html': 'quote follow up',
  'free-tools/texting-rules.html': 'texting rules',
  'free-tools/casl-compliance-checker.html': 'casl compliance',
  'free-tools/invoice-template.html': 'invoice template',
  'free-tools/work-order-template.html': 'work order template',
  'free-tools/receipt-generator.html': 'receipt generator',
  'free-tools/proposal-template.html': 'proposal template',
};
const HUB = 'free-tools.html';
const PILLARS = ['SEO', 'AEO', 'GEO', 'AIO', 'SXO'];
const PLACES = /\b(Ontario|Toronto|Guelph|Burlington|Hamilton|Mississauga|Oakville|Brampton|Ottawa|Vancouver|Calgary|Alberta|Quebec|Manitoba|British Columbia)\b/;
const CURRENCY = /\b(USD|CAD)\b|Canadian dollars|US dollars|U\.S\. dollars/i;
const MEETING = /calendly\.com|meetings\.hubspot\.com|hubspot\.com\/meetings|Book My AI Consultation/i;
const PRIVACY = /\b(saved|save|stored|store|sent|send|upload|uploaded|privacy|private|leave(s)? (your|this) (browser|device)|stays? (on|in) your)\b/i;

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const ent = (s) => s.replace(/&rsquo;|&lsquo;/g, "'").replace(/&ldquo;|&rdquo;/g, '"').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&mdash;/g, '-').replace(/&ndash;/g, '-').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&[a-z]+;/g, ' ');
const text = (h) => ent(h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const words = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0);
const norm = (s) => ent(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const straight = (s) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
const attr = (html, re) => { const m = html.match(re); return m ? ent(m[1]) : ''; };

function checkPage(rel, ctx) {
  const html = read(rel);
  const fails = [];
  const fail = (p, msg) => fails.push({ p, msg });
  const isHub = rel === HUB;
  const url = ORIGIN + '/' + (isHub ? 'free-tools' : rel.replace(/\.html$/, ''));
  const head = html.slice(0, html.indexOf('</head>'));
  const mainM = html.match(/<main[\s\S]*?<\/main>/);
  const main = mainM ? mainM[0] : '';
  const kw = KEYWORDS[rel];
  if (!kw) fail('SEO', 'no primary keyword registered in scripts/check-five-pillars.js KEYWORDS');
  if (!main) fail('SXO', 'no <main>');

  if (/\[\[[A-Za-z][^\]\[]*\]\]/.test(head + main.replace(/<script[\s\S]*?<\/script>/g, ''))) fail('SEO', 'unfilled [[placeholder]] from templates/tool-starter/_tool-template.html');
  // SEO
  const title = attr(head, /<title>([^<]*)<\/title>/);
  const meta = attr(head, /<meta name="description" content="([^"]*)"/);
  if (!title) fail('SEO', 'no <title>');
  else {
    if (title.length > 60) fail('SEO', `title ${title.length} chars (max 60)`);
    if (!/ \| Trueline IT$/.test(title)) fail('SEO', 'title must end " | Trueline IT"');
    if (kw && !norm(title).includes(kw)) fail('SEO', `title missing keyword "${kw}"`);
    if (ctx.titles[title]) fail('SEO', `title duplicates ${ctx.titles[title]}`); else ctx.titles[title] = rel;
  }
  if (!meta) fail('SEO', 'no meta description');
  else {
    if (meta.length > 160) fail('SEO', `meta ${meta.length} chars (max 160)`);
    if (kw && !norm(meta).includes(kw)) fail('SEO', `meta missing keyword "${kw}"`);
    if (ctx.metas[meta]) fail('SEO', `meta duplicates ${ctx.metas[meta]}`); else ctx.metas[meta] = rel;
  }
  const h1s = (main.match(/<h1[\s>]/g) || []).length;
  if (h1s !== 1) fail('SEO', `${h1s} H1s (need exactly 1)`);
  const canon = attr(head, /<link rel="canonical" href="([^"]*)"/);
  if (canon !== url) fail('SEO', `canonical is "${canon}" (need ${url})`);
  const robots = attr(head, /<meta name="robots" content="([^"]*)"/);
  if (/noindex|nofollow/i.test(robots)) fail('SEO', 'robots noindexes the page');
  if (!ctx.sitemap.includes('<loc>' + url + '</loc>')) fail('SEO', 'not in sitemap.xml (rebuild: node scripts/build-dist.js or the sitemap step)');
  for (const [k, p] of [['og:title', title], ['twitter:title', title], ['og:description', meta], ['twitter:description', meta]]) {
    const v = attr(head, new RegExp('<meta (?:property|name)="' + k + '" content="([^"]*)"'));
    if (v !== p) fail('SEO', `${k} does not match the ${k.endsWith('title') ? 'title' : 'meta description'}`);
  }
  const ld = [];
  for (const m of head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { const o = JSON.parse(m[1]); if (Array.isArray(o['@graph'])) ld.push(...o['@graph']); else ld.push(o); } catch (e) { fail('SEO', 'JSON-LD does not parse: ' + e.message.slice(0, 60)); }
  }
  if (!ld.length) fail('SEO', 'no JSON-LD');

  // AIO
  const types = ld.map((o) => o['@type']);
  const faqLd = ld.find((o) => o['@type'] === 'FAQPage');
  if (!isHub) {
    if (!types.some((t) => t === 'WebApplication' || t === 'SoftwareApplication')) fail('AIO', 'no WebApplication/SoftwareApplication JSON-LD');
    if (!faqLd) fail('AIO', 'no FAQPage JSON-LD');
    if (!types.includes('BreadcrumbList')) fail('AIO', 'no BreadcrumbList JSON-LD');
    const app = ld.find((o) => /Application/.test(o['@type'] || ''));
    if (app && (!app.name || !app.url || !app.description)) fail('AIO', 'application JSON-LD needs name, url, description');
  }

  // AEO
  if (!isHub) {
    const bad = [];
    const qh = [...main.matchAll(/<h2[^>]*>([^<]*\?)\s*<\/h2>\s*<p[^>]*>([\s\S]*?)<\/p>/g)];
    const qBand = qh.filter((m) => { const n = words(text(m[2])); return n >= 40 && n <= 60; });
    if (!qBand.length) fail('AEO', 'no visible question H2 followed by a 40-60 word <p>');
    const faqStart = main.search(/<h2[^>]*>\s*Common questions\s*<\/h2>/i);
    const faqHtml = faqStart < 0 ? '' : main.slice(faqStart).split(/<h2[^>]*>/).slice(0, 2).join('<h2>');
    const faq = [...faqHtml.matchAll(/<details[^>]*><summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>\s*<\/details>/g)].map((m) => ({ q: straight(text(m[1])), a: text(m[2]) }));
    if (!faq.length) fail('AEO', 'no visible FAQ (<details><summary>)');
    const schemaQs = faqLd ? faqLd.mainEntity.map((e) => ({ q: straight(ent(e.name)).trim(), a: ent(e.acceptedAnswer.text).replace(/\s+/g, ' ').trim() })) : [];
    if (faqLd) {
      const vis = faq.map((f) => f.q), sch = schemaQs.map((f) => f.q);
      // The question-H2 may also be in the schema (and is not repeated in <details>); every <details> must be in schema.
      const missing = vis.filter((q) => !sch.includes(q));
      if (missing.length) fail('AEO', `FAQ question(s) not in FAQPage schema: ${missing.join(' | ').slice(0, 90)}`);
      const extra = sch.filter((q) => !vis.includes(q) && !qh.some((m) => straight(text(m[1])) === q));
      if (extra.length) fail('AEO', `schema question(s) not visible: ${extra.join(' | ').slice(0, 90)}`);
    }
    const answers = faq.map((f) => ({ q: f.q, n: words(f.a) }));
    const band = answers.concat(qh.map((m) => ({ n: words(text(m[2])) }))).filter((a) => a.n >= 40 && a.n <= 60);
    if (band.length < 3) fail('AEO', `only ${band.length} answer(s) in the 40-60 word band (need 3)`);
    const off = answers.filter((a) => a.n < 40 || a.n > 60);
    const shortOk = off.filter((a) => a.n >= 15 && a.n < 40 && PRIVACY.test(a.q));
    for (const a of off) {
      if (shortOk.length === 1 && a === shortOk[0]) continue;
      bad.push(`"${a.q.slice(0, 40)}" ${a.n}w`);
    }
    if (shortOk.length > 1) fail('AEO', `${shortOk.length} short privacy answers (max 1)`);
    if (bad.length) fail('AEO', `answers outside 40-60 words: ${bad.join('; ')}`);
  }

  // GEO
  if (!ctx.llms.includes(url)) fail('GEO', 'URL missing from llms.txt');
  const mainText = text(main);
  const place = mainText.match(PLACES);
  if (place) fail('GEO', `place name in main copy: ${place[0]}`);
  const cur = mainText.match(CURRENCY);
  if (cur) fail('GEO', `currency word in main copy: ${cur[0]}`);

  // AIO: AI-crawler delivery (card kOjuZfie)
  const twinRel = rel.replace(/\.html$/, '.md');
  if (!fs.existsSync(path.join(ROOT, twinRel))) fail('AIO', `Markdown twin missing: ${twinRel} (run node scripts/build-pages.js)`);
  if (!head.includes(`<link rel="alternate" type="text/markdown" href="/${twinRel}">`)) fail('AIO', `no <link rel="alternate" type="text/markdown" href="/${twinRel}"> in <head>`);
  if (!ctx.llms.includes(`${ORIGIN}/${twinRel}`)) fail('AIO', `twin ${ORIGIN}/${twinRel} missing from llms.txt`);
  if (!isHub && !/data-static-example/.test(html)) fail('AIO', 'no static example result in the raw HTML (data-static-example). TL.mount tools get one at build; other tools need scripts/build-static-examples.py');

  // SXO
  if (/<form[\s>]/i.test(main)) fail('SXO', '<form> inside <main>');
  if (MEETING.test(main)) fail('SXO', 'consultation/meeting link or button in <main>');
  if (!isHub) {
    if (!/<h2[^>]*>\s*How to use the result\s*<\/h2>/i.test(main)) fail('SXO', 'no "How to use the result" heading');
    if (!/<h2[^>]*>\s*Worked example\s*<\/h2>/i.test(main)) fail('SXO', 'no "Worked example" heading');
  }
  for (const m of main.matchAll(/<img\b[^>]*>/gi)) if (!/\balt="[^"]+"/.test(m[0])) fail('SXO', 'image without alt in main');

  const info = [];
  const pct = mainText.match(/\d+(\.\d+)?\s?%/g);
  if (pct) info.push(`static copy has % figures (${[...new Set(pct)].slice(0, 6).join(', ')}): confirm each is sourced or labelled made-up`);
  return { rel, url, fails, info, title: title.length, meta: meta.length };
}

function main() {
  const all = process.argv.includes('--all');
  // 1. built files must match templates
  try { execFileSync('node', [path.join(__dirname, 'build-pages.js'), '--check'], { cwd: ROOT, stdio: 'pipe' }); }
  catch (e) { console.error('FAIL: built pages are stale. Run: npm run build:html\n' + String(e.stderr || e.stdout).slice(0, 400)); process.exit(1); }
  const ctx = { titles: {}, metas: {}, sitemap: read('sitemap.xml'), llms: read('llms.txt') };
  let scope = TOOLS.slice();
  const results = scope.map((rel) => checkPage(rel, ctx));
  let failed = 0;
  const rows = results.map((r) => {
    const bad = new Set(r.fails.map((f) => f.p));
    return { r, cells: PILLARS.map((p) => (p === 'AEO' && r.rel === HUB ? 'n/a ' : bad.has(p) ? 'FAIL' : 'PASS')) };
  });
  console.log('Five-pillar check (blocking scope: ' + scope.length + ' free-tool pages)\n');
  console.log('Page'.padEnd(46) + PILLARS.map((p) => p.padEnd(6)).join('') + 'Title Meta');
  for (const { r, cells } of rows) {
    console.log(('/' + r.url.slice(ORIGIN.length + 1)).padEnd(46) + cells.map((c) => c.padEnd(6)).join('') + String(r.title).padEnd(6) + r.meta);
  }
  for (const { r } of rows) {
    if (r.fails.length) { failed++; console.log('\n' + r.rel); for (const f of r.fails) console.log('  FAIL ' + f.p + ': ' + f.msg); }
    for (const i of r.info) console.log('  note: ' + r.rel + ': ' + i);
  }
  if (all) {
    console.log('\n--all (warnings only, never blocks): other pages');
    const skip = new Set(scope.concat(['404.html', 'thank-you.html']));
    const walk = (d, o = []) => { for (const n of fs.readdirSync(d)) { if (['node_modules', 'templates', 'scripts', 'dist', 'docs', 'src', 'assets', 'functions', 'js'].includes(n) || n.startsWith('.')) continue; const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p, o); else if (n.endsWith('.html')) o.push(path.relative(ROOT, p).split(path.sep).join('/')); } return o; };
    for (const rel of walk(ROOT).filter((f) => !skip.has(f)).sort()) {
      const c = { titles: {}, metas: {}, sitemap: ctx.sitemap, llms: ctx.llms };
      const r = checkPage(rel, c).fails.filter((f) => f.p !== 'SEO' || !/keyword/.test(f.msg));
      if (r.length) console.log('  warn ' + rel + ': ' + [...new Set(r.map((f) => f.p))].join('/'));
    }
  }
  if (failed) { console.error('\nFIVE-PILLAR CHECK FAILED on ' + failed + ' page(s). Nothing merges to main with a fail.'); process.exit(1); }
  console.log('\nFIVE-PILLAR CHECK PASSED on all ' + scope.length + ' pages.');
}
main();
