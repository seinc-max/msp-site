#!/usr/bin/env node
// Ben 2026-11-26 12:20 PM ET (t1870u): AI Sales Agent pages removed from the lists in this file.
/**
 * Build flat HTML from templates/pages + partials.
 *
 * Edit the header in templates/partials/header.html.
 * The {{cta}} slot is call or consultation, taken from that page's original nav button.
 * Edit the footer in templates/partials/footer.html.
 * Edit a call bar in templates/partials/sticky-call.html or sticky-consultation.html.
 * Landing look (button, H1, column, cards) lives in assets/landing.css.
 * A new landing sets body class landing-call or landing-form, plus
 * landing-home, landing-hub, or landing-offer, and links landing.css
 * after site.css. Do not paste those rules into the page style block.
 * Edit the phone conversation and About / Terms / Privacy look in assets/site.css.
 * Edit About, Terms or Privacy copy in templates/pages/<file>.html, then rebuild.
 * Page <head> blocks are copied through unchanged.
 *
 *   node scripts/build-pages.js           write HTML next to the site root
 *   node scripts/build-pages.js --check   fail if committed HTML is stale
 *
 * Cloudflare Pages should keep serving the committed HTML. No build command change.
 *
 * Stylesheet links to /assets/site.css and /assets/landing.css get ?v=<content hash>
 * at build time, so a CSS change gives returning visitors a new URL. Templates link
 * the bare path. After any CSS edit, rerun this script; --check fails until you do.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const PAGE_ROOT = path.join(ROOT, 'templates', 'pages');
const PARTIALS = path.join(ROOT, 'templates', 'partials');
const SHELLS = path.join(ROOT, 'templates', 'shells');

const VERSIONED_CSS = ['site.css', 'landing.css', 'tools.css'];
const CSS_VERSIONS = Object.fromEntries(VERSIONED_CSS.map((name) => [
  name,
  crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'assets', name))).digest('hex').slice(0, 10),
]));

const VERSIONED_JS = ['tools.js', 'qrcode.js', 'tool-shell.js'];
const JS_VERSIONS = Object.fromEntries(VERSIONED_JS.map((name) => [
  name,
  crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'assets', name))).digest('hex').slice(0, 10),
]));

function stampAssets(html) {
  return html
    .replace(/(href="\/assets\/(site\.css|landing\.css|tools\.css))(\?v=[^"]*)?"/g,
      (match, prefix, name) => prefix + '?v=' + CSS_VERSIONS[name] + '"')
    .replace(/(src="\/assets\/(tools\.js|qrcode\.js|tool-shell\.js))(\?v=[^"]*)?"/g,
      (match, prefix, name) => prefix + '?v=' + JS_VERSIONS[name] + '"');
}

const LANDING = new Set([
  'index.html',
  'missed-call-text-back.html',
  'ai-receptionist.html',
  'ai-receptionist-for-salons.html',
  'google-review-requests.html',
  'google-review-requests-for-salons.html',
  'quote-follow-up-win-back.html',
  'website-chat-to-text.html',
  'text-to-pay.html',
  'contractor-websites.html',
  'for-home-services.html',
  'for-appointment-businesses.html',
  'for-law-firms-accountants-and-advisors.html',
  'ai-governance.html',
  'fractional-ai-officer.html',
  'ai-support-agent.html',
  'lead-follow-up.html',
  'appointment-reminders.html',
  'crm-setup.html',
  'custom-dashboards.html',
  'speed-to-lead.html',
  'overdue-invoice-reminders.html',
  'ai-estimate-drafts.html',
  'job-scheduling-dispatch.html',
  'google-business-profile-optimization.html',
  'google-business-profile-for-professionals.html',
  'document-automation.html',
  'inbox-management.html',
  // Ben 2026-12-29 ("3. Build it"): CASL consent clean-up test page, staging first.
  'casl-consent-cleanup.html',
  // 2026-11-26 salon versions (Ben t1834u)
  'website-chat-for-salons.html',
  'lead-follow-up-for-salons.html',
  // 2026-11-26 salon versions (Ben t1835u)
  'speed-to-lead-for-salons.html',
  'google-business-profile-for-salons.html',
  // 2026-11-26 salon version of Appointment Reminders (Ben t1861u)
  'appointment-reminders-for-salons.html',
  // 2026-11-26 Property Managers group (Ben t1825u)
  'for-property-managers.html',
  'ai-contract-review-for-property-managers.html',
  'accounts-payable-automation-for-property-managers.html',
  'job-scheduling-dispatch-for-property-managers.html',
  'ai-concierge-for-property-managers.html',
  'google-business-profile-for-property-managers.html',
  'speed-to-lead-for-property-managers.html',
  'appointment-reminders-for-property-managers.html',
]);
// Ben t2195u 2026-11-29 11:56 PM ET: every free-tool page (hub, tools) uses one tool layout (assets/tools.css) and has no sticky CTA bar.
// New tool? Start from templates/tool-starter/_tool-template.html (five-pillar defaults), add it here, add its keyword to
// scripts/check-five-pillars.js, add it to llms.txt and sitemap.xml. `npm run check:five-pillars` blocks the merge on any fail.
const TOOLS = new Set([
  'free-tools.html',
  'ai-exposure-score.html',
  'margin-leakage-calculator.html',
  'free-tools/estimate-checklist.html',
  'free-tools/lead-path-map.html',
  'free-tools/appointment-reminder-checker.html',
  // Ben t2216u 2026-11-30: eight more free tools on the shared engine (assets/tools.js).
  'free-tools/google-review-card.html',
  'free-tools/voicemail-greeting.html',
  'free-tools/markup-vs-margin.html',
  'free-tools/cancellation-policy.html',
  'free-tools/intake-consent-forms.html',
  'free-tools/ai-use-policy.html',
  'free-tools/quote-follow-up-messages.html',
  'free-tools/texting-rules.html',
  // Ben 2026-12-28: free CASL compliance checker for email senders.
  'free-tools/casl-compliance-checker.html',
  // Ben t2319u/t2321u 1 Dec 2026: document builders that make a finished PDF (assets/doc-builder.js).
  'free-tools/invoice-template.html',
  'free-tools/work-order-template.html',
  'free-tools/receipt-generator.html',
  'free-tools/proposal-template.html',
]);
// Pages that carry no sticky call bar even though they are not tools.
const NO_STICKY = new Set(['cold-outreach.html']);
const INFO = new Set(['about.html', 'terms.html', 'privacy.html']);
const PAGE = new Set([
  '404.html',
  'thank-you.html',
  // 2026-11-30: Cold Email Outreach is on hold; short notice page, no sticky call bar
  'cold-outreach.html',
]);

const CALL = '<a href="tel:+16473605774" class="btn-primary" onclick="window.dataLayer=window.dataLayer||[];window.dataLayer.push({event:\'click_to_call\'});">Call (647) 360-5774</a>';

const HEADER_CTAS = {
  call: '<a href="tel:+16473605774" class="nav-cta" aria-label="Call (647) 360-5774" onclick="window.dataLayer=window.dataLayer||[];window.dataLayer.push({event:\'click_to_call\'});">Call (647) 360-5774</a>',
  consultation: '<a href="/fractional-ai-officer#discovery-form" class="nav-cta gov-form-cta" onclick="window.dataLayer=window.dataLayer||[];window.dataLayer.push({event:\'form_cta_click\'});"><span class="cta-full">Book My AI Consultation</span><span class="cta-short">Book Now</span></a>',
  consultationPage: '<a href="#discovery-form" class="nav-cta gov-form-cta" onclick="window.dataLayer=window.dataLayer||[];window.dataLayer.push({event:\'form_cta_click\'});"><span class="cta-full">Book My AI Consultation</span><span class="cta-short">Book Now</span></a>',
};

function headerVariant(source, rel) {
  const navAt = source.indexOf('<nav');
  const navEnd = source.indexOf('</nav>', navAt);
  if (navAt < 0 || navEnd < 0) throw new Error(rel + ' is missing a nav');
  const nav = source.slice(navAt, navEnd);
  const found = Object.keys(HEADER_CTAS).filter((name) => nav.includes(HEADER_CTAS[name]));
  if (found.length !== 1) {
    throw new Error(rel + ' header CTA must be exactly one of ' + Object.keys(HEADER_CTAS).join(', '));
  }
  return found[0];
}

function headerPartial(variant) {
  const raw = partial('header.html');
  if ((raw.match(/\{\{cta\}\}/g) || []).length !== 1) {
    throw new Error('templates/partials/header.html must contain one {{cta}} slot');
  }
  return raw.replace('{{cta}}', () => HEADER_CTAS[variant]);
}

// Every page keeps the full home menu (Ben 2026-11-19, t1206u: "Many pages are missing a menu").
// The Nov 15 logo + CTA gating is retired. Keep this set empty; check-site-consistency.js fails the build otherwise.
const GATED_NAV = new Set([]);

// Salon pages (rel ends in -for-salons.html) do not list Missed-Call Text-Back under Trades & Contractors.
// Every other page keeps it. (Ben's audit L12, 2026-11-30)
const SALON_PAGE = /-for-salons\.html$/;
const SALON_NAV_DROP = '\n          <a class="nav-services-sub" href="/missed-call-text-back">Missed-Call Text-Back</a>';

function filterNav(header, rel) {
  if (SALON_PAGE.test(rel)) {
    if (!header.includes(SALON_NAV_DROP)) throw new Error('Salon nav link to drop not found on ' + rel);
    header = header.replace(SALON_NAV_DROP, '');
  }
  // Retired 2026-11-19: no page is gated; every page keeps the full Services menu.
  if (!GATED_NAV.has(rel)) return header;
  header = header.replace('<nav class="tl-nav"', '<nav class="tl-nav tl-nav-gated"');
  const stripped = header.replace(/\n  <div class="nav-links">[\s\S]*?\n  <\/div>\n/, '\n');
  if (stripped === header) throw new Error('filterNav could not strip Services menu on ' + rel);
  return stripped;
}

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

function partial(name) {
  return read(path.join(PARTIALS, name)).replace(/\s+$/, '');
}

function shell(name) {
  return read(path.join(SHELLS, name + '.html'))
    .split('\n')
    .filter((line) => !line.startsWith('<!-- shell:'))
    .join('\n')
    .trim();
}

function walkPages(dir, acc = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkPages(p, acc);
    else if (ent.name.endsWith('.html')) acc.push(p);
  }
  return acc;
}

function templateFor(rel) {
  if (rel.startsWith('blog/') || rel === 'blog.html') return 'blog';
  if (LANDING.has(rel)) return 'landing';
  if (INFO.has(rel)) return 'info';
  if (PAGE.has(rel) || TOOLS.has(rel)) return 'page';
  throw new Error('No template for ' + rel);
}

function elementEnd(html, start, tag) {
  const lower = html.toLowerCase();
  const open = '<' + tag.toLowerCase();
  const close = '</' + tag.toLowerCase() + '>';
  let i = html.indexOf('>', start) + 1;
  let depth = 1;
  while (depth > 0 && i < html.length) {
    const nextClose = lower.indexOf(close, i);
    if (nextClose < 0) throw new Error('Unclosed <' + tag + '>');
    let realOpen = -1;
    let scan = lower.indexOf(open, i);
    while (scan >= 0 && scan < nextClose) {
      const after = lower[scan + open.length] || '';
      if (!/[a-z0-9]/.test(after)) {
        realOpen = scan;
        break;
      }
      scan = lower.indexOf(open, scan + open.length);
    }
    if (realOpen >= 0) {
      depth += 1;
      i = html.indexOf('>', realOpen) + 1;
    } else {
      depth -= 1;
      i = nextClose + close.length;
    }
  }
  if (depth !== 0) throw new Error('Unclosed <' + tag + '>');
  return i;
}

function replaceElement(html, tag, replacement, which) {
  const re = new RegExp('<' + tag + '\\b', 'gi');
  const starts = [];
  let m;
  while ((m = re.exec(html))) starts.push(m.index);
  if (!starts.length) throw new Error('Missing <' + tag + '>');
  const start = which === 'last' ? starts[starts.length - 1] : starts[0];
  const end = elementEnd(html, start, tag);
  return html.slice(0, start) + replacement + html.slice(end);
}

function splitPage(html, noSticky) {
  const bodyAt = html.indexOf('<body');
  if (bodyAt < 0) throw new Error('Missing body');
  const bodyOpenEnd = html.indexOf('>', bodyAt) + 1;
  const navAt = html.indexOf('<nav', bodyOpenEnd);
  const navEnd = elementEnd(html, navAt, 'nav');
  const footerAt = html.indexOf('<footer', navEnd);
  const footerEnd = elementEnd(html, footerAt, 'footer');
  const between = html.slice(navEnd, footerAt);
  const stickyMatch = between.match(/<(div|aside) class="sticky-mobile-cta\b/);
  if (!stickyMatch && noSticky) {
    return { head: html.slice(0, bodyAt), bodyOpen: html.slice(bodyAt, bodyOpenEnd), preamble: html.slice(bodyOpenEnd, navAt), beforeSticky: between, afterSticky: '', stickyKind: 'none', trail: html.slice(footerEnd) };
  }
  if (!stickyMatch) throw new Error('Missing sticky call bar');
  const stickyAt = stickyMatch.index;
  const stickyEnd = elementEnd(between, stickyAt, stickyMatch[1]);
  return {
    head: html.slice(0, bodyAt),
    bodyOpen: html.slice(bodyAt, bodyOpenEnd),
    preamble: html.slice(bodyOpenEnd, navAt),
    beforeSticky: between.slice(0, stickyAt),
    afterSticky: between.slice(stickyEnd),
    stickyKind: between.slice(stickyAt, stickyEnd).includes('sticky-consultation') ? 'consultation' : 'call',
    trail: html.slice(footerEnd),
  };
}

function renderConvo({ name, sub, avatar, wide, messages }) {
  const who = name
    ? `<div class="tl-convo-header"><div class="tl-convo-avatar" aria-hidden="true">${avatar || 'T'}</div><div><div class="tl-convo-name">${name}</div>${sub ? `<div class="tl-convo-sub">${sub}</div>` : ''}</div></div>`
    : '';
  const bubbles = messages
    .map((msg) => `<div class="tl-convo-bubble tl-convo-${msg.side}">${msg.html}</div>`)
    .join('');
  return `<div class="tl-convo${wide ? ' tl-convo-wide' : ''}"><div class="tl-convo-ear" aria-hidden="true"></div><div class="tl-convo-screen">${who}<div class="tl-convo-thread">${bubbles}</div></div></div>`;
}

function businessName(text) {
  const names = [
    'ACME Heating Co.',
    'ACME Nail Salon',
    'Trueline IT text-back',
  ];
  return names.find((name) => text.includes(name)) || '';
}

function renderFromMock(block) {
  const name = (block.match(/class="mock-name">([\s\S]*?)<\/div>/) || [])[1] || '';
  const sub = (block.match(/class="mock-sub">([\s\S]*?)<\/div>/) || [])[1] || '';
  const avatar = (block.match(/class="mock-avatar">([\s\S]*?)<\/div>/) || [])[1] || 'T';
  const messages = [...block.matchAll(/<div class="bubble bubble-(them|us)">([\s\S]*?)<\/div>/g)].map((m) => ({
    side: m[1],
    html: m[2],
  }));
  if (!messages.length) return block;
  const wide = /max-width:\s*520px/.test(block) || messages.some((m) => m.html.includes('Receptionist:'));
  return renderConvo({
    name: name || businessName(messages.map((m) => m.html).join(' ')),
    sub,
    avatar,
    wide,
    messages,
  });
}

function replaceMockPhones(html) {
  let out = '';
  let i = 0;
  const needle = '<div class="mock-phone';
  while (i < html.length) {
    const start = html.indexOf(needle, i);
    if (start < 0) {
      out += html.slice(i);
      break;
    }
    out += html.slice(i, start);
    const end = elementEnd(html, start, 'div');
    const block = html.slice(start, end);
    out += block.includes('class="bubble') ? renderFromMock(block) : block;
    i = end;
  }
  return out;
}

function listMessage(htmlInner) {
  // "Mike, ACME Heating Co.:" marks the outgoing side. The name stays in a
  // screen-reader span so the visible SMS is the text itself.
  const owner = htmlInner.match(/^([^:\n]{1,40}, [^:\n]{1,80}):\s*([\s\S]*)$/);
  if (owner) return { side: 'us', html: owner[2].trim(), kind: 'owner', label: owner[1].trim() };
  if (htmlInner.startsWith('Your business:') || htmlInner.startsWith('Receptionist:')) {
    return { side: 'us', html: htmlInner, kind: 'label' };
  }
  if (htmlInner.startsWith('Caller:')) {
    return { side: 'them', html: htmlInner.replace(/^Caller:\s*/, ''), kind: 'caller', full: htmlInner };
  }
  return { side: 'them', html: htmlInner, kind: 'them' };
}

