# tvOS icons

Optional artwork for your own use. Git ignores everything here except this file, so
keep a copy of `drawn/` somewhere safe.

- `npm run icons` downloads the wide TV icons of the apps listed in
  `src/platform/app-icons.json` that have an App Store id.
- `npm run logos` downloads the channel logos listed in `src/platform/channels.json`.
- `drawn/<name>.svg` holds hand-drawn icons. They win over downloads. Each is a
  450x270 SVG with `data-top` and `data-bottom` for the background colours.

An app without either gets a tvOS-shaped tile made from its own icon.
