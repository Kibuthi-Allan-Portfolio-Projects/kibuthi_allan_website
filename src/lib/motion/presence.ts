/**
 * Shared presence helpers: nothing pops in or out.
 * Elements are never hidden by CSS alone, so content survives without JS.
 */
import { animate } from "motion";
import { SPRINGS, prefersReducedMotion } from "./springs";
const FADE = { duration: 0.1 } as const;
export async function enter(el: HTMLElement): Promise<void> {
  await (prefersReducedMotion()
    ? animate(el, { opacity: [0, 1] }, FADE)
    : animate(el, { opacity: [0, 1], y: [16, 0] }, SPRINGS.snappy));
}
/** Resolves after the exit finishes; remove the element then. */
export async function exit(el: HTMLElement): Promise<void> {
  await (prefersReducedMotion()
    ? animate(el, { opacity: 0 }, FADE)
    : animate(el, { opacity: 0, y: 16 }, SPRINGS.snappy));
}
