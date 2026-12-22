# Project Halo

A tvOS‑style home experience for Samsung Tizen TVs — built to run as the screen you
see at power‑on and when you press Home, without replacing Tizen and without root.

> Target device: **Samsung UA43BU8100KXXT** (2022, Tizen 6.5, Chromium 85).
> Halo is an independent, non‑commercial project. It is **not** affiliated with or
> endorsed by Apple or Samsung, and this repository contains no Apple fonts,
> icons, artwork or branding. "tvOS" is referenced only to describe the visual style being emulated.

## What it is

- A single, lightweight web app (TypeScript → one classic script, no framework) that
  renders a Liquid‑Glass‑style Home, Live TV, Control Center, Search, Settings and
  screensaver, driven entirely by the TV remote.
- A **platform layer** that isolates every Tizen API behind one interface, with a
  **mock** implementation so the whole UI runs — and is testable — in a laptop browser.
- A reversible, no‑root **home takeover** (config keys + a watcher service) with a
  one‑step restore back to Samsung Smart Hub.

## Preview on your laptop (no TV needed)

```bash
npm install
npm run dev        # then open http://localhost:5173
npm run check      # types, Chromium 85 guardrail, unit tests
npm run shots      # walks through the preview and saves screenshots
```

| Remote | Laptop |
|---|---|
| Arrows | Arrow keys |
| OK | Enter |
| Hold OK (rearrange apps) | Hold Enter |
| Back | Backspace or Escape |
| CH up / down | Page Up / Page Down |
| Channel numbers | Number keys (99 shows the no-signal screen) |
| Guide (channel list) / Info | G / I |

For SF Pro run `npm run fonts` (see `fonts-local/README.md`); for tvOS app icons run
`npm run icons`, and for channel logos `npm run logos` (see `icons-local/README.md`).

## Build for the TV

```bash
npm run tv -- 192.168.0.10   # the TV's address; builds, signs, installs and opens Halo
```

This needs Samsung's Tizen Studio, Developer Mode on the TV, and a Samsung certificate
profile called `Halo` that includes the TV's id. Halo is installed as an ordinary app and
can be deleted like one. Signing material is **never** committed — see `.gitignore`.

## Status

Early scaffolding. See the approved plan and `docs/` for the phased roadmap:
Phase 0 (on‑TV probe) → Foundation → Takeover + Home → Live TV → the rest.

## Safety

Nothing in the laptop preview touches a TV. On the TV, no firmware is modified; every
system setting we change is backed up first and restorable. See `docs/RESTORE.md`
(added in the takeover phase).

## Licence

Code: MIT (see `LICENSE`). Bundled third‑party fonts and icons keep their own licences;
see `THIRD_PARTY.md`.
