'use strict';
/* Per-page OG image guard (card sh02KfF4). Every free tool, hub and calculator service page needs its own
   1200x630 image from scripts/build-og-images.py, with alt text, and twitter:image set to the same file. */
const fs = require('fs'), path = require('path');
const HUBS = ['free-tools.html', 'for-home-services.html', 'for-appointment-businesses.html', 'for-law-firms-accountants-and-advisors.html', 'for-property-managers.html'];
const EXTRA = ['index.html', 'about.html', 'ai-governance.html', 'fractional-ai-officer.html', 'cold-outreach.html', 'privacy.html', 'terms.html'];
const meta = (h, attr, key) => { const m = h.match(new RegExp('<meta ' + attr + '="' + key + '" content="([^"]*)"')); return m ? m[1] : ''; };
function jpegSize(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  for (let i = 2; i < buf.length - 9;) {
    if (buf[i] !== 0xff) { i++; continue; }
    const mk = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (mk >= 0xc0 && mk <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mk)) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  return null;
}
module.exports = function checkOg(DIR, err, pages) {
  let n = 0;
  pages.forEach((rel) => {
    const html = fs.readFileSync(path.join(DIR, rel), 'utf8');
    const kind = rel.startsWith('free-tools/') || rel === 'ai-exposure-score.html' || rel === 'margin-leakage-calculator.html' || HUBS.includes(rel) || /class="tl-calc-section"/.test(html) || rel.startsWith('blog/') || rel === 'blog.html' || EXTRA.includes(rel);
    if (!kind) return;
    n++;
    const slug = rel.replace(/\.html$/, '').replace(/\//g, '-'), want = 'https://truelineit.com/assets/og/' + slug + '.jpg';
    if (meta(html, 'property', 'og:image') !== want) err(rel, 'og:image must be its own image ' + want);
    if (meta(html, 'name', 'twitter:image') !== want) err(rel, 'twitter:image must match og:image');
    if (!meta(html, 'property', 'og:image:alt')) err(rel, 'missing og:image:alt');
    if (!meta(html, 'name', 'twitter:image:alt')) err(rel, 'missing twitter:image:alt');
    if (meta(html, 'property', 'og:image:width') !== '1200' || meta(html, 'property', 'og:image:height') !== '630') err(rel, 'og:image width/height must be 1200 and 630');
    const file = path.join(DIR, 'assets', 'og', slug + '.jpg');
    if (!fs.existsSync(file)) { err(rel, 'image file missing: assets/og/' + slug + '.jpg (run python3 scripts/build-og-images.py)'); return; }
    const s = jpegSize(fs.readFileSync(file));
    if (!s || s.w !== 1200 || s.h !== 630) err(rel, 'assets/og/' + slug + '.jpg must be 1200x630 (is ' + (s ? s.w + 'x' + s.h : 'not a JPEG') + ')');
  });
  return n;
};