function replaceConversationLists(html) {
  return html.replace(/<ul>(?:\s*<li>(?:Caller|Your business|Receptionist|[^<:\n]{1,40}, [^<:\n]{1,80}):[\s\S]*?<\/li>)+\s*<\/ul>/g, (block) => {
    const parsed = [...block.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => listMessage(m[1].trim()));
    const ownerThread = parsed.some((item) => item.kind === 'owner');
    const messages = parsed.map((item) => {
      if (ownerThread && item.label) {
        return { side: item.side, html: `<span class="sr-only">${item.label}:</span> ${item.html}` };
      }
      if (ownerThread && item.kind === 'caller') {
        return { side: item.side, html: `<span class="sr-only">Caller:</span> ${item.html}` };
      }
      if (item.kind === 'caller') return { side: item.side, html: item.full };
      return { side: item.side, html: item.html };
    });
    const joined = messages.map((m) => m.html).join(' ');
    const call = messages.some((m) => m.html.startsWith('Receptionist:'));
    return renderConvo({
      name: businessName(joined),
      sub: call ? '' : 'Your business number',
      avatar: 'T',
      wide: call,
      messages,
    });
  });
}

function applyConversations(html) {
  return replaceConversationLists(replaceMockPhones(html));
}

// Shared demo phone screen. One transform covers every page that prints the
// fictional demo number. aria-hidden excludes that screen from the phone-number
// pattern. The real business number is not in these screens and is not changed.
function applyDemoPhone(html) {
  let out = '';
  let i = 0;
  const needle = '<div class="tl-phone">';
  while (i < html.length) {
    const start = html.indexOf(needle, i);
    if (start < 0) {
      out += html.slice(i);
      break;
    }
    out += html.slice(i, start);
    const end = elementEnd(html, start, 'div');
    let block = html.slice(start, end);
    if (block.includes('222-333-4444')) {
      block = block.split('222-333-4444').join('555-0100');
      block = block.replace('<div class="tl-phone">', '<div class="tl-phone" aria-hidden="true">');
    }
    out += block;
    i = end;
  }
  return out;
}

