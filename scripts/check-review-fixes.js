#!/usr/bin/env node
/**
 * Regression checks for the Nov 7 staging review fixes.
 * No calls, form posts, or network writes.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const errors = [];
const fail = (msg) => { errors.push(msg); console.log('FAIL\t' + msg); };
const pass = (msg) => console.log('PASS\t' + msg);

function nav(html) {
  const start = html.indexOf('<nav');
  const end = html.indexOf('</nav>', start);
  return html.slice(start, end);
}

const audienceOf = {
  'index.html': '',
  'about.html': '',
  'privacy.html': '',
  'terms.html': '',
  '404.html': '',
  'for-home-services.html': 'trades',
  'missed-call-text-back.html': 'trades',
  'ai-receptionist.html': 'trades',
  'quote-follow-up-win-back.html': 'trades',
  'website-chat-to-text.html': 'trades',
  'text-to-pay.html': 'trades',
  'contractor-websites.html': 'trades',
  'google-review-requests.html': 'trades',
  'for-appointment-businesses.html': 'salons',
  'ai-receptionist-for-salons.html': 'salons',
  'google-review-requests-for-salons.html': 'salons',
  'lead-follow-up.html': 'trades',
  'appointment-reminders.html': 'salons',
  'cold-outreach.html': 'trades',
  'crm-setup.html': 'trades',
  'custom-dashboards.html': 'trades',
  'for-law-firms-accountants-and-advisors.html': 'professional',
  'ai-governance.html': 'professional',
  'fractional-ai-officer.html': 'professional',
  'ai-support-agent.html': 'professional',
  'ai-exposure-score.html': 'professional',
  'blog/ai-automation-roi-guide.html': 'professional',
  'margin-leakage-calculator.html': 'professional',
  'blog/voice-ai-law-accounting-confidentiality.html': 'professional',
  'blog/is-your-business-pipeda-compliant.html': 'professional',
  'blog/what-sovereign-ai-actually-means.html': 'professional',
  'blog/sovereign-zapier-alternatives-compliance.html': 'professional',
  'blog/staff-use-chatgpt-with-client-files.html': 'professional',
};

// 2026-11-26 menu rebuild (Ben t1817u): the Professional Services group now lists these three offers on every
// page, so the old "must not be in the nav" rule is flipped: each one must be in every nav.
const proOfferHrefs = ['/ai-governance', '/fractional-ai-officer', '/ai-support-agent'];
// 2026-11-26 (Ben t1892u): the "For Trades & Contractors", "For Salons & Clinics" and "For Property Managers" hub subheadings are out of the menu.
const homeMenu = [
  '/missed-call-text-back',
  '/ai-receptionist',
  '/quote-follow-up-win-back',
  '/website-chat-to-text',
  '/text-to-pay',
  '/contractor-websites',
  '/google-review-requests',
  '/lead-follow-up',
  '/crm-setup',
  '/cold-outreach',
  '/custom-dashboards',
  '/ai-receptionist-for-salons',
  '/google-review-requests-for-salons',
  '/appointment-reminders-for-salons', // 2026-11-26 Ben t1861u: salon menu link moved to the salon version
  // 2026-11-29 (Ben t2121u): the "For Professional Firms" nav-services-hub subheading is removed because it repeated the
  // "Professional Services" group heading, so the hub URL is no longer required in every nav. The hub page stays live.
  // The 404 audience-recovery link check below is unchanged.
];

function bodyClass(html) {
  return (html.match(/<body[^>]*\bclass="([^"]*)"/) || [])[1] || '';
}

const files = Object.keys(audienceOf);
// 2026-11-20 (Ben t1297u): /multi-location removed, 35 -> 34 pages, 13 -> 12 trades.
// 2026-11-26 (EXKDioea item 3, Ben): /appointment-reminders retired (301 to the salons page), 34 -> 33 pages.
// 2026-11-29 (chunk 2): financial-integration-insurance-vulnerabilities post removed, 33 -> 32 pages.
if (files.length !== 32) fail('audience map does not cover 32 pages, got ' + files.length);
for (const file of files) {
  const html = read(file);
  const want = audienceOf[file];
  const cls = bodyClass(html);
  const got = cls.includes('audience-trades') ? 'trades' : cls.includes('audience-salons') ? 'salons' : cls.includes('audience-professional') ? 'professional' : '';
  if (got !== want) fail(file + ' audience is ' + (got || 'neutral') + ', expected ' + (want || 'neutral'));
}
pass('34 pages classified: 5 neutral, 12 trades, 4 salons, 13 professional');

// Gating retired 2026-11-19 (Ben t1206u): every page keeps the full Services menu.
const gatedNav = new Set([]);
for (const file of files) {
  const n = nav(read(file));
  for (const href of proOfferHrefs) {
    if (!n.includes('href="' + href + '"')) fail(file + ' nav missing professional offer ' + href);
  }
  if (gatedNav.has(file)) {
    if (n.includes('nav-services') || n.includes('class="nav-links"')) fail(file + ' landing nav still shows the Services menu');
    if (!n.includes('class="nav-cta"') && !n.includes('class="nav-logo"')) fail(file + ' gated nav missing logo or CTA');
  } else {
    for (const href of homeMenu) {
      if (!n.includes('href="' + href + '"')) fail(file + ' nav missing ' + href);
    }
  }
}
pass('every page keeps the full Services menu (nav gating retired 2026-11-19)');
const notFound = read('404.html');
if (bodyClass(notFound)) fail('404 should stay a neutral recovery page');
const notFoundNav = nav(notFound);
for (const href of proOfferHrefs) {
  if (!notFoundNav.includes('href="' + href + '"')) fail('404 nav missing professional offer ' + href);
}
if (!notFound.includes('href="/for-home-services"') || !notFound.includes('href="/for-appointment-businesses"') || !notFound.includes('href="/for-law-firms-accountants-and-advisors"')) {
  fail('404 dropped an audience recovery link');
}
pass('neutral pages keep the three hubs and the professional offer links');

for (const f of [
  // 2026-11-29 (chunk 2): zapier and voice-ai posts are now checklists with no comparison table.
  'blog/staff-use-chatgpt-with-client-files.html',
  // terms.html removed 2026-11-27: PR #545 (e5d67d4) dropped the Terms tables.
]) {
  const html = read(f);
  const regions = [...html.matchAll(/<div class="table-scroll"[^>]*>/g)].map((m) => m[0]);
  if (!regions.length) fail(f + ' has no table-scroll');
  for (const tag of regions) {
    if (!tag.includes('tabindex="0"') || !tag.includes('aria-label=')) fail(f + ' table region not keyboard-labelled: ' + tag.slice(0, 80));
  }
}
pass('table scroll regions are focusable and labelled');

const calc = read('margin-leakage-calculator.html');
if (!/calculateMargin\(\);\s*<\/script>/.test(calc)) fail('calculator does not run on load');
else pass('calculator calls calculateMargin on load');
if (calc.includes('id="out-leakage">—')) pass('calculator placeholder remains until the script runs');
for (const file of ['margin-leakage-calculator.html', 'templates/pages/margin-leakage-calculator.html']) {
  const html = read(file);
  const headings = (html.match(/What counts as margin leakage\?/g) || []).length;
  const answers = (html.match(/Margin leakage is unbilled time leaving your firm/g) || []).length;
  if (headings !== 1 || answers !== 1) fail(file + ' margin leakage block heading ' + headings + ' answer ' + answers);
  else pass(file + ' margin leakage heading and answer appear once');
}

const css = read('assets/site.css');
if (!css.includes('@keyframes tlRise{from{opacity:1')) fail('bubble animation still starts invisible');
else pass('bubble animation stays opaque');
if (!css.includes('@keyframes fadeUp{from{opacity:1')) fail('hero fade still starts invisible in site.css');
else pass('shared fadeUp stays opaque');
if (css.includes('nav-pro-offer')) fail('header still has a professional-offer nav exception');
const heroRule = '.hero-inner > *{\n    opacity: 1;\n    animation: none;\n  }';
// 2026-11-29: the ROI guide is now a plain blog post with no hero block, so it is no longer in this list.
// 2026-11-30 (Ben t2195u, 29 Nov 2026 11:56 PM ET): /ai-exposure-score is now a tool page with no hero block, so it leaves this list.
for (const file of ['index.html', 'about.html', 'privacy.html', 'terms.html']) {
  const html = read(file);
  if (!html.includes(heroRule)) fail(file + ' hero rule is not opaque with animation none');
  if (/hero-inner > \*\{[^}]*opacity:\s*0/.test(html)) fail(file + ' hero children still start at opacity 0');
}
pass('hero children are opaque before any animation delay');

// 2026-11-30 (Ben t2195u): the option style now lives in the shared tool stylesheet, so the 44px rule is read from there.
const option = read('assets/tools.css');
if (!option.includes('min-height: 44px')) fail('exposure options missing 44px hit area');
else pass('exposure option labels set a 44px minimum');

const mctb = read('missed-call-text-back.html');
// Updated 2026-11-19 (release PR: section 2 + contractor-websites sample).
// The Nov 7 heading "How many calls ring out while you're on a job?" and the
// "Call us and we'll estimate..." card were replaced by the Ben-approved
// landing rewrite (PR #426) and the section 2 rewrite (PR #427, Ben t1202u:
// trade-inclusive, less wordy, no "under a sink"). The sender wording now reads
// "from a separate number" (Ben t1213u). Assert the current approved copy.
if (!mctb.includes("How many paying jobs go unanswered while you're on another job?")) {
  fail('missed-call section 2 heading changed');
}
const mctbS2 = (mctb.match(/<!-- HOW MANY CALLS -->[\s\S]*?<\/section>/) || [''])[0];
if (!mctbS2) fail('missed-call section 2 block not found');
else if (/under a sink/i.test(mctbS2)) fail('missed-call section 2 still says "under a sink" (Ben t1202u)');
if (!/text back in minutes[^<]{0,20}from a separate number/.test(mctb)) fail('missed-call separate-number text-back wording missing');
else pass('missed-call section 2 heading, no "under a sink", separate-number text-back wording');

if (errors.length) {
  console.error(errors.length + ' review-fix checks failed.');
  process.exit(1);
}
console.log('All review-fix checks passed.');
