/**
 * flip.ts — FLIP helpers (spec section 6): grow-into / shrink-out-of a
 * trigger, and list reflow after a filter or reorder.
 * Only transform and opacity are animated; never layout properties.
 *
 * Sibling compensation: revealing or hiding an element reflows its
 * container instantly, which reads as a pop. When the caller hands the
 * reveal/hide step to the helper (`reveal` / `hide` callbacks), the
 * displaced siblings are FLIP-compensated: they are translated from their
 * old rects and spring back with the same gentle spring, so the whole
 * container moves as one motion. Callers that reveal or hide themselves
 * keep the old pop behaviour (back-compat).
 *
 * Interruption: a running animation on an element is stopped and the next
 * one starts from the element's current computed transform, so an
 * interrupted motion continues from where it is instead of jumping. The
 * `motion` package does not expose spring velocity on stop(), so "keep
 * velocity" is approximated as positional continuity (DECISIONS 12).
 *
 * Reduced motion: a fade of at most 100 ms — no travel, no scale, and no
 * sibling compensation (the reflow snaps, which is the point).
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
/** Siblings that share the element's container (its reflow neighbours). */
function reflowNeighbours(el: HTMLElement): HTMLElement[] {
  const parent = el.parentElement;
  if (!parent) return [];
  return [...parent.children].filter(
    (n): n is HTMLElement => n !== el && n instanceof HTMLElement,
  );
}
/**
 * Stop any in-flight animations on the neighbours and clear leftover
 * transforms, so the before-rects are measured from real layout.
 */
function resetNeighbours(el: HTMLElement): HTMLElement[] {
  const neighbours = reflowNeighbours(el);
  for (const n of neighbours) {
    stopRunning(n);
    n.style.transform = "";
  }
  return neighbours;
}
type Rects = Map<HTMLElement, DOMRect>;
function measure(els: HTMLElement[]): Rects {
  return new Map(els.map((n) => [n, n.getBoundingClientRect()]));
}
/**
 * Animate the neighbours from their pre-reflow rects to the current
 * layout, so they glide into the space the element now occupies.
 */
function compensate(neighbours: HTMLElement[], before: Rects, after: Rects) {
  const jobs: Promise<void>[] = [];
  for (const n of neighbours) {
    const a = before.get(n);
    const b = after.get(n);
    if (!a || !b) continue;
    const dx = a.left - b.left;
    const dy = a.top - b.top;
    if (dx === 0 && dy === 0) continue;
    jobs.push(
      run(n, { x: [dx, 0], y: [dy, 0] }, { ...SPRINGS.gentle }).then(() => {
        n.style.transform = "";
      }),
    );
  }
  return jobs;
}
/**
 * Grow `el` from `trigger`: it starts on the trigger rectangle and springs
 * to its own position and size.
 *
 * Pass `reveal` when the element is still hidden (`hidden` attribute or
 * equivalent); the helper records the sibling layout, reveals, and
 * compensates the siblings so they glide aside instead of popping. Without
 * `reveal` the element must already be visible and siblings are not
 * compensated. Resolves when everything has settled.
 */
export async function growFrom(
  el: HTMLElement,
  trigger: HTMLElement,
  reveal?: () => void,
): Promise<void> {
  if (prefersReducedMotion()) {
    reveal?.();
    await run(el, { opacity: [0, 1] }, FADE);
    return;
  }
  const neighbours = reveal ? resetNeighbours(el) : [];
  const before = reveal ? measure(neighbours) : null;
  reveal?.();
  const after = before ? measure(neighbours) : null;
  const jobs = before && after ? compensate(neighbours, before, after) : [];
  const cur = currentTransform(el);
  const atRest = cur.x === 0 && cur.y === 0 && cur.scale === 1;
  const from = atRest ? alignTransform(el, trigger, cur) : cur;
  jobs.push(
    run(
      el,
      {
        x: [from.x, 0],
        y: [from.y, 0],
        scale: [from.scale, 1],
        opacity: [0, 1],
      },
      SPRINGS.gentle,
    ),
  );
  await Promise.all(jobs);
}
const nextFrame = () =>
  new Promise<void>((r) => requestAnimationFrame(() => r()));

function releaseHeld(els: HTMLElement[]): void {
  for (const n of els) {
    stopRunning(n);
    n.style.transform = "";
    animate(n, { x: 0, y: 0 }, { duration: 0 }); // reset motion's own value
  }
}
/**
 * Shrink `el` back onto `trigger` and fade it out. The caller hides or
 * removes the element afterwards — or passes `hide`, and the helper does
 * it once the motion settles, having first translated the siblings onto
 * the layout the container will have without the element, so they glide
 * closed in step with the shrink instead of popping when it ends.
 * Resolves when everything has settled.
 */
export async function shrinkTo(
  el: HTMLElement,
  trigger: HTMLElement,
  hide?: (el: HTMLElement) => void,
): Promise<void> {
  if (prefersReducedMotion()) {
    await run(el, { opacity: 0 }, FADE);
    hide?.(el);
    return;
  }
  const to = alignTransform(el, trigger, currentTransform(el));
  const neighbours = hide ? resetNeighbours(el) : [];
  const atRest = measure(neighbours);
  // Measure the layout without the element by hiding it invisibly (it
  // stays rendered for the shrink animation, so not `hidden`).
  const future: Rects | null = hide
    ? (() => {
        const display = el.style.display;
        el.style.display = "none";
        const rects = measure(neighbours);
        el.style.display = display;
        return rects;
      })()
    : null;
  const jobs: Promise<void>[] = [];
  // Siblings pre-translated onto the future layout. Their compensation
  // transforms are NOT cleared when each animation settles: clearing early
  // snaps them back to the current layout while the element still occupies
  // its space. They are held until after `hide()` runs.
  const hold: HTMLElement[] = [];
  if (future) {
    for (const n of neighbours) {
      const a = atRest.get(n);
      const b = future.get(n);
      if (!a || !b) continue;
      const dx = b.left - a.left;
      const dy = b.top - a.top;
      if (dx === 0 && dy === 0) continue;
      hold.push(n);
      jobs.push(run(n, { x: [0, dx], y: [0, dy] }, { ...SPRINGS.gentle }));
    }
  }
  jobs.push(
    run(el, { x: to.x, y: to.y, scale: to.scale, opacity: 0 }, SPRINGS.gentle),
  );
  await Promise.all(jobs);
  await nextFrame(); // let motion flush its final frame first
  hide?.(el);
  releaseHeld(hold); // same task as hide(): no frame shows one without the other
  for (const n of hold) n.style.transform = "";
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
