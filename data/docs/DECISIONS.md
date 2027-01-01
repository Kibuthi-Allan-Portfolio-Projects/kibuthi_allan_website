# Decisions

Each entry: what was decided, why, and where it lives. Entries marked
"Check" are enforced by `scripts/verify-tokens.mjs`.

## 1. Muted text on light theme is 60% black

- **Decision:** `--md-sys-color-on-surface-muted` is `rgba(0, 0, 0, 0.6)`.
- **Why:** The Guide's 54% fails the 4.5:1 contrast minimum on the darkest
  light surface (elevation 3).
- **Where:** `src/styles/themes.css`, `[data-mode="light"]` block.
- **Check:** Contrast guard for muted text on every surface and elevation.

## 2. Dark error colour stays at the spec value `#CF6679`

- **Decision:** Dark error is `#CF6679` (spec §4.1), not the Guide's `#B00020`.
- **Why:** `#B00020` is too low in contrast on the `#121212` background.
- **Limit:** Error text must not sit on elevation 2 or 3 surfaces. It passes
  4.5:1 only on flat and elevation-1 surfaces.
- **Where:** `src/styles/themes.css`, `:root` block.
- **Check:** Error contrast is tested on flat and elevation-1 surfaces only.

## 3. Motion durations and easing follow the Guide

- **Decision:** Short 200ms, medium 300ms, long 375ms. Standard easing is
  `cubic-bezier(0.4, 0, 0.2, 1)`.
- **Why:** Spec §6 says state-change motion uses the Guide's values.
- **Scope:** These cover state changes. Spatial motion (sheets, toasts,
  presence) uses the spring tokens in `src/lib/motion/springs.ts`, which the
  spec sets separately.
- **Where:** `src/styles/tokens.css`, motion refs.

## 4. Accent presets also change the metal gradient and snackbar colours

- **Decision:** Each accent (Amber Phosphor, Ice Cyan) overrides the metallic
  gradient, its ink colour and the inverse primary, as well as the primary roles.
- **Why:** Without this, the filled button and toast keep the mint colouring
  while the rest of the UI switches accent.
- **Where:** `src/styles/themes.css`, accent preset blocks.

## 5. Dark elevation steps are spaced further apart than the Guide's

- **Decision:** Dark surface overlays are 5%, 9% and 13% white for elevation
  1, 2 and 3. The Guide lists 5%, 7% and 8%.
- **Why:** At 7% and 8%, cards at elevation 2 and 3 look almost identical on
  a phone screen.
- **Where:** `src/styles/tokens.css`, `--md-ref-elevation-*`.
- **Light theme:** Unchanged. Its steps are 4%, 6% and 8% black.
- **Check:** Contrast guard runs at every elevation, with the new values.

## 6. Accent presets also re-point secondary and tertiary

- **Decision:** Amber Phosphor uses Ice Cyan as secondary and Candy Mint as
  tertiary. Ice Cyan uses Candy Mint as tertiary. In light mode, each accent
  also swaps `surface-variant` to its own 50 step.
- **Why:** With amber primary and secondary both `amber-300`, links, focus ring,
  selected chips and the tonal button were indistinguishable. Light mode kept
  mint-tinted fields under the other accents.
- **Rule:** A dark accent block also applies in light mode, so each property it
  sets must be set again in its light block.
- **Where:** `src/styles/themes.css`, accent preset blocks.
- **Check:** The guard merges the dark accent block, then the light block, as
  the cascade does.

## 7. Outline roles are component boundaries and must reach 3:1

