/**
 * apply-theme.ts — applies validated theme settings to <html> and keeps
 * system mode tracking `prefers-color-scheme` live.
 *
 * The pre-paint part of this logic is duplicated inline in BaseLayout's
 * <head> script (generated from the same config constants), because the
 * inline script must run before first paint and cannot import modules.
 * The inline copy is minimal; this module is the full controller used by
 * the settings panel and re-applied on `astro:page-load` (first load and
 * after every client-router swap).
 */
import {
  ALLOWED_VALUES,
  DEFAULT_SETTINGS,
  STORAGE_KEY,
} from "../../config/theme";
import type { ThemeSettings } from "../../types/theme";
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
/** Validate a parsed storage payload against the typed lists. */
export function validateSettings(raw: unknown): Partial<ThemeSettings> {
  const out: Partial<ThemeSettings> = {};
  if (!isRecord(raw)) return out;
  for (const key of Object.keys(
    ALLOWED_VALUES,
  ) as (keyof typeof ALLOWED_VALUES)[]) {
    const value = raw[key];
    if (
      typeof value === "string" &&
      (ALLOWED_VALUES[key] as readonly string[]).includes(value)
    ) {
      // Union key: TS can't narrow the write target, so go via a record.
      (out as Record<keyof ThemeSettings, string>)[key] = value;
    }
  }
  return out;
}
export function readStoredSettings(): Partial<ThemeSettings> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return {};
    return validateSettings(JSON.parse(raw));
  } catch {
    return {};
  }
}
export function saveSettings(settings: ThemeSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Private mode / storage disabled: settings stay session-only.
  }
}
function resolveMode(mode: ThemeSettings["mode"]): "dark" | "light" {
  if (mode !== "system") return mode;
  return window.matchMedia("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";
}
/** Apply settings to <html>. `mode` is stored as chosen; `data-mode` gets
 *  the resolved dark/light so CSS only handles concrete themes. */
export function applySettings(settings: ThemeSettings): void {
  const root = document.documentElement;
  const resolvedMode = resolveMode(settings.mode);
  root.dataset.mode = resolvedMode;
  root.dataset.storedMode = settings.mode; // settings panel reflects the choice
  root.dataset.accent = settings.accent;
  root.dataset.font = settings.font;
  root.dataset.shape = settings.shape;
  root.dataset.motion = settings.motion;
  root.dataset.crt = settings.crt;
}
/** What is applied now. <html> is the source of truth, so changes still
 *  accumulate when storage is unavailable. */
export function currentSettings(): ThemeSettings {
  const { dataset } = document.documentElement;
  return {
    ...DEFAULT_SETTINGS,
    ...readStoredSettings(),
    ...validateSettings({ ...dataset, mode: dataset.storedMode }),
  };
}
let watching = false;
/** Live-track the OS colour scheme while mode is "system". Binds once. */
export function watchSystemMode(): void {
  if (watching) return;
  watching = true;
  window
    .matchMedia("(prefers-color-scheme: light)")
    .addEventListener("change", () => {
      const settings = currentSettings();
      if (settings.mode === "system") applySettings(settings);
    });
}
export function resetSettings(): ThemeSettings {
  saveSettings(DEFAULT_SETTINGS);
  applySettings(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}
/** Wire the page: apply stored settings and start system tracking. */
export function initTheme(): void {
  applySettings(currentSettings());
  watchSystemMode();
}
