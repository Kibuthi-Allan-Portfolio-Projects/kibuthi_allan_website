#!/usr/bin/env node
/**
 * verify-dist.mjs — checks the built site (static output).
 * Reads `.cloudflare/output/` when it exists (Cloudflare adapter), else `dist/`.
 * Fails on:
 *   1. no built home page
 *   2. the dev-only /styleguide emitted into the build
 *   3. remote fonts, scripts, stylesheets or images (Turnstile is allowed)
 *   4. email addresses or phone numbers in the page text
 *   5. Home over budget: CSS > 40KB gzip, JS > 60KB gzip
 * Not covered yet (Phase 2/3): drafts absent from the sitemap, expected page
 * list, release gate.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { gzipSync } from "node:zlib";

const ROOT = new URL("..", import.meta.url).pathname;
const OUT_DIRS = [".cloudflare/output", "dist"].map((d) => join(ROOT, d));
const CSS_BUDGET = 40 * 1024;
const JS_BUDGET = 60 * 1024;
const REMOTE_ALLOWED = ["challenges.cloudflare.com"];
const failures = [];

const outDir = OUT_DIRS.find((d) => existsSync(d));
if (!outDir) {
  console.error("verify-dist: no build output (run `astro build` first)");
  process.exit(1);
}
// The adapter may nest static files; use the folder holding index.html.
const webRoot = [outDir, join(outDir, "client"), join(outDir, "static")].find(
  (d) => existsSync(join(d, "index.html")),
);
if (!webRoot) {
  console.error(`verify-dist: no index.html under ${relative(ROOT, outDir)}`);
  process.exit(1);
}

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}
const files = walk(webRoot);
const rel = (f) => relative(webRoot, f);
const read = (f) => readFileSync(f, "utf8");
const gz = (text) => gzipSync(text).length;
const isRemote = (url) => /^(?:https?:)?\/\//i.test(url);
const remoteHost = (url) => new URL(url, "https://x.invalid").hostname;
const allowed = (url) => REMOTE_ALLOWED.includes(remoteHost(url));

/* 2: dev-only page */
for (const f of files)
  if (/(^|\/)styleguide(\/|\.|$)/.test(rel(f)))
    failures.push(`dev-only page emitted: ${rel(f)}`);

/* 3: remote loads, 4: personal data */
const emailPattern =
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;
const phonePatterns = [
  /\+?254[\s-]?\d{3}[\s-]?\d{3}[\s-]?\d{3}/,
  /\b0[17]\d{2}[\s-]?\d{3}[\s-]?\d{3}\b/,
  /\+\d{1,3}[\s-]?\d{2,4}[\s-]?\d{3}[\s-]?\d{3,4}/,
];
for (const f of files) {
  if (f.endsWith(".html")) {
    const html = read(f);
    for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
      const href = /\bhref=["']([^"']+)["']/i.exec(tag)?.[1];
      if (
        href &&
        isRemote(href) &&
        !allowed(href) &&
        !/rel=["']?(?:canonical|alternate|sitemap)/i.test(tag)
      )
        failures.push(`${rel(f)}: remote <link> ${href}`);
    }
    for (const tag of html.match(/<(?:script|img|source|iframe)\b[^>]*>/gi) ??
      []) {
      const src = /\bsrc=["']([^"']+)["']/i.exec(tag)?.[1];
      if (src && isRemote(src) && !allowed(src))
        failures.push(`${rel(f)}: remote resource ${src}`);
    }
    const text = html
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " ");
    if (emailPattern.test(text))
      failures.push(`${rel(f)}: email address in page text`);
    if (
      emailPattern.test(
        html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " "),
      ) &&
      !emailPattern.test(text)
    )
      failures.push(`${rel(f)}: email address in markup`);
    for (const p of phonePatterns)
      if (p.test(text)) failures.push(`${rel(f)}: phone number in page text`);
  } else if (f.endsWith(".css")) {
    const css = read(f);
    for (const m of css.matchAll(
      /(?:url\(\s*|@import\s+(?:url\(\s*)?)["']?([^"')\s]+)/gi,
    ))
      if (isRemote(m[1]) && !allowed(m[1]))
        failures.push(`${rel(f)}: remote CSS reference ${m[1]}`);
  }
}

/* 5: Home budgets (linked files plus inline blocks) */
const home = read(join(webRoot, "index.html"));
let cssBytes = 0;
let jsBytes = 0;
const local = (url) => join(webRoot, url.split("?")[0].replace(/^\//, ""));
for (const tag of home.match(/<link\b[^>]*>/gi) ?? []) {
  const href = /\bhref=["']([^"']+)["']/i.exec(tag)?.[1];
  if (!href || isRemote(href) || !existsSync(local(href))) continue;
  if (/rel=["']?stylesheet/i.test(tag)) cssBytes += gz(read(local(href)));
  if (/rel=["']?modulepreload/i.test(tag)) jsBytes += gz(read(local(href)));
}
for (const tag of home.match(/<script\b[^>]*\bsrc=[^>]*>/gi) ?? []) {
  const src = /\bsrc=["']([^"']+)["']/i.exec(tag)?.[1];
  if (src && !isRemote(src) && existsSync(local(src)))
    jsBytes += gz(read(local(src)));
}
for (const m of home.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi))
  cssBytes += gz(m[1]);
for (const m of home.matchAll(
  /<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi,
))
  jsBytes += gz(m[1]);
if (cssBytes > CSS_BUDGET)
  failures.push(`Home CSS ${(cssBytes / 1024).toFixed(1)}KB gzip > 40KB`);
if (jsBytes > JS_BUDGET)
  failures.push(`Home JS ${(jsBytes / 1024).toFixed(1)}KB gzip > 60KB`);

if (failures.length > 0) {
  console.error(`verify-dist: ${failures.length} failure(s)`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(
  `verify-dist: all checks passed (Home CSS ${(cssBytes / 1024).toFixed(1)}KB, JS ${(jsBytes / 1024).toFixed(1)}KB gzip)`,
);
