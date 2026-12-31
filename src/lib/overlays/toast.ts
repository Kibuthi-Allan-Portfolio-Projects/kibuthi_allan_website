/** Toasts: one at a time, queued. Errors persist until dismissed. */
import { animate } from "motion";
import { enter, exit } from "../motion/presence";
import { SPRINGS } from "../motion/springs";

export type ToastTone = "info" | "success" | "error";
export interface ToastOptions {
  message: string;
  tone?: ToastTone;
  action?: { label: string; run: () => void };
}
const DURATION_MS = 5000;
const SWIPE_PX = 80;
/** Written to <html> while a toast shows; fab.css lifts the FAB by it. */
const OFFSET_VAR = "--md-runtime-toast-offset";
/** Space kept between the toast and the FAB above it. */
const OFFSET_GAP_PX = 8;
const ICONS: Record<ToastTone, string> = {
  info: "i",
  success: "✓",
  error: "!",
};
const queue: ToastOptions[] = [];
let showing = false;

function setToastOffset(px: number): void {
  document.documentElement.style.setProperty(OFFSET_VAR, `${px}px`);
}
function clearToastOffset(): void {
  document.documentElement.style.removeProperty(OFFSET_VAR);
}
function button(label: string, onClick: () => void): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "md-toast__button";
  el.textContent = label;
  el.addEventListener("click", onClick);
  return el;
}
export function toast(options: ToastOptions): void {
  queue.push(options);
  next();
}
function next(): void {
  if (showing) return;
  const options = queue[0];
  if (!options) return;
  const tone = options.tone ?? "info";
  // Persistent live regions, so screen readers announce inserted text.
  const region = document.querySelector<HTMLElement>(
    `[data-toast-region="${tone === "error" ? "alert" : "status"}"]`,
  );
  if (!region) return;
  queue.shift();
  showing = true;
  const el = document.createElement("div");
  el.className = "md-toast";
  el.dataset.tone = tone;
  const icon = document.createElement("span");
  icon.className = "md-toast__icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = ICONS[tone];
  const message = document.createElement("span");
  message.className = "md-toast__message";
  message.textContent = `${tone === "error" ? "Error: " : ""}${options.message}`;
  let timer: number | undefined;
  let done = false;
  const dismiss = async () => {
    if (done) return;
    done = true;
    window.clearTimeout(timer);
    await exit(el);
    el.remove();
    showing = false;
    // Keep the FAB lifted when another toast follows straight away.
    if (queue.length === 0) clearToastOffset();
    next();
  };
  const pause = () => window.clearTimeout(timer);
  const resume = () => {
    pause();
    if (tone !== "error") timer = window.setTimeout(dismiss, DURATION_MS);
  };
  el.append(icon, message);
  const { action } = options;
  if (action)
    el.append(
      button(action.label, () => {
        action.run();
        void dismiss();
      }),
    );
  el.append(button("Dismiss", () => void dismiss()));
  el.addEventListener("pointerenter", pause);
  el.addEventListener("pointerleave", resume);
  el.addEventListener("focusin", pause);
  el.addEventListener("focusout", resume);

  // Horizontal swipe to dismiss.
  let startX: number | null = null;
  el.addEventListener("pointerdown", (event) => {
    if (event.target instanceof Element && event.target.closest("button"))
      return;
    startX = event.clientX;
    el.setPointerCapture(event.pointerId);
    pause();
  });
  el.addEventListener("pointermove", (event) => {
    if (startX !== null)
      animate(el, { x: event.clientX - startX }, { duration: 0 });
  });
  const release = (event: PointerEvent) => {
    if (startX === null) return;
    const dx = event.clientX - startX;
    startX = null;
    if (Math.abs(dx) > SWIPE_PX) void dismiss();
    else {
      animate(el, { x: 0 }, SPRINGS.snappy);
      resume();
    }
  };
  el.addEventListener("pointerup", release);
  el.addEventListener("pointercancel", release);
  region.append(el);
  // Measured once in the DOM; transforms from enter() do not change it.
  setToastOffset(el.offsetHeight + OFFSET_GAP_PX);
  void enter(el);
  resume();
}
