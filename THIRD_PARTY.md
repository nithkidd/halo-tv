# Third‑party assets and code

This project bundles or adapts the following. Each keeps its own licence.

## Fonts

- **Inter** — © The Inter Project Authors. SIL Open Font License 1.1.
  UI text. "Inter" is a Reserved Font Name.
- **Noto Sans Khmer** — © The Noto Project Authors. SIL Open Font License 1.1.
  Khmer channel and programme names.

Apple's SF Pro and New York are **not** distributed here. A local build uses the
owner's own copies if they are placed in `fonts-local/`, which git ignores.

## Icons

- **Phosphor Icons** — © Phosphor Icons. MIT License.
  Chosen for its weight/fill range, which reads closest to the system style we emulate.

tvOS app icons are **not** distributed here either; `npm run icons` downloads them to
the git-ignored `icons-local/` for the owner's own use. They belong to their owners.

## Photos

- **Autumn** wallpaper (`src/photos/autumn.jpg`, cropped and darkened) — Aaron Burden, CC0 1.0.
  https://commons.wikimedia.org/wiki/File:Aerial_view_of_a_forest_road_(Unsplash).jpg

Screen saver (`src/photos/*.webp`, cropped, brightness changed):

- `forest` — Aaron Burden, CC0 1.0; the same photo as Autumn.
- `golden` — Aaron Burden, CC0 1.0. https://commons.wikimedia.org/wiki/File:Autumn_trees_near_asphalt_road_(Unsplash).jpg
- `peaks` — Teddy Kelley, CC0 1.0. https://commons.wikimedia.org/wiki/File:MountainsWithStars.jpg
- `lake` — Andrew Coelho, CC0 1.0. https://commons.wikimedia.org/wiki/File:Milky_Way_Lake_Mountains_(Unsplash).jpg
- `river` — BLM Oregon & Washington, public domain. https://commons.wikimedia.org/wiki/File:Clackamas_Wild_%26_Scenic_River_(47952591306).jpg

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
