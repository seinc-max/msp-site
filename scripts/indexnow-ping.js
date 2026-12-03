#!/usr/bin/env node
/* IndexNow ping for production deploys (card 5TedfpAI).
   Tells Bing and other IndexNow engines which pages changed in a release.

     node scripts/indexnow-ping.js --since <git-ref>          dry run: list URLs, send nothing
     INDEXNOW_KEY=... node scripts/indexnow-ping.js --since <git-ref> --live   send (production only)

   Rules this script enforces:
   - Dry run unless --live AND INDEXNOW_KEY is set AND the branch is main (CF_PAGES_BRANCH or GITHUB_REF_NAME).
     Staging and preview branches never send, so noindex preview hosts are never submitted.
   - Only https://truelineit.com URLs from sitemap.xml are sent (plus the sitemap itself). Never .md twins.
   - The key comes from the environment and is never printed or logged. It must match the public key file
     in the site root (the IndexNow protocol requires that file), or the script stops.
   - One log line per run: date, URL count, HTTP status. No key, no URL bodies.
   Pages count as changed when their built .html, template or Markdown twin changed since --since. */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), https = require('https');
const ROOT = path.join(__dirname, '..');
const HOST = 'truelineit.com', ORIGIN = 'https://' + HOST;

function sitemapUrls() {
  const xml = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  return [...xml.matchAll(/<loc>(https:\/\/truelineit\.com[^<]*)<\/loc>/g)].map((m) => m[1]);
}
/* File path -> public URL (or null). Handles the built page, its template and its .md twin. */
function urlFor(file) {
  let f = file.replace(/^templates\/pages\//, '').replace(/^dist\//, '');
  if (!/\.(html|md)$/.test(f) || /^(templates|scripts|docs|demo)\//.test(f)) return null;
  f = f.replace(/\.(html|md)$/, '');
  return f === 'index' ? ORIGIN + '/' : ORIGIN + '/' + f;
}
function changedUrls(since) {
  const out = cp.execFileSync('git', ['diff', '--name-only', since, 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  const live = new Set(sitemapUrls().map((u) => u.replace(/\/$/, '') || ORIGIN));
  const urls = new Set();
  out.forEach((f) => {
    const u = urlFor(f); if (!u) return;
    if (live.has(u.replace(/\/$/, ''))) urls.add(u === ORIGIN + '/' ? u : u);
  });
  if (out.includes('sitemap.xml')) urls.add(ORIGIN + '/sitemap.xml');
  return [...urls].sort();
}
function keyFileOk(key) {
  const p = path.join(ROOT, key + '.txt');
  return fs.existsSync(p) && fs.readFileSync(p, 'utf8').trim() === key;
}
function post(payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const req = https.request('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) } }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('error', reject); req.setTimeout(15000, () => req.destroy(new Error('timeout'))); req.end(body);
  });
}
async function main() {
  const a = process.argv.slice(2), since = a.includes('--since') ? a[a.indexOf('--since') + 1] : 'HEAD~1';
  const wantLive = a.includes('--live'), branch = process.env.CF_PAGES_BRANCH || process.env.GITHUB_REF_NAME || '';
  const urls = changedUrls(since);
  const day = new Date().toISOString().slice(0, 10);
  const key = process.env.INDEXNOW_KEY || '';
  let why = '';
  if (!wantLive) why = 'dry run (no --live)';
  else if (branch !== 'main') why = 'branch is "' + branch + '", not main: nothing sent';
  else if (!key) why = 'INDEXNOW_KEY not set: nothing sent';
  else if (!keyFileOk(key)) why = 'INDEXNOW_KEY does not match the key file in the site root: nothing sent';
  else if (!urls.length) why = 'no changed pages: nothing sent';
  if (why) { console.log('indexnow ' + day + ' urls=' + urls.length + ' status=skipped (' + why + ')'); urls.forEach((u) => console.log('  ' + u)); return; }
  const status = await post({ host: HOST, key, keyLocation: ORIGIN + '/' + key + '.txt', urlList: urls });
  console.log('indexnow ' + day + ' urls=' + urls.length + ' status=' + status);
  if (status !== 200 && status !== 202) process.exitCode = 1;
}
if (require.main === module) main().catch((e) => { console.error('indexnow failed: ' + e.message); process.exit(1); });
module.exports = { urlFor, changedUrls, keyFileOk };
