/**
 * panel.ts: controller for .md-panel (<dialog> + showModal()).
 * Close routes: Close button, Esc, scrim, browser Back, drag down (compact).
 * showModal() provides the focus trap and makes the page inert.
 * Each controller owns an AbortController; under <ClientRouter /> the
 * astro:before-swap abort tears every listener down with the old DOM.
 */
import { animate } from "motion";
import { SPRINGS, prefersReducedMotion } from "../motion/springs";
const DISMISS_VELOCITY = 500; // px/s
const DISMISS_FRACTION = 0.4; // of sheet height
const isCompact = () => !window.matchMedia("(min-width: 37.5rem)").matches;
function offscreen(panel: HTMLElement): { x?: number; y?: number } {
  return isCompact() ? { y: panel.offsetHeight } : { x: panel.offsetWidth };
}
export function initPanel(
  panel: HTMLDialogElement,
  trigger: HTMLElement,
  onOpen?: () => void,
): void {
  if (panel.dataset.ready) return;
  panel.dataset.ready = "true";
  let closing = false;
  const controller = new AbortController();
  const { signal } = controller;
  // Abandon the panel when the client router replaces the document; the
  // listeners would otherwise leak and stack up on every navigation.
  document.addEventListener("astro:before-swap", () => controller.abort(), {
    signal,
    once: true,
  });
  const open = async () => {
    if (panel.open) return;
    onOpen?.();
    // Park the sheet off-screen BEFORE showModal(): the first paint must
    // never show it at rest, or it flashes before the spring starts.
    animate(panel, offscreen(panel), { duration: 0 });
    panel.showModal();
    history.pushState({ panel: panel.id }, "");
    // data-visible (and so the scrim fade) starts on the next frame, after
    // the starting styles have applied, so the scrim transitions in.
    requestAnimationFrame(() => {
      if (!panel.open) return; // closed again within the same frame
      panel.setAttribute("data-visible", "");
    });
    if (prefersReducedMotion()) {
      animate(panel, { x: 0, y: 0 }, { duration: 0 });
      await animate(panel, { opacity: [0, 1] }, { duration: 0.1 });
      return;
    }
    const from = offscreen(panel);
    await animate(
      panel,
      from.y !== undefined
        ? { x: 0, y: [from.y, 0], opacity: 1 }
        : { x: [from.x ?? 0, 0], y: 0, opacity: 1 },
      SPRINGS.gentle,
    );
  };
  const close = async (velocity = 0, fromHistory = false) => {
    if (!panel.open || closing) return;
    closing = true;
    panel.removeAttribute("data-visible");
    if (prefersReducedMotion())
      await animate(panel, { opacity: 0 }, { duration: 0.1 });
    else
      await animate(panel, offscreen(panel), { ...SPRINGS.gentle, velocity });
    panel.close(); // the browser returns focus to the trigger
    closing = false;
    if (!fromHistory && history.state?.panel === panel.id) history.back();
  };
  trigger.addEventListener("click", () => void open(), { signal });
  panel
    .querySelector("[data-panel-close]")
    ?.addEventListener("click", () => void close(), { signal });
  panel.addEventListener(
    "cancel",
    (event) => {
      event.preventDefault();
      void close();
    },
    { signal },
  );
  // A click whose target is the dialog itself landed on the backdrop.
  panel.addEventListener(
    "click",
    (event) => {
      if (event.target === panel) void close();
    },
    { signal },
  );
  window.addEventListener("popstate", () => void close(0, true), { signal });
  // Drag only from the handle/header, so body scrolling never fights it.
  const grip = panel.querySelector<HTMLElement>("[data-panel-drag]");
  let drag: { start: number; y: number; t: number; v: number } | null = null;
  grip?.addEventListener(
    "pointerdown",
    (event) => {
      if (!isCompact()) return;
      if (event.target instanceof Element && event.target.closest("button"))
        return;
      grip.setPointerCapture(event.pointerId);
      drag = { start: event.clientY, y: 0, t: event.timeStamp, v: 0 };
    },
    { signal },
  );
  grip?.addEventListener(
    "pointermove",
    (event) => {
      if (!drag) return;
      const raw = event.clientY - drag.start;
      const y = raw < 0 ? -Math.sqrt(-raw) * 2 : raw; // rubber-band past the top
      const dt = event.timeStamp - drag.t;
      if (dt > 0) drag.v = ((y - drag.y) / dt) * 1000;
      drag.y = y;
      drag.t = event.timeStamp;
      animate(panel, { y }, { duration: 0 });
    },
    { signal },
  );
  const release = () => {
    if (!drag) return;
    const { y, v } = drag;
    drag = null;
    if (v > DISMISS_VELOCITY || y > panel.offsetHeight * DISMISS_FRACTION)
      void close(v);
    else animate(panel, { y: 0 }, { ...SPRINGS.gentle, velocity: v });
  };
  grip?.addEventListener("pointerup", release, { signal });
  grip?.addEventListener("pointercancel", release, { signal });
}