function expandIncludes(html) {
  return html.replace(/<!--\s*include:([a-z0-9-]+)\s*-->/g, (match, name) => {
    const file = path.join(PARTIALS, name + '.html');
    if (!fs.existsSync(file)) throw new Error('Missing partial ' + name);
    return read(file).trim();
  });
}

function stripStyle(html) {
  return html.replace(/\sstyle="[^"]*"/g, '');
}

function inner(html, tag) {
  const start = html.indexOf('<' + tag);
  const openEnd = html.indexOf('>', start) + 1;
  const end = elementEnd(html, start, tag);
  return html.slice(openEnd, end - ('</' + tag + '>').length);
}

function infoArticle(inner) {
  return `<article class="info-body">\n  <div class="info-wrap">\n${inner.trim()}\n  </div>\n</article>`;
}

function infoCta(model) {
  const sub = model.ctaSub ? `\n    <p>${model.ctaSub}</p>` : '';
  return `<section class="info-cta" id="contact-cta">
  <div class="info-wrap">
${model.ctaLabel ? `    <p class="info-label">${model.ctaLabel}</p>
` : ''}    <h2>${model.ctaHeading}</h2>${sub}
    <p>${CALL}</p>${model.ctaNote ? `
    <p class="info-cta-note">${model.ctaNote}</p>` : ''}
  </div>
</section>`;
}

