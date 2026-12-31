/**
 * flip.ts — FLIP helpers (spec section 6): grow-into / shrink-out-of a
 * trigger, and list reflow after a filter or reorder.
 * Only transform and opacity are animated; never layout properties.
 *
 * Interruption: a running animation on an element is stopped and the next
 * one starts from the element's current computed transform, so an
 * interrupted motion continues from where it is instead of jumping. The
 * `motion` package does not expose spring velocity on stop(), so "keep
 * velocity" is approximated as positional continuity (DECISIONS 12).
 *
 * Reduced motion: a fade of at most 100 ms — no travel, no scale
 * (flipList leaves moved children in place; enter/exit already fade).
 */
import { animate } from "motion";

import { enter, exit } from "./presence";
import { prefersReducedMotion, SPRINGS } from "./springs";

const FADE = { duration: 0.1 } as const;

type Controls = ReturnType<typeof animate>;

/** Animations in flight, so a new one can stop and replace the old. */
const running = new WeakMap<HTMLElement, Controls>();

function stopRunning(el: HTMLElement): void {
  const prev = running.get(el);
  if (prev) {
    prev.stop();
    running.delete(el);
  }
}

/** Run an animation, replacing any in-flight one on the same element. */
async function run(
  el: HTMLElement,
  keyframes: Parameters<typeof animate>[1],
  options: Parameters<typeof animate>[2],
): Promise<void> {
  stopRunning(el);
  const controls = animate(el, keyframes, options);
  running.set(el, controls);
  try {
    await controls.finished;
  } finally {
    if (running.get(el) === controls) running.delete(el);
  }
}

/** Current translate and scale from the computed transform matrix. */
function currentTransform(el: HTMLElement): {
  x: number;
  y: number;
  scale: number;
} {
  const t = getComputedStyle(el).transform;
  if (!t || t === "none") return { x: 0, y: 0, scale: 1 };
  const m = new DOMMatrixReadOnly(t);
  return { x: m.e, y: m.f, scale: Math.hypot(m.a, m.b) || 1 };
}

/**
 * Transform that lines the element up with the trigger (centres aligned,
 * scaled to the trigger width). Correct for an element that is already
 * mid-flight, because scale-about-centre keeps the rendered centre at
 * layout centre + translate.
 */
function alignTransform(
  el: HTMLElement,
  trigger: HTMLElement,
  cur: { x: number; y: number; scale: number },
): { x: number; y: number; scale: number } {
  const a = el.getBoundingClientRect();
  const b = trigger.getBoundingClientRect();
  const layoutWidth = a.width / cur.scale;
  return {
    x: b.left + b.width / 2 - (a.left + a.width / 2) + cur.x,
    y: b.top + b.height / 2 - (a.top + a.height / 2) + cur.y,
    scale: Math.max(b.width / layoutWidth, 0.05),
  };
}

/**
 * Grow `el` from `trigger`: it starts on the trigger rectangle and springs
 * to its own position and size. Call after the element is visible (it may
 * have been hidden with the `hidden` attribute). Resolves when settled.
 */
export function growFrom(el: HTMLElement, trigger: HTMLElement): Promise<void> {
  if (prefersReducedMotion()) return run(el, { opacity: [0, 1] }, FADE);
  const cur = currentTransform(el);
  const atRest = cur.x === 0 && cur.y === 0 && cur.scale === 1;
  const from = atRest ? alignTransform(el, trigger, cur) : cur;
  return run(
    el,
    { x: [from.x, 0], y: [from.y, 0], scale: [from.scale, 1], opacity: [0, 1] },
    SPRINGS.gentle,
  );
}

/**
 * Shrink `el` back onto `trigger` and fade it out. Resolves when settled;
 * the caller hides or removes the element afterwards.
 */
export function shrinkTo(el: HTMLElement, trigger: HTMLElement): Promise<void> {
  if (prefersReducedMotion()) return run(el, { opacity: 0 }, FADE);
  const to = alignTransform(el, trigger, currentTransform(el));
  return run(
    el,
    { x: to.x, y: to.y, scale: to.scale, opacity: 0 },
    SPRINGS.gentle,
  );
}

/**
 * Record the children of `container`, run `mutate()` (a filter or reorder),
 * then animate every moved child from its old rect with the snappy spring.
 *
 * Added children get `enter()`; children to remove must NOT be removed by
 * `mutate()` — mark them with `data-flip-exit` instead. They play `exit()`
 * and are removed only after it resolves.
 *
 * Reduced motion: enter/exit fade in place and moved children snap.
 */
export async function flipList(
  container: HTMLElement,
  mutate: () => void | Promise<void>,
): Promise<void> {
  const children = [...container.children] as HTMLElement[];
  const before = new Map(
    children.map((el) => [el, el.getBoundingClientRect()]),
  );
  await mutate();
  const reduced = prefersReducedMotion();
  const jobs: Promise<void>[] = [];
  for (const [el, rect] of before) {
    if (!container.contains(el)) continue;
    if (el.dataset.flipExit !== undefined) {
      delete el.dataset.flipExit;
      jobs.push(exitAndRemove(el));
      continue;
    }
    if (reduced) continue;
    const after = el.getBoundingClientRect();
    const dx = rect.left - after.left;
    const dy = rect.top - after.top;
    if (dx === 0 && dy === 0) continue;
    jobs.push(
      run(el, { x: [dx, 0], y: [dy, 0] }, SPRINGS.snappy).then(() => {
        el.style.transform = "";
      }),
    );
  }
  const next = [...container.children] as HTMLElement[];
  for (const el of next)
    if (!before.has(el) && el.dataset.flipExit === undefined)
      jobs.push(enter(el));
  await Promise.all(jobs);
}

async function exitAndRemove(el: HTMLElement): Promise<void> {
  await exit(el);
  el.remove();
}
