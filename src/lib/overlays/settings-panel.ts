/**
 * settings-panel.ts — controller for the settings overlay.
 * Bottom sheet on compact, side sheet/panel on medium+ (CSS handles the
 * placement); this module owns state, focus trapping and keyboard operability.
 */

import {
  applySettings,
  currentSettings,
  resetSettings,
  saveSettings,
} from "../theme/apply-theme";
import { DEFAULT_SETTINGS, STORAGE_KEY } from "../../config/theme";
import type { ThemeSettings } from "../../types/theme";

const FOCUSABLE =
  'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

export function initSettingsPanel(): void {
  const panel = document.getElementById("settings-panel");
  const scrim = document.getElementById("settings-scrim");
  const openButton = document.querySelector<HTMLButtonElement>(
    "[data-open-settings]",
  );
  if (!panel || !scrim || !openButton) return;

  let lastFocused: Element | null = null;

  const open = () => {
    lastFocused = document.activeElement;
    // <aside role="dialog">, not <dialog>: CSS keys off the [open] attribute.
    panel.setAttribute("open", "");
    scrim.hidden = false;
    panel.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    document.addEventListener("keydown", onKeydown);
  };

  const close = () => {
    panel.removeAttribute("open");
    scrim.hidden = true;
    document.removeEventListener("keydown", onKeydown);
    if (lastFocused instanceof HTMLElement) lastFocused.focus();
  };

  const onKeydown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      close();
      return;
    }
    if (event.key !== "Tab") return;
    // Focus trap
    const focusable = panel.querySelectorAll<HTMLElement>(FOCUSABLE);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  openButton.addEventListener("click", open);
  scrim.addEventListener("click", close);
  panel
    .querySelector<HTMLButtonElement>("[data-close-settings]")
    ?.addEventListener("click", close);

  // Setting changes: radio group per axis, value in data-setting-key.
  panel.addEventListener("change", (event) => {
    const input =
      event.target instanceof HTMLInputElement ? event.target : null;
    const key = input?.dataset.settingKey as keyof ThemeSettings | undefined;
    if (!input || !key) return;
    const settings = currentSettings();
    // Union key: TS can't narrow the write target, so go via a record.
    // Values come from radios generated off the allowed lists, so a plain
    // string write is safe here.
    (settings as Record<keyof ThemeSettings, string>)[key] = input.value;
    saveSettings(settings);
    applySettings(settings);
  });

  panel
    .querySelector<HTMLButtonElement>("[data-reset-theme]")
    ?.addEventListener("click", () => {
      resetSettings();
      // Re-sync the radios with the defaults.
      for (const input of panel.querySelectorAll<HTMLInputElement>(
        "input[data-setting-key]",
      )) {
        const key = input.dataset.settingKey as keyof ThemeSettings;
        input.checked = DEFAULT_SETTINGS[key] === input.value;
      }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_SETTINGS));
      } catch {
        /* storage unavailable: session-only */
      }
    });
}