// Ben t1908u/t1910u (2026-11-26) supersede the 2026-11-21 "same closing call box / trust chips on all
// three info pages" rule for Terms and Privacy ONLY. They are plain legal pages: no navy hero, no Call
// button, no promise line, no trust chips, no closing call box, no sticky tagline. About is unchanged.
function legalHead(model) {
  return `<header class="legal-head">
  <div class="info-wrap">
    <h1>${model.title}</h1>
${model.kicker ? `    <p class="legal-updated">${model.kicker}</p>\n` : ''}    <p class="legal-intro">${model.lede}</p>
  </div>
</header>`;
}

function infoMain(model) {
  const head = legalHead(model);
  const closing = model.closingHtml !== undefined ? model.closingHtml : infoCta(model);
  return `<main id="main" tabindex="-1">
${head}
${model.body}${closing ? '\n' + closing : ''}
</main>`;
}

function aboutBand(id, label, h2, rest) {
  const idAttr = id ? ` id="${id}"` : '';
  const labelHtml = label ? `<p class="info-label">${label}</p>\n` : '';
  if (/<details\b/.test(rest)) {
    return `<section class="info-faq"${idAttr}>
  <div class="info-wrap">
    ${labelHtml}<h2>${h2}</h2>
    <div class="faq-list">
${rest.trim()}
    </div>
  </div>
</section>`;
  }
  let body = rest.trim();
  if (body.includes('class="contact-form"')) {
    const note = (body.match(/<p style="margin-top:12px;font-size:0\.95rem;">([\s\S]*?)<\/p>/) || [])[1] || '';
    const prose = body.replace(/<div class="contact-form"[\s\S]*<\/div>\s*$/, '').trim();
    const noteHtml = note ? `\n    <p class="info-card-note">${note}</p>` : '';
    body = `${prose}\n  <div class="info-card">\n    <p>${CALL}</p>${noteHtml}\n  </div>`;
  }
  return `<section class="info-band"${idAttr}>
  ${labelHtml}<h2>${h2}</h2>
  ${body}
</section>`;
}

