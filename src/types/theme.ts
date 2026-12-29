/** Theme setting types. Single source of truth for the option lists is
 *  src/config/theme.ts; these types are derived from it. */

export type ThemeMode = "dark" | "light" | "system";
export type ThemeAccent = "candy-mint" | "amber-phosphor" | "ice-cyan";
export type ThemeFont = "mono-headings" | "all-mono";
export type ThemeShape = "material" | "square" | "soft";
export type ThemeMotion = "full" | "reduced";
export type ThemeCrt = "off" | "on";

export interface ThemeSettings {
  mode: ThemeMode;
  accent: ThemeAccent;
  font: ThemeFont;
  shape: ThemeShape;
  motion: ThemeMotion;
  crt: ThemeCrt;
}

/** One setting axis as exposed to the settings panel. */
export interface ThemeOption<T extends string> {
  value: T;
  label: string;
}

export type ThemeSettingKey = keyof ThemeSettings;
