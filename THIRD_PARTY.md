# Third‑party assets and code

This project bundles or adapts the following. Each keeps its own licence.

## Fonts (to be added in the foundation phase)

- **Inter** — © The Inter Project Authors. SIL Open Font License 1.1.
  UI text. "Inter" is a Reserved Font Name.
- **Noto Sans Khmer** — © The Noto Project Authors. SIL Open Font License 1.1.
  Khmer channel and programme names.

We do **not** use Apple's SF Pro / SF Compact (licence forbids embedding in software
and use on non‑Apple systems) nor SF Symbols.

## Icons (to be added in the foundation phase)

- **Phosphor Icons** — © Phosphor Icons. MIT License.
  Chosen for its weight/fill range, which reads closest to the system style we emulate.

## Code adapted

- Liquid‑glass refraction math is informed by the MIT‑licensed
  `archisvaze/liquid-glass` and `liquidglass.dev` projects. Our implementation is a
  re‑expression for a baked‑bitmap pipeline (see `src/engine/glass.ts`), not a copy.
- The reversible home‑takeover approach (config keys + on‑boot watcher) follows
  patterns documented by community projects (`clean-tv-home`, AeroTizen, and others).
  Our implementation is original.

## Trademarks

"Apple", "tvOS", "Samsung", "Tizen" and related marks belong to their owners. This
project is independent and unaffiliated, and references them only descriptively.