function must(html, re, label) {
  const m = html.match(re);
  if (!m) throw new Error('Missing ' + label);
  return m[1];
}

function aboutModel(html) {
  const main = inner(html.slice(html.indexOf('<main')), 'main');
  // Ben t2041u 2026-11-28: About now uses the calm legal-head intro (H1 + one paragraph). No Call button, no trust chips,
  // no closing call box, no "Last updated" line. The navy hero is gone, so the 4-trust-chip requirement is removed.
  const kicker = '';
  const title = must(main, /<h1>([\s\S]*?)<\/h1>/, 'about title');
  const lede = must(main, /<p class="about-intro-text">([\s\S]*?)<\/p>/, 'about intro');
  const blocks = [...main.matchAll(/<section class="(contact-section|hub-section)"([^>]*)>([\s\S]*?)<\/section>/g)];
  const parts = [];
  for (const block of blocks) {
    const kind = block[1];
    const attrs = block[2];
    const chunk = block[3];
    const label = (chunk.match(/<p class="section-label">([\s\S]*?)<\/p>/) || [])[1] || '';
    const h2 = (chunk.match(/<h2>([\s\S]*?)<\/h2>/) || [])[1] || '';
    const rest = chunk.slice(chunk.indexOf('</h2>') + 5);
    const id = (attrs.match(/\sid="([^"]+)"/) || [])[1] || '';
    if (kind === 'hub-section') {
      parts.push({
        kind: 'light',
        html: `<section class="info-block"${id ? ` id="${id}"` : ''}>\n${label ? `<p class="info-label">${label}</p>\n` : ''}<h2>${h2}</h2>\n${rest.trim()}\n</section>`,
      });
    } else {
      parts.push({ kind: 'band', html: aboutBand(id, label, h2, rest) });
    }
  }
  // Ben 2026-11-26 8:13 AM ET (t1851u): Professional Services is now a full block in Who we work with, so the old firms aside is gone.
  let body = '';
  let light = [];
  const flush = () => {
    if (!light.length) return;
    body += infoArticle(light.join('\n')) + '\n';
    light = [];
  };
  for (const part of parts) {
    if (part.kind === 'light') light.push(part.html);
    else {
      flush();
      body += part.html + '\n';
    }
  }
  flush();
  // Ben voice 2026-11-21 5:17 PM ET: one closing call box (info-cta) on About, Terms and Privacy; About drops its info-band.
  if (/id="contact"/.test(body)) throw new Error('About should not carry its own contact band (shared info-cta closes the page)');
  return {
    kicker,
    title,
    lede,
    body: body.trim(),
    plainLegal: true,
    closingHtml: '', // Ben t2041u 2026-11-28: no closing "Questions?" Call box on About.
  };
}

function topLevelElements(html) {
  const out = [];
  let i = 0;
  while (i < html.length) {
    while (i < html.length && /\s/.test(html[i])) i += 1;
    if (i >= html.length) break;
    if (html.startsWith('<!--', i)) {
      const j = html.indexOf('-->', i);
      out.push(html.slice(i, j + 3));
      i = j + 3;
      continue;
    }
    if (html[i] !== '<') {
      const j = html.indexOf('<', i);
      const end = j < 0 ? html.length : j;
      out.push(html.slice(i, end));
      i = end;
      continue;
    }
    const tagMatch = /^<([a-zA-Z0-9]+)/.exec(html.slice(i));
    if (!tagMatch) throw new Error('Bad markup at ' + i);
    const tag = tagMatch[1];
    const end = elementEnd(html, i, tag);
    out.push(html.slice(i, end));
    i = end;
  }
  return out;
}

function unwrapLegal(main) {
  let out = '';
  for (const node of topLevelElements(main)) {
    if (!node.startsWith('<section')) {
      out += node.trim() + '\n';
      continue;
    }
    for (const child of topLevelElements(inner(node, 'section'))) {
      if (child.startsWith('<div')) out += inner(child, 'div').trim() + '\n';
      else out += child.trim() + '\n';
    }
  }
  return out;
}

