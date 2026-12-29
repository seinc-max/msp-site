#!/usr/bin/env node
// Ben 2026-11-26 12:20 PM ET (t1870u): AI Sales Agent pages removed from the lists in this file.
// Copies only the public site into dist/ for Cloudflare Pages (Tracker row 62).
// Pages settings this needs: Build command `node scripts/build-dist.js`,
// Build output directory `dist`, Root directory empty.
//
// Fails the build (exit 1) when:
// - a top-level entry is in neither ALLOW nor KNOWN_EXCLUDED (a new file or
//   folder at the root must be added to one list on purpose);
// - any path is a symlink (never followed);
// - dist/ doesn't hold exactly the files in scripts/dist-manifest.txt;
// - CF_PAGES_BRANCH is main and demo/ contains any file. Demos stay on staging.
// - scripts/check-five-pillars.js fails (any free-tool page fails SEO, AEO, GEO, AIO or SXO);
// - scripts/check-site-consistency.js fails (missing menu, guarantee badge drift,
//   banned phrases, hero cancel/price/call drift across pages).
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "dist");
const MANIFEST = path.join(__dirname, "dist-manifest.txt");

// Public top-level entries. Adding a page means adding it here and to the manifest.
const ALLOW = new Set([
  "404.html", "thank-you.html", "_headers", "_redirects", "about.html",
  "ai-exposure-score.html", "ai-governance.html", "ai-receptionist.html", "ai-receptionist-for-salons.html",
  "ai-support-agent.html", "assets", "blog", "blog.html", "contractor-websites.html",
  "free-tools.html", "free-tools", "favicon.ico", "favicon.png", "favicon.svg", "favicon-48.png", "favicon-96.png", "favicon-192.png", "apple-touch-icon.png", "logo-512.png", "for-appointment-businesses.html",
  "for-home-services.html", "for-law-firms-accountants-and-advisors.html",
  "fractional-ai-officer.html", "google-review-requests.html", "google-review-requests-for-salons.html", "index.html", "js",
  "llms.txt", "margin-leakage-calculator.html", "missed-call-text-back.html",
  "og-image-professional.jpg", "og-image-trades.jpg", "og-image.jpg", "og-image.png",
  "privacy.html", "quote-follow-up-win-back.html", "robots.txt", "sitemap.xml", "688213215a3247df8b5797e268fbd61b.txt",
  "terms.html", "text-to-pay.html", "website-chat-to-text.html", "demo",
  "lead-follow-up.html", "appointment-reminders.html", "cold-outreach.html", "crm-setup.html", "custom-dashboards.html", "speed-to-lead.html", "overdue-invoice-reminders.html", "ai-estimate-drafts.html", "job-scheduling-dispatch.html", "google-business-profile-optimization.html", "google-business-profile-for-professionals.html", "document-automation.html", "inbox-management.html", "casl-consent-cleanup.html",
  // 2026-11-26 salon versions (Ben t1834u)
  "website-chat-for-salons.html", "lead-follow-up-for-salons.html",
  // 2026-11-26 salon versions (Ben t1835u)
  "speed-to-lead-for-salons.html", "google-business-profile-for-salons.html",
  // 2026-11-26 salon version of Appointment Reminders (Ben t1861u)
  "appointment-reminders-for-salons.html",
  // 2026-11-26 Property Managers group (Ben t1825u)
  "for-property-managers.html", "ai-contract-review-for-property-managers.html", "accounts-payable-automation-for-property-managers.html", "job-scheduling-dispatch-for-property-managers.html", "ai-concierge-for-property-managers.html", "google-business-profile-for-property-managers.html", "speed-to-lead-for-property-managers.html", "appointment-reminders-for-property-managers.html",
]);

// Known non-public entries. Never copied. Pages reads functions/ from the repo root.
const KNOWN_EXCLUDED = new Set([
  ".git", "node_modules", "dist", "docs", "templates", "scripts", "src", "functions",
  "README.md", "package.json", "package-lock.json", "tailwind.config.js", ".gitignore",
]);

function fail(msg) {
  console.error("build-dist: FAIL: " + msg);
  process.exit(1);
}

function treeHasFile(dir) {
  if (!fs.existsSync(dir)) return false;
  const st = fs.lstatSync(dir);
  if (st.isSymbolicLink()) fail("symlink not allowed: " + dir);
  if (st.isFile()) return true;
  if (!st.isDirectory()) return false;
  return fs.readdirSync(dir).some((name) => treeHasFile(path.join(dir, name)));
}

