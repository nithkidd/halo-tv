# tvOS icons

Optional artwork for your own use. Git ignores everything here except this file, so
keep a copy of `drawn/` somewhere safe.

- `npm run icons` downloads the wide TV icons of the apps listed in
  `src/platform/app-icons.json` that have an App Store id.
- `npm run logos` downloads the channel logos listed in `src/platform/channels.json`.
- `my-channels.json` names the channels of an antenna or cable that sends no names, by
  number: `{"7": "ctn"}`. The names are the ids in `channels.json`. The Rename tab of the
  channel list does the same on the TV.
- `my-order.json` renumbers channels: `[61, 49]` makes the station on 61 number 1 and the
  one on 49 number 2. `my-channels.json` keeps using the station's own numbers.
- `my-physical.json` gives those numbers' physical channels (`ptc` in Tizen's channel list):
  `{"61": 7795}`. With it, another TV on the same cable shows the same names and order.
- `drawn/<name>.svg` holds hand-drawn icons. They win over downloads. Each is a
  450x270 SVG with `data-top` and `data-bottom` for the background colours.

An app without either gets a tvOS-shaped tile made from its own icon.