function legalModel(html, which) {
  let main = stripStyle(inner(html.slice(html.indexOf('<main')), 'main'));
  const title = must(main, /<h1>([\s\S]*?)<\/h1>/, which + ' title');
  const kicker = must(main, /<p>(Last updated:[^<]*)<\/p>/, which + ' updated');
  main = main.replace(/<h1>[\s\S]*?<\/h1>/, '').replace(/<p>Last updated:[^<]*<\/p>/, '');
  // Ben t1908u/t1910u: the "Questions? Call..." paragraph is gone from the templates; fail if it comes back.
  if (/<p>Questions\? Call/.test(main)) throw new Error(which + ' must not carry the Questions? call paragraph (sales chrome removed)');
  let lede = '';
  if (which === 'terms') {
    const intro = main.match(/<p>(This page is the whole agreement[\s\S]*?)<\/p>/);
    if (!intro) throw new Error('Terms intro paragraph missing');
    lede = intro[1];
    main = main.replace(intro[0], '');
  }
  if (which === 'privacy') {
    // 2026-11-21: the "do not sell" line stays in the summary and section 3; the hero now says what the page covers.
    if (!main.includes('We do not sell your personal information to anyone.')) throw new Error('Privacy "do not sell" sentence missing from the policy');
    lede = 'What we collect, why we collect it, and how you can see, correct or delete it.';
  }
  main = unwrapLegal(main);
  main = main.replace(/<p><strong>(The short version|On this page)<\/strong><\/p>/g, '<h2>$1</h2>');
  // 2026-11-21 (Ben t1317u): legal pages may carry a <nav class="legal-toc"> contents list.
  // It becomes a sticky sidebar on desktop and a contents box on mobile (styles in the page head).
  const toc = main.match(/<nav class="legal-toc"[\s\S]*?<\/nav>/);
  let legalBody = null;
  if (toc) {
    main = main.replace(toc[0], '');
    legalBody = `<article class="info-body legal-body">\n  <div class="legal-layout">\n${toc[0].trim()}\n<div class="legal-content">\n${main.trim()}\n</div>\n  </div>\n</article>`;
  }
  return {
    kicker,
    title,
    lede,
    body: legalBody || infoArticle(main.trim()),
    plainLegal: true,
    closingHtml: '',
  };
}

const NUMBER_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty', 'Twenty-one', 'Twenty-two', 'Twenty-three', 'Twenty-four', 'Twenty-five'];

// Free Tools hub: the counts in the lede, meta, og/twitter text and the calculators note
// come from the lists on the page itself. {{tool-count-word}} = own-page cards (a <li class="tool-card">),
// {{calc-count}} = links under "More calculators, on service pages".
function hubCounts(source) {
  const tools = (source.match(/<li class="tool-card">/g) || []).length;
  const compact = source.slice(source.indexOf('<section class="tool-section tool-compact">'));
  const calcs = (compact.slice(0, compact.indexOf('</section>')).match(/<li><a href=/g) || []).length;
  if (!NUMBER_WORDS[tools]) throw new Error('No number word for ' + tools + ' tools');
  return { tools, calcs, word: NUMBER_WORDS[tools] };
}

/* CollectionPage + ItemList for the hub (card 3Pvc3Ey4). Built from the hub's own tool cards, in page order.
   Name = that page's <title> minus " | Trueline IT". Description = the hub's meta description, word for word.
   No ratings, no counts of reviews, no tool that the hub does not link. */
function hubCollectionJsonLd(source) {
  const cards = [...source.matchAll(/<li class="tool-card"><a class="tool-card-a" href="(\/[^"]+)"/g)].map((m) => m[1]);
  const desc = (source.match(/<meta name="description" content="([^"]*)"/) || [, ''])[1];
  const items = cards.map((href, i) => {
    const t = read(path.join(PAGE_ROOT, href.slice(1) + '.html')).match(/<title>([^<]*)<\/title>/);
    if (!t) throw new Error('Hub card has no page title: ' + href);
    return { '@type': 'ListItem', position: i + 1, url: 'https://truelineit.com' + href, name: t[1].replace(/\s*\|\s*Trueline IT\s*$/, '').replace(/&amp;/g, '&').trim() };
  });
  return JSON.stringify({
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Free Tools', url: 'https://truelineit.com/free-tools',
    description: desc.replace(/\{\{tool-count-word\}\}/g, hubCounts(source).word).replace(/&amp;/g, '&'),
    hasPart: { '@type': 'ItemList', numberOfItems: items.length, itemListElement: items },
  }, null, 2);
}

function fillHubCounts(source) {
  const c = hubCounts(source);
  const ld = source.includes('{{collection-jsonld}}') ? hubCollectionJsonLd(source) : '';
  return source.replace(/\{\{collection-jsonld\}\}/g, () => ld).replace(/\{\{tool-count-word\}\}/g, c.word).replace(/\{\{calc-count\}\}/g, String(c.calcs));
}

/* One organization node for the whole site (card QCIbbVLu). Edit templates/partials/organization.json only.
   {{organization-jsonld}} in a page head is replaced with it. Same @id everywhere. */
