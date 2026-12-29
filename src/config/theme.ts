/** Author-defined theme presets (Guide §4.2). "Configurable theme" means
 *  choosing among these — there is no free colour picker and no runtime
 *  colour derivation. Defaults come first in every list. */

import type {
  ThemeAccent,
  ThemeCrt,
  ThemeFont,
  ThemeMode,
  ThemeMotion,
  ThemeOption,
  ThemeSettings,
  ThemeShape,
} from "../types/theme";

export const MODE_OPTIONS: readonly ThemeOption<ThemeMode>[] = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
  { value: "system", label: "System" },
] as const;

export const ACCENT_OPTIONS: readonly ThemeOption<ThemeAccent>[] = [
  { value: "candy-mint", label: "Candy Mint" },
  { value: "amber-phosphor", label: "Amber Phosphor" },
  { value: "ice-cyan", label: "Ice Cyan" },
] as const;

export const FONT_OPTIONS: readonly ThemeOption<ThemeFont>[] = [
  { value: "mono-headings", label: "Mono headings + Roboto body" },
  { value: "all-mono", label: "All mono" },
] as const;

export const SHAPE_OPTIONS: readonly ThemeOption<ThemeShape>[] = [
  { value: "material", label: "Material (2/4/8dp)" },
  { value: "square", label: "Square (0)" },
  { value: "soft", label: "Soft (4/8/12dp)" },
] as const;

export const MOTION_OPTIONS: readonly ThemeOption<ThemeMotion>[] = [
  { value: "full", label: "Full" },
  { value: "reduced", label: "Reduced" },
] as const;

export const CRT_OPTIONS: readonly ThemeOption<ThemeCrt>[] = [
  { value: "off", label: "Off" },
  { value: "on", label: "On" },
] as const;

export const DEFAULT_SETTINGS: ThemeSettings = {
  mode: "dark",
  accent: "candy-mint",
  font: "mono-headings",
  shape: "material",
  motion: "full",
  crt: "off",
};

/** Every setting axis, in panel order. The mapped type keeps each
 *  group's options tied to its own setting's value type. */
type SettingGroup = {
  [K in keyof ThemeSettings]: {
    key: K;
    label: string;
    options: readonly ThemeOption<ThemeSettings[K]>[];
  };
}[keyof ThemeSettings];

export const SETTING_GROUPS: readonly SettingGroup[] = [
  { key: "mode", label: "Mode", options: MODE_OPTIONS },
  { key: "accent", label: "Accent", options: ACCENT_OPTIONS },
  { key: "font", label: "Font", options: FONT_OPTIONS },
  { key: "shape", label: "Shape", options: SHAPE_OPTIONS },
  { key: "motion", label: "Motion", options: MOTION_OPTIONS },
  { key: "crt", label: "CRT effects", options: CRT_OPTIONS },
];

/** Allowed values per data-<key> attribute — used by the inline script to
 *  reject anything unexpected in storage before it reaches <html>. */
export const ALLOWED_VALUES: Record<keyof ThemeSettings, readonly string[]> = {
  mode: MODE_OPTIONS.map((o) => o.value),
  accent: ACCENT_OPTIONS.map((o) => o.value),
  font: FONT_OPTIONS.map((o) => o.value),
  shape: SHAPE_OPTIONS.map((o) => o.value),
  motion: MOTION_OPTIONS.map((o) => o.value),
  crt: CRT_OPTIONS.map((o) => o.value),
};

export const STORAGE_KEY = "kaw-theme";
