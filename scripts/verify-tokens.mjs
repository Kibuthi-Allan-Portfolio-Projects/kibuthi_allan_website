#!/usr/bin/env node
/**
 * verify-tokens.mjs — Phase 1 token guard.
 * Fails on:
 *   1. raw colour literals outside tokens.css / themes.css
 *   2. arbitrary Tailwind values (w-[37px])
 *   3. `dark:` variants (themes swap tokens)
 *   4. missing --md-sys-* tokens in any mode theme
 *   5. contrast below 4.5:1 for every text role/surface pair in every theme
 *      (dark, light, and each accent in both modes)
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
const ROOT = new URL("..", import.meta.url).pathname;
const TOKEN_FILES = ["src/styles/tokens.css", "src/styles/themes.css"];
const failures = [];
/* ---------- 1-3: source scan ---------- */
const colourPattern = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;
const arbitraryPattern = /[\w-]+-\[[^\]]+\]/;
const darkVariantPattern = /\bdark:[\w-]+/;
function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (["node_modules", "dist", ".astro", ".git"].includes(entry)) continue;
      walk(full, files);
    } else if (/\.(css|astro|ts)$/.test(entry)) {
      files.push(full);
    }
  }
  return files;
}
for (const file of walk(join(ROOT, "src"))) {
  const rel = relative(ROOT, file);
  if (TOKEN_FILES.includes(rel)) continue;
  const src = readFileSync(file, "utf8");
  const lines = src.split("\n");
  lines.forEach((line, i) => {
    // Strip comments before scanning so documented values don't trip the guard.
    const code = line.replace(/\/\*.*?\*\//g, "").replace(/\/\/.*/, "");
    if (colourPattern.test(code))
      failures.push(`${rel}:${i + 1} raw colour literal outside token files`);
    if (arbitraryPattern.test(code))
      failures.push(`${rel}:${i + 1} arbitrary Tailwind value`);
    if (darkVariantPattern.test(code))
      failures.push(`${rel}:${i + 1} dark: variant (themes swap tokens)`);
  });
}
/* ---------- parse themes.css + tokens.css into var maps ---------- */
const tokensCss = readFileSync(join(ROOT, "src/styles/tokens.css"), "utf8");
const themesCss = readFileSync(join(ROOT, "src/styles/themes.css"), "utf8");
/** Split CSS into [selector, body] blocks (flat file, no nesting). */
function parseBlocks(cssRaw) {
  const css = cssRaw.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  // Normalise quotes so selector matching does not depend on formatting.
  while ((m = re.exec(css)) !== null)
    blocks.push([m[1].trim().replaceAll('"', "'"), m[2]]);
  return blocks;
}
const globalVars = new Map();
for (const [sel, body] of [
  ...parseBlocks(tokensCss),
  ...parseBlocks(themesCss),
]) {
  if (sel === ":root")
    for (const [k, v] of parseDecls(body)) globalVars.set(k, v);
}
function parseDecls(body) {
  return body
    .split(";")
    .map((d) => d.split(":"))
    .filter((p) => p.length >= 2)
    .map((p) => [p[0].trim(), p.slice(1).join(":").trim()]);
}
/** Resolve var() chains against a scope: globalVars + block overrides. */
function resolve(value, scope, seen = new Set()) {
  if (seen.has(value)) return value;
  seen.add(value);
  return value.replace(/var\((--[\w-]+)\)/g, (_, name) => {
    const v = scope.get(name) ?? globalVars.get(name);
    return v ? resolve(v, scope, seen) : "";
  });
}
function themeScope(selectors) {
  const scope = new Map();
  for (const [sel, body] of parseBlocks(themesCss)) {
    if (selectors.some((s) => sel === s))
      for (const [k, v] of parseDecls(body)) scope.set(k, v);
  }
  return scope;
}
/* ---------- 4: required sys tokens in every mode theme ---------- */
const REQUIRED_SYS = [
  "color-primary",
  "color-on-primary",
  "color-primary-container",
  "color-on-primary-container",
  "color-secondary",
  "color-on-secondary",
  "color-secondary-container",
  "color-on-secondary-container",
  "color-tertiary",
  "color-on-tertiary",
  "color-error",
  "color-on-error",
  "color-background",
  "color-surface",
  "color-surface-variant",
  "color-on-surface",
  "color-on-surface-strong",
  "color-on-surface-muted",
  "color-outline",
  "color-outline-strong",
  "color-scrim",
  "color-inverse-surface",
  "color-inverse-on-surface",
  "color-inverse-primary",
  "type-label-medium",
  "gradient-metal",
  "gradient-metal-ink",
  "font-body",
  "font-mono",
  "type-display",
  "type-headline",
  "type-title",
  "type-body",
  "type-label",
  "type-code",
  "shape-small",
  "shape-medium",
  "shape-large",
  "motion-duration-short",
  "motion-duration-medium",
  "motion-duration-long",
  "motion-easing-standard",
  "motion-easing-emphasized",
  "motion-easing-spring",
];
// A renamed or missing block must fail, never silently fall back to dark.
const selectors = new Set(parseBlocks(themesCss).map(([sel]) => sel));
for (const sel of [
  "[data-mode='light']",
  "[data-accent='amber-phosphor']",
  "[data-mode='light'][data-accent='amber-phosphor']",
  "[data-accent='ice-cyan']",
  "[data-mode='light'][data-accent='ice-cyan']",
])
  if (!selectors.has(sel)) failures.push(`missing theme block ${sel}`);
const darkScope = themeScope([":root"]);
const lightScope = themeScope([":root", "[data-mode='light']"]);
for (const token of REQUIRED_SYS) {
  const name = `--md-sys-${token}`;
  for (const [label, scope] of [
    ["dark", darkScope],
    ["light", lightScope],
  ]) {
    const value = scope.get(name);
    if (!value) failures.push(`missing sys token ${name} in ${label} theme`);
    else if (resolve(value, scope) === "")
      failures.push(`unresolvable sys token ${name} in ${label} theme`);
  }
}
/* ---------- 5: contrast ---------- */
function parseColour(raw) {
  const v = raw.trim();
  let m = /^#([0-9a-f]{6})$/i.exec(v);
  if (m)
    return [
      parseInt(m[1].slice(0, 2), 16) / 255,
      parseInt(m[1].slice(2, 4), 16) / 255,
      parseInt(m[1].slice(4, 6), 16) / 255,
      1,
    ];
  m = /^rgba?\(([^)]+)\)$/i.exec(v);
  if (m) {
    const parts = m[1].split(",").map((s) => parseFloat(s.trim()));
    return [parts[0] / 255, parts[1] / 255, parts[2] / 255, parts[3] ?? 1];
  }
  return null;
}
function composite(fg, bg) {
  const a = fg[3];
  return fg.slice(0, 3).map((c, i) => c * a + bg[i] * (1 - a));
}
function luminance([r, g, b]) {
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function contrast(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
/** Text roles that sit on page surfaces, including elevated ones. */
const ON_SURFACES = [
  "color-on-surface",
  "color-on-surface-strong",
  "color-on-surface-muted",
  "color-primary",
  "color-secondary",
];
/** Error text is only placed on flat and elevation-1 surfaces
 *  (#CF6679 spec colour reaches 4.5:1 there but not on elev 2/3). */
const ERROR_MAX_ELEVATION = 1;
/** null = flat; otherwise the overlay composited onto the surface. */
const ELEVATIONS = [null, "1", "2", "3"];
/** Content colours on their own filled containers. */
const PAIRS = [
  ["color-on-primary", "color-primary"],
  ["color-on-primary-container", "color-primary-container"],
  ["color-on-secondary", "color-secondary"],
  ["color-on-secondary-container", "color-secondary-container"],
  ["color-on-tertiary", "color-tertiary"],
  ["color-on-error", "color-error"],
  ["color-on-surface", "color-surface-variant"],
  ["color-on-surface-muted", "color-surface-variant"],
  ["color-inverse-on-surface", "color-inverse-surface"],
  ["color-inverse-primary", "color-inverse-surface"],
];
const ACCENTS = [
  "",
  "[data-accent='amber-phosphor']",
  "[data-accent='ice-cyan']",
];
for (const accent of ACCENTS) {
  const accentLabel = accent || "candy-mint";
  for (const [mode, base] of [
    ["dark", darkScope],
    ["light", lightScope],
  ]) {
    const scope = new Map(base);
    if (accent)
      for (const [sel, body] of parseBlocks(themesCss)) {
        if (sel === `[data-mode='light']${accent}` && mode === "light")
          for (const [k, v] of parseDecls(body)) scope.set(k, v);
        if (sel === accent && mode === "dark")
          for (const [k, v] of parseDecls(body)) scope.set(k, v);
      }
    const colour = (name) =>
      parseColour(resolve(scope.get(`--md-sys-${name}`) ?? "", scope));
    const check = (fgName, bg, where) => {
      const fg = colour(fgName);
      if (!fg || !bg) {
        failures.push(
          `cannot parse ${fgName} on ${where} in ${mode}/${accentLabel}`,
        );
        return;
      }
      const ratio = contrast(fg[3] < 1 ? composite(fg, bg) : fg, bg);
      if (ratio < 4.5)
        failures.push(
          `contrast ${ratio.toFixed(2)}:1 < 4.5:1 for ${fgName} on ${where} in ${mode}/${accentLabel}`,
        );
    };
    for (const surface of ["color-background", "color-surface"])
      for (const level of ELEVATIONS) {
        let bg = colour(surface);
        if (bg && level) {
          const tint = colour(`color-surface-elev-${level}`);
          bg = tint ? [...composite(tint, bg), 1] : null;
        }
        for (const fgName of ON_SURFACES)
          check(fgName, bg, `${surface} elev ${level ?? 0}`);
        if (Number(level ?? 0) <= ERROR_MAX_ELEVATION)
          check("color-error", bg, `${surface} elev ${level ?? 0}`);
      }
    for (const [fgName, bgName] of PAIRS) check(fgName, colour(bgName), bgName);
  }
}
if (failures.length > 0) {
  console.error(`verify-tokens: ${failures.length} failure(s)`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log("verify-tokens: all checks passed");
