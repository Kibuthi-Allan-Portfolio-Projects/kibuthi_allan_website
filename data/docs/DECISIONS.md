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
