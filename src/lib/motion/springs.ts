/** Spring tokens (spec section 6). Starting values: tune on a real phone. */
export const SPRINGS = {
  snappy: { type: "spring", stiffness: 500, damping: 38, mass: 1 },
  gentle: { type: "spring", stiffness: 260, damping: 30, mass: 1 },
  expressive: { type: "spring", stiffness: 180, damping: 20, mass: 1 },
} as const;
/** True when the OS or the in-app setting asks for less motion. */
export function prefersReducedMotion(): boolean {
  return (
    document.documentElement.dataset.motion === "reduced" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
