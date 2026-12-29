/** Wires the settings controls; panel behaviour lives in panel.ts. */
import {
  applySettings,
  currentSettings,
  resetSettings,
  saveSettings,
  validateSettings,
} from "../theme/apply-theme";
import { initPanel } from "./panel";
export function initSettingsPanel(): void {
  const panel = document.getElementById("settings-panel");
  const trigger = document.querySelector<HTMLElement>("[data-open-settings]");
  if (!(panel instanceof HTMLDialogElement) || !trigger) return;
  if (panel.dataset.ready) return;
  /** Make the radios reflect what is actually applied. */
  const sync = () => {
    const settings = currentSettings();
    for (const input of panel.querySelectorAll<HTMLInputElement>(
      "input[data-setting-key]",
    )) {
      const key = input.dataset.settingKey as keyof typeof settings;
      input.checked = settings[key] === input.value;
    }
  };
  initPanel(panel, trigger, sync);
  sync();
  panel.addEventListener("change", (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.dataset.settingKey)
      return;
    const settings = {
      ...currentSettings(),
      ...validateSettings({ [input.dataset.settingKey]: input.value }),
    };
    saveSettings(settings);
    applySettings(settings);
  });
  panel.querySelector("[data-reset-theme]")?.addEventListener("click", () => {
    resetSettings();
    sync();
  });
}