const copied = [];
function copy(src, dst, rel) {
  const st = fs.lstatSync(src);
  if (st.isSymbolicLink()) fail("symlink not allowed: " + rel);
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const name of fs.readdirSync(src).sort()) {
      copy(path.join(src, name), path.join(dst, name), rel + "/" + name);
    }
  } else if (st.isFile()) {
    fs.copyFileSync(src, dst);
    copied.push(rel);
  } else {
    fail("not a regular file or folder: " + rel);
  }
}

// Demos are staging-only. Cloudflare sets CF_PAGES_BRANCH to the branch it is
// deploying. main is production. Fail before copy and remove dist/ so a
// main deploy cannot publish demo artifacts.
if (process.env.CF_PAGES_BRANCH === "main" && treeHasFile(path.join(ROOT, "demo"))) {
  fs.rmSync(OUT, { recursive: true, force: true });
  fail("demo/ is staging-only and cannot be published from main");
}

// 0. AI-crawler files built by scripts/build-pages.js (card kOjuZfie): a Markdown twin for every
// indexable page, and the plain-text/CSV example of each free tool. Allowed by rule, not by hand.
{
  const twins = require("./lib/twins");
  for (const rel of twins.indexablePages()) {
    const tw = twins.twinPath(rel);
    if (!tw.includes("/")) ALLOW.add(tw);
  }
  for (const n of fs.readdirSync(ROOT)) if (/-example\.(txt|csv)$/.test(n)) ALLOW.add(n);
}

// 1. Check every top-level entry before copying anything.
const top = fs.readdirSync(ROOT).sort();
const unknown = top.filter((n) => !ALLOW.has(n) && !KNOWN_EXCLUDED.has(n));
if (unknown.length) fail("unknown top-level entries (add to ALLOW or KNOWN_EXCLUDED): " + unknown.join(", "));
for (const n of top) {
  if (fs.lstatSync(path.join(ROOT, n)).isSymbolicLink()) fail("symlink not allowed: " + n);
}
const missingTop = [...ALLOW].filter((n) => !top.includes(n));
// demo/ is required on staging and forbidden on main (see the CF_PAGES_BRANCH
// guard above). On main the folder is omitted, so do not treat it as missing.
if (process.env.CF_PAGES_BRANCH === "main") {
  const i = missingTop.indexOf("demo");
  if (i !== -1) missingTop.splice(i, 1);
}
if (missingTop.length) fail("missing public entries: " + missingTop.join(", "));

// 1b. Cross-page consistency guard (RCA menu-guarantee-consistency-20261119).
{
  const r = require("child_process").spawnSync(process.execPath, [path.join(__dirname, "check-site-consistency.js")], { stdio: "inherit" });
  if (r.status !== 0) fail("check-site-consistency.js failed; fix the shared elements before release");
}

// 1c. No packs or bundles (Ben 2026-11-25 6:41 PM ET; RCA no-packs-bundles-20261126).
{
  const r = require("child_process").spawnSync(process.execPath, [path.join(__dirname, "check-no-packs.js")], { stdio: "inherit" });
  if (r.status !== 0) fail("check-no-packs.js failed; no packs or bundles allowed");
}

// 1d. Five-pillar check on every free-tool page (Ben t2221u 2026-11-30). Blocking: SEO, AEO, GEO, AIO, SXO.
{
  const r = require("child_process").spawnSync(process.execPath, [path.join(__dirname, "check-five-pillars.js")], { stdio: "inherit" });
  if (r.status !== 0) fail("check-five-pillars.js failed; fix the failing free-tool pages before release");
}

// 2. Copy the allowed entries.
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);
for (const n of top) {
  if (ALLOW.has(n)) copy(path.join(ROOT, n), path.join(OUT, n), n);
}

// 3. Compare against the manifest.
const expected = fs.readFileSync(MANIFEST, "utf8").split("\n").map((s) => s.trim()).filter(Boolean);
const want = new Set(expected);
const got = new Set(copied);
const missing = expected.filter((f) => !got.has(f));
// demo/ is copied in full and is not listed in the manifest, so a new
// client or demonstration directory deploys without a manifest edit.
const extra = copied.filter((f) => !want.has(f) && !f.startsWith("demo/"));
if (missing.length || extra.length) {
  fs.rmSync(OUT, { recursive: true, force: true });
  fail("dist/ does not match scripts/dist-manifest.txt. Missing: [" + missing.join(", ") + "] Extra: [" + extra.join(", ") + "]");
}
console.log("dist: " + copied.length + " files copied (manifest " + expected.length + "), " + top.filter((n) => ALLOW.has(n)).length + " top-level entries");
