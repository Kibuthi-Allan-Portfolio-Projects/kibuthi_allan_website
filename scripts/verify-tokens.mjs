#!/usr/bin/env node
/**
 * verify-tokens.mjs — token guard.
 * Fails on:
 *   1. raw colour literals outside tokens.css / themes.css
 *   2. arbitrary Tailwind values (w-[37px])
 *   3. `dark:` variants (themes swap tokens)
 *   4. missing --md-sys-* tokens in any mode theme
 *   5. contrast below 4.5:1 for every text role/surface pair in every theme
 *      (dark, light, and each accent in both modes)
 *   6. contrast below 3:1 for non-text roles (outlines, focus ring, field
 *      underline) on every surface and elevation
 *   7. contrast below 4.5:1 for the metal-gradient ink on every gradient stop
 *   8. Tailwind default type / shadow utilities in class attributes
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
const ROOT = new URL("..", import.meta.url).pathname;
const TOKEN_FILES = ["src/styles/tokens.css", "src/styles/themes.css"];
const failures = [];
/* ---------- 1-3, 8: source scan ---------- */
const colourPattern = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;
const arbitraryPattern = /[\w-]+-\[[^\]]+\]/;
const darkVariantPattern = /\bdark:[\w-]+/;
/** Type and elevation come from tokens, never from Tailwind's default scales. */
const defaultUtilityPattern =
  /(?<![\w-])(?:text-(?:xs|sm|base|lg|xl|[2-9]xl)|shadow(?:-(?:xs|sm|md|lg|xl|2xl|inner|none))?|font-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black)|leading-\w+|tracking-\w+)(?![\w-])/;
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
    if (
      rel.endsWith(".astro") &&
      /\bclass(?::list)?=/.test(code) &&
      defaultUtilityPattern.test(code)
    )
      failures.push(
        `${rel}:${i + 1} Tailwind default type/shadow utility (use tokens)`,
      );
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
  "color-divider",
  "color-scrim",
  "color-inverse-surface",
  "color-inverse-on-surface",
  "color-inverse-primary",
  "gradient-metal",
  "gradient-metal-ink",
  "font-body",
  "font-mono",
  "type-display",
  "type-headline",
  "type-title",
  "type-title-medium",
  "type-title-small",
  "type-body",
  "type-body-medium",
  "type-body-small",
  "type-label",
  "type-label-medium",
  "type-label-small",
  "type-code",
  "shape-small",
  "shape-medium",
  "shape-large",
  "shadow-fab",
  "shadow-fab-hover",
  "shadow-fab-pressed",
  "motion-duration-short",
  "motion-duration-medium",
  "motion-duration-long",
  "motion-easing-standard",
  "motion-easing-emphasized",
  "motion-easing-spring",
  "press-scale",
  "press-scale-fab",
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
/* ---------- 5-7: contrast ---------- */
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
/** Non-text roles (WCAG 1.4.11, 3:1): borders, focus ring, indicators. */
const UI_ON_SURFACES = [
  "color-outline",
  "color-outline-strong",
  "color-secondary",
  "color-primary",
  "color-error",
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
/** Field underline, focus underline and error underline on the field fill. */
const UI_PAIRS = [
  ["color-outline", "color-surface-variant"],
  ["color-primary", "color-surface-variant"],
  ["color-error", "color-surface-variant"],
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
    // Mirror the real cascade: the plain accent block applies in BOTH modes
    // (same specificity as [data-mode='light'], later in the file); the
    // light-specific block then overrides it. Anything the plain block sets
    // and the light block forgets leaks into light mode and is caught below.
    if (accent) {
      for (const [sel, body] of parseBlocks(themesCss))
        if (sel === accent)
          for (const [k, v] of parseDecls(body)) scope.set(k, v);
      if (mode === "light")
        for (const [sel, body] of parseBlocks(themesCss))
          if (sel === `[data-mode='light']${accent}`)
            for (const [k, v] of parseDecls(body)) scope.set(k, v);
    }
    const colour = (name) =>
      parseColour(resolve(scope.get(`--md-sys-${name}`) ?? "", scope));
    const check = (fgName, bg, where, min = 4.5) => {
      const fg = colour(fgName);
      if (!fg || !bg) {
        failures.push(
          `cannot parse ${fgName} on ${where} in ${mode}/${accentLabel}`,
        );
        return;
      }
      const ratio = contrast(fg[3] < 1 ? composite(fg, bg) : fg, bg);
      if (ratio < min)
        failures.push(
          `contrast ${ratio.toFixed(2)}:1 < ${min}:1 for ${fgName} on ${where} in ${mode}/${accentLabel}`,
        );
    };
    for (const surface of ["color-background", "color-surface"])
      for (const level of ELEVATIONS) {
        let bg = colour(surface);
        if (bg && level) {
          const tint = colour(`color-surface-elev-${level}`);
          bg = tint ? [...composite(tint, bg), 1] : null;
        }
        const where = `${surface} elev ${level ?? 0}`;
        for (const fgName of ON_SURFACES) check(fgName, bg, where);
        for (const fgName of UI_ON_SURFACES) check(fgName, bg, where, 3);
        if (Number(level ?? 0) <= ERROR_MAX_ELEVATION)
          check("color-error", bg, where);
      }
    for (const [fgName, bgName] of PAIRS) check(fgName, colour(bgName), bgName);
    for (const [fgName, bgName] of UI_PAIRS)
      check(fgName, colour(bgName), bgName, 3);
    /* Ink on every stop of the metal gradient (primary button, FAB). */
    const ink = colour("gradient-metal-ink");
    const gradient = resolve(scope.get("--md-sys-gradient-metal") ?? "", scope);
    const stops = gradient.match(/#[0-9a-f]{6}/gi) ?? [];
    if (!ink || stops.length === 0)
      failures.push(`cannot read metal gradient in ${mode}/${accentLabel}`);
    else
      for (const stop of stops) {
        const ratio = contrast(ink, parseColour(stop));
        if (ratio < 4.5)
          failures.push(
            `contrast ${ratio.toFixed(2)}:1 < 4.5:1 for gradient-metal-ink on stop ${stop} in ${mode}/${accentLabel}`,
          );
      }
  }
}
if (failures.length > 0) {
  console.error(`verify-tokens: ${failures.length} failure(s)`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log("verify-tokens: all checks passed");
