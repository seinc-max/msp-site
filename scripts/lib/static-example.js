'use strict';
/* Build-time worked example for the free tools (card kOjuZfie).
   Runs a tool page's own TL.mount config on its default inputs, with the same code the
   browser uses (assets/tools.js), and returns plain HTML plus a text/CSV of the result.
   Nothing here is hand-written: change the tool's config and the example changes with it. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');

function loadTL() {
  const sandbox = { window: {}, document: {}, navigator: {}, Intl, Array, URL: {}, Blob: function () {}, setTimeout, location: { pathname: '/', hash: '' } };
  vm.createContext(sandbox);
  /* Fixed clock: a tool that says "today" (quote dates, calendar files) must give the same example on every build,
     in every time zone, or the stale-page check fails the day after. Real browsers still use the real date. */
  vm.runInContext("(function(){var R=Date,F=new R(2026,11,1,9,0,0).getTime();function D(a,b,c,d,e,f,g){if(!(this instanceof D))return new R(F).toString();var n=arguments.length;return n===0?new R(F):n===1?new R(a):new R(a,b,c==null?1:c,d||0,e||0,f||0,g||0);}D.prototype=R.prototype;D.now=function(){return F;};D.UTC=R.UTC;D.parse=R.parse;Date=D;})();", sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets', 'tools.js'), 'utf8'), sandbox);
  return sandbox;
}

function inlineScripts(html) {
  const out = []; const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g; let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out;
}

/* Returns { cfg } for a page that calls TL.mount, or null. */
function captureConfig(html) {
  const code = inlineScripts(html).find((s) => /TL\.mount\s*\(/.test(s));
  if (!code) return null;
  const sb = loadTL(); let cfg = null;
  sb.window.TL.mount = (c) => { cfg = c; return null; };
  sb.TL = sb.window.TL;
  try { vm.runInContext(code, sb, { timeout: 2000 }); } catch (e) { throw new Error('tool script failed at build: ' + e.message); }
  return cfg ? { cfg, TL: sb.window.TL } : null;
}

function defaults(cfg) {
  const v = {};
  cfg.fields.forEach((f) => {
    if (f.type === 'checks') v[f.id] = (f.value || []).slice();
    else if (f.type === 'check') v[f.id] = !!f.value;
    else if (f.type === 'number') v[f.id] = f.value == null || f.value === '' ? null : Number(f.value);
    else if (f.type === 'textarea') v[f.id] = f.value == null ? '' : String(f.value);
    else v[f.id] = f.value == null ? '' : String(f.value);
  });
  cfg.fields.forEach((f) => { /* showIf is advisory only; the browser keeps hidden values too */ });
  return v;
}

/* Static result: result markup without buttons (they need JS), plus text and CSV for download. */
function render(html) {
  const cap = captureConfig(html);
  if (!cap) return null;
  const { cfg, TL } = cap;
  const res = cfg.build(defaults(cfg), { fill: TL.fill, TL }) || {};
  const blocks = res.blocks || [];
  let h = TL.resultHtml(res, 'ex', { leadDone: false });
  h = h.replace(/<div class="tool-actions[^"]*">[\s\S]*?<\/div>(?=<\/div>|<div class="tool-actions)/g, '');
  h = h.replace(/<div class="tool-actions[^"]*">(?:<button[\s\S]*?<\/button>)+<\/div>/g, '');
  const text = blocks.filter((b) => b.text).map((b) => b.title.toUpperCase() + '\n' + b.text).join('\n\n----------\n\n') + '\n';
  const csv = blocks.filter((b) => b.csv).map((b) => b.csv).join('\r\n');
  return { html: h, text, csv, filename: cfg.filename || 'example', blocks: blocks.length };
}

module.exports = { render, captureConfig, defaults };