const ORG_JSONLD = fs.readFileSync(path.join(PARTIALS, 'organization.json'), 'utf8').trim();

function buildOne(rel) {
  let source = read(path.join(PAGE_ROOT, rel)).replace(/\{\{organization-jsonld\}\}/g, () => ORG_JSONLD);
  if (rel === 'free-tools.html') source = fillHubCounts(source);
  const template = templateFor(rel);
  const parts = splitPage(source, TOOLS.has(rel) || NO_STICKY.has(rel));
  let beforeSticky = parts.beforeSticky;
  let bodyOpen = parts.bodyOpen;
  if (template === 'info') {
    const model = rel === 'about.html' ? aboutModel(source) : legalModel(source, rel.replace('.html', ''));
    beforeSticky = replaceElement(beforeSticky, 'main', infoMain(model));
    bodyOpen = bodyOpen.replace('<body', rel === 'about.html' ? '<body class="info-page page-about"' : '<body class="info-page"');
  }
  beforeSticky = expandIncludes(beforeSticky);
  beforeSticky = applyConversations(beforeSticky);
  beforeSticky = applyDemoPhone(beforeSticky);
  const variant = headerVariant(source, rel);
  const header = filterNav(headerPartial(variant), rel);
  const footer = partial('footer.html');
  let sticky = parts.stickyKind === 'none' ? '' : partial(parts.stickyKind === 'consultation' ? 'sticky-consultation.html' : 'sticky-call.html');
  if (template === 'info' && rel !== 'about.html') {
    // Ben t1908u/t1910u: plain Call link only on Terms and Privacy. The shared partial is not edited.
    sticky = sticky.replace(/\n\s*<span>[^<]*<\/span>/, '');
    if (/<span>/.test(sticky)) throw new Error('Sticky tagline still present on ' + rel);
  }
  if (parts.stickyKind === 'consultation') {
    const block = source.slice(source.indexOf('sticky-mobile-cta sticky-consultation'));
    const hrefMatch = block.match(/<a href="([^"]+)">Book My AI Consultation<\/a>/);
    if (hrefMatch && hrefMatch[1] === '#discovery-form') {
      sticky = sticky.replace('href="/fractional-ai-officer#discovery-form"', 'href="#discovery-form"');
    }
    // Blog posts only (2026-11-30): follow the post's own sticky target when it is /ai-governance.
    // The shared partial and every non-blog page keep /fractional-ai-officer.
    if (rel.startsWith('blog/') && hrefMatch && hrefMatch[1] === '/ai-governance#discovery-form') {
      sticky = sticky.replace('href="/fractional-ai-officer#discovery-form"', 'href="/ai-governance#discovery-form"');
    }
  }
  const slots = {
    head: parts.head,
    bodyOpen,
    style: '',
    preamble: parts.preamble,
    header,
    beforeSticky,
    sticky,
    afterSticky: parts.afterSticky,
    footer,
    trail: parts.trail,
  };
  const rendered = shell(template).replace(/\{\{(\w+)\}\}/g, (match, key) => {
    if (!Object.prototype.hasOwnProperty.call(slots, key)) throw new Error('Unknown slot ' + key);
    return slots[key];
  });
  return { rel, template, html: stampAssets(rendered), sourceHead: stampAssets(headOf(source)), headerVariant: variant };
}

function headOf(html) {
  const start = html.indexOf('<head');
  const end = html.indexOf('</head>');
  if (start < 0 || end < 0) throw new Error('Missing head');
  return html.slice(start, end + 7);
}

/* AI-crawler delivery (card kOjuZfie). Two build-made additions, both from the page's own code:
   1. a static "Example result" inside the empty result box, plus a plain .txt/.csv of it;
   2. a Markdown twin (/path.md) for every indexable page. */
const staticExample = require('./lib/static-example');
const twins = require('./lib/twins');

function addStaticExample(page) {
  const marker = '<div id="tool-out"></div>';
  if (!page.html.includes(marker)) return;
  const ex = staticExample.render(page.html);
  if (!ex || !ex.blocks) throw new Error('No static example could be built for ' + page.rel);
  const base = page.rel.replace(/\.html$/, '') + '-example';
  const files = [{ rel: base + '.txt', content: ex.text }];
  if (ex.csv) files.push({ rel: base + '.csv', content: ex.csv });
  const links = files.map((f) => '<a href="/' + f.rel + '" download>Download this example (' + path.extname(f.rel).slice(1) + ')</a>').join(' &middot; ');
  page.html = page.html.replace(marker,
    '<div id="tool-out"><div class="tool-static-example" data-static-example><p class="tool-meta">Example result from made-up numbers. Change the boxes above to use yours.</p>' + ex.html + '</div></div>\n' +
    '<p class="tool-meta tool-noprint tool-example-dl">' + links + '. Free, no sign-up.</p>');
  page.extras.push(...files);
}

/* Tools whose results need a browser: the fragment is made by scripts/build-static-examples.py
   and saved in templates/static-examples/. The build only injects it, and refuses a stale one. */