- **Decision:** Dark outline is 40% white (strong 60%). Light outline is 50%
  black (strong 60%). New `--md-sys-color-divider` (12%, the Guide's value) is
  decorative only.
- **Why:** The old 24% and 22% gave about 2.1:1 and 1.7:1. Outlined chips and
  the text-field underline are component boundaries (WCAG 1.4.11).
- **Where:** `src/styles/themes.css`; text-field underline in
  `src/styles/components/text-field.css`.
- **Check:** 3:1 for outline, outline-strong, secondary (focus ring), primary
  and error on every surface and elevation; outline, primary and error on
  `surface-variant`.

## 8. Ice Cyan gradient ink is `ice-950`

- **Decision:** New `--md-ref-palette-ice-950` (`#00202a`) is the ink on the
  Ice Cyan gradient.
- **Why:** `ice-900` on the `ice-500` stop is 3.65:1, below 4.5:1 for the
  14px button label.
- **Where:** `src/styles/tokens.css`, `src/styles/themes.css`.
- **Check:** Ink contrast against every stop of the metal gradient, in every
  theme.

## 9. FAB position, z-index scale and toast offset

- **Decision:** The FAB is `Fab.astro` with its CSS in `fab.css`. On compact it
  rests above the bottom nav and lifts by `--md-runtime-toast-offset`, which
  `toast.ts` writes while a toast shows. From medium it sits in the corner
  (toasts are bottom-left there). Z-index values are tokens: app bar and bottom
  nav 10, FAB 20, toaster 30, CRT 50.
- **Why:** The FAB used the bottom-nav offset at every width and a compact toast
  covered it. The Guide lists z-index as a token category.
- **Left as is:** The skip link keeps its literal `z-index: 100` in `base.css`.
- **Where:** `src/components/ui/Fab.astro`, `src/styles/components/fab.css`,
  `src/lib/overlays/toast.ts`, `src/styles/tokens.css`.

## 10. Tailwind's default type and shadow scales are removed

- **Decision:** `--text-*`, `--font-weight-*`, `--leading-*`, `--tracking-*`
  and the shadow namespaces are reset in `@theme inline`. Type and elevation
  come from tokens only. Layout (`.md-container`, `.md-grid`) and long-form
  (`.md-prose`) primitives were added, plus the Guide's remaining type slots.
- **Why:** `text-xl` or `shadow-lg` could bypass the tokens.
- **Where:** `src/styles/app.css`, `src/styles/components/layout.css` and
  `prose.css`, `src/styles/themes.css`.
- **Check:** The guard flags those utilities in `class` attributes of `.astro`
  files.

## 11. The build runs the guards

- **Decision:** `pnpm run build` ends with `verify` (`verify:dist` and
  `verify:tokens`). Lefthook runs the token guard on commit and the full build
  on push.
- **Where:** `package.json`, `lefthook.yml`, `scripts/verify-dist.mjs`.

## 12. Press feedback is a token; FLIP helpers live in `flip.ts`

- **Decision:** `--md-sys-press-scale` (0.97) and
  `--md-sys-press-scale-fab` (0.94) are tokens in `themes.css`; both are
  forced to 1 under `[data-motion="reduced"]` and under the OS
  reduced-motion floor in `motion.css`. `:active` applies the token on
  `.md-button`, `button.md-chip` and `.md-card--interactive`; the FAB keeps
  its own token instead of the former `0.94` literal. The FLIP helpers
  `growFrom`, `shrinkTo` and `flipList` live in `src/lib/motion/flip.ts`:
  the gentle spring for grow/shrink, the snappy spring for list reflow,
  `enter`/`exit` for list additions and removals.
- **Why:** Spec section 6 requires press feedback and grow-into /
  grow-out-of. Tokens keep Reduced motion a single switch instead of a rule
  per component; the card's press feedback works on touch, so it sits
  outside the hover query.
- **Deviation (smallest safe):** "Keep velocity when interrupted" is
  implemented as positional continuity — a running animation is stopped and
  the next one starts from the element's current transform. The `motion`
  package does not expose spring velocity on `stop()`, so a true velocity
  hand-off is not reachable without replacing the animation engine. Visually
  the difference shows only as a restart of the spring from the current
  position, never a jump.
- **Where:** `src/styles/themes.css`, `src/styles/motion.css`,
  `src/styles/components/{button,chip,card,fab}.css`,
  `src/lib/motion/flip.ts`.
- **Check:** Both tokens are in `REQUIRED_SYS`; a missing press token fails
  `verify:tokens`.
