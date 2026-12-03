#!/usr/bin/env node
// Checks for scripts/indexnow-ping.js (card 5TedfpAI). Run: node scripts/test-indexnow.js
'use strict';
const assert = require('assert'), cp = require('child_process'), path = require('path');
const { urlFor, keyFileOk } = require('./indexnow-ping');
assert.strictEqual(urlFor('index.html'), 'https://truelineit.com/');
assert.strictEqual(urlFor('about.html'), 'https://truelineit.com/about');
assert.strictEqual(urlFor('free-tools/texting-rules.md'), 'https://truelineit.com/free-tools/texting-rules');
assert.strictEqual(urlFor('templates/pages/blog/missed-call-cost-by-trade.html'), 'https://truelineit.com/blog/missed-call-cost-by-trade');
assert.strictEqual(urlFor('scripts/build-pages.js'), null);
assert.strictEqual(urlFor('demo/x/index.html'), null);
assert.strictEqual(urlFor('assets/site.css'), null);
assert.strictEqual(keyFileOk('not-a-real-key'), false);
// --live must never send off main, even with a key set. Output must not contain the key.
const env = Object.assign({}, process.env, { INDEXNOW_KEY: 'secretkey123', GITHUB_REF_NAME: 'staging', CF_PAGES_BRANCH: '' });
const out = cp.execFileSync(process.execPath, [path.join(__dirname, 'indexnow-ping.js'), '--since', 'HEAD', '--live'], { env, encoding: 'utf8' });
assert.ok(/status=skipped/.test(out) && /not main/.test(out), out);
assert.ok(!out.includes('secretkey123'), 'key leaked into output');
console.log('test-indexnow: OK.');