const EX_DIR = path.join(ROOT, 'templates', 'static-examples');
const EX_ENGINE = ['assets/tools.js', 'assets/doc-builder.js', 'assets/tool-shell.js'];
function addSavedExample(page) {
  const slug = page.rel.replace(/\.html$/, '');
  const file = path.join(EX_DIR, slug.replace(/\//g, '__') + '.json');
  if (!fs.existsSync(file) || page.html.includes('data-static-example')) return;
  const rec = JSON.parse(read(file));
  const h = crypto.createHash('sha256');
  { const src = fs.readFileSync(path.join(PAGE_ROOT, page.rel), 'utf8'); h.update(src.slice(Math.max(0, src.indexOf('<main')))); }
  EX_ENGINE.forEach((e) => h.update(fs.readFileSync(path.join(ROOT, e))));
  if (h.digest('hex').slice(0, 16) !== rec.hash) throw new Error('Static example for ' + page.rel + ' is stale. Run: python3 scripts/build-static-examples.py');
  let first = true;
  const mark = () => { const m = first ? ' data-static-example' : ''; first = false; return m; };
  const note = '<p class="tool-meta">Example result from made-up numbers. Change the boxes above to use yours.</p>';
  for (const id of Object.keys(rec.containers)) {
    const re = new RegExp('<div id="' + id + '"></div>');
    if (!re.test(page.html)) throw new Error(page.rel + ': result box #' + id + ' not found');
    const body = rec.containers[id];
    page.html = page.html.replace(re, () => '<div id="' + id + '"' + mark() + '>' + (first === false && id === Object.keys(rec.containers)[0] ? note : '') + body + '</div>');
  }
  for (const id of Object.keys(rec.fills)) {
    const re = new RegExp('(<(\\w+)\\b[^>]*\\bid="' + id + '")([^>]*>)[\\s\\S]*?(</\\2>)');
    if (!re.test(page.html)) throw new Error(page.rel + ': result element #' + id + ' not found');
    page.html = page.html.replace(re, (m, a, tag, b, c) => a + mark() + b + rec.fills[id] + c);
  }
  const base = slug + '-example';
  page.html = page.html.replace(/(<[^>]*data-static-example[^>]*>[\s\S]*?<\/(?:div|p)>)/, (m) => m);
  page.extras.push({ rel: base + '.txt', content: rec.text });
  const dl = '<p class="tool-meta tool-noprint tool-example-dl"><a href="/' + base + '.txt" download>Download this example (txt)</a>. Free, no sign-up.</p>';
  const firstId = Object.keys(rec.containers)[0];
  if (firstId) page.html = page.html.replace(new RegExp('(<div id="' + firstId + '"[\\s\\S]*?</div>)(?=\\s*</)'), '$1\n' + dl);
  else page.html = page.html.replace(/(<div id="out-detail"[^>]*>[\s\S]*?<\/div>)/, '$1\n' + dl);
}

function buildAll() {
  const pages = walkPages(PAGE_ROOT)
    .map((file) => path.relative(PAGE_ROOT, file).split(path.sep).join('/'))
    .sort()
    .map(buildOne);
  pages.forEach((page) => { page.extras = []; addStaticExample(page); addSavedExample(page); });
  const indexable = new Set(twins.indexablePages());
  pages.forEach((page) => {
    if (indexable.has(page.rel)) page.extras.push({ rel: twins.twinPath(page.rel), content: twins.twin(page.html) });
  });
  /* llms.txt: the hand-written part stays; the Markdown-copies list below the marker is built. */
  const MARK = '<!-- md-twins:start (built by scripts/build-pages.js, do not edit below) -->';
  const llmsPath = path.join(ROOT, 'llms.txt');
  const llms = read(llmsPath);
  const head = llms.includes(MARK) ? llms.slice(0, llms.indexOf(MARK)).replace(/\s+$/, '') : llms.replace(/\s+$/, '');
  const lines = pages.filter((pg) => indexable.has(pg.rel)).map((pg) => {
    const title = (pg.html.match(/<title>([\s\S]*?)<\/title>/i) || [, pg.rel])[1].replace(/\s*\|\s*Trueline IT\s*$/i, '').trim();
    return '- ' + twins.decode(title) + ': https://truelineit.com/' + twins.twinPath(pg.rel);
  });
  const block = head + '\n\n' + MARK + '\n## Markdown copies of every page (plain text, for AI tools)\nSame content as the pages. Not for search results: these files are marked noindex.\n' + lines.join('\n') + '\n';
  pages[0].extras.push({ rel: 'llms.txt', content: block });
  return pages;
}

function main() {
  const check = process.argv.includes('--check');
  const pages = buildAll();
  const stale = [];
  for (const page of pages) {
    const nextHead = headOf(page.html);
    if (nextHead !== page.sourceHead) {
      throw new Error('Head changed while building ' + page.rel);
    }
    const outputs = [{ rel: page.rel, content: page.html }].concat(page.extras || []);
    for (const o of outputs) {
      const target = path.join(ROOT, o.rel);
      if (check) {
        const current = fs.existsSync(target) ? read(target) : '';
        if (current !== o.content) stale.push(o.rel);
      } else {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, o.content);
      }
    }
  }
  if (check) {
    if (stale.length) {
      console.error('Generated HTML is stale:\n' + stale.join('\n'));
      process.exit(1);
    }
    console.log('Fresh: ' + pages.length + ' pages match the templates.');
    return;
  }
  console.log('Wrote ' + pages.length + ' pages.');
}

if (require.main === module) main();

module.exports = { hubCounts, buildAll, headOf, templateFor, HEADER_CTAS, CSS_VERSIONS };
