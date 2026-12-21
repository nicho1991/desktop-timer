# Desktop Timer

Desktop Timer is a small always-on-top desktop **Widget** for KDE Plasma that shows how long you have been sitting at the computer in one stretch. It is deliberately quiet: no sounds, no notifications, no accounts, and no network activity. It stays above other windows and on every virtual desktop, including over fullscreen applications, so you can check **Elapsed** out of the corner of your eye and notice when it is time to take a break. While it runs it also keeps a small **Tray** icon in the KDE system tray so you can **Quit** at any time.

## Behaviour and gestures

The **Timer** has two states, **Idle** and **Running**.

- In **Idle** the **Widget** is a compact 56px **Circle** with an **Accent**-coloured **Start icon**. A single click triggers **Start** on pointer release: the **Widget** begins a smooth 480ms **Morph** into the **Capsule**, which shows **Elapsed** as `H:MM:SS` beside the pulsing **Running indicator**.
- While **Running**, **Elapsed** is real wall-clock time since **Start**, so it stays accurate through screen lock, suspend, and sleep. A single click while **Running** triggers **Reset** on pointer release, returning the **Widget** to the **Idle** **Circle** with **Elapsed** at zero after the collapse **Morph** finishes.
- Double-clicking has no special meaning. After each accepted **Start** or **Reset**, a fixed **Debounce** interval (the KDE double-click interval, defaulting to 400ms) ignores further clicks without extending that interval, so the first click acts immediately and an accidental double tap cannot immediately toggle the **Timer** again.
- Pressing and holding without moving is a **Hold** and changes nothing in either state. Pressing, holding, and moving is a **Drag**: it moves the **Widget** anywhere on the desktop in either state and never changes the **Timer**. A cancelled press also changes nothing.
- The **Widget** keeps its fixed **Anchor** through every **Morph** in a constant-size **Visual window** and **Input window**: neither window resizes on **Start**, **Reset**, or menu open/close, so there is no black-box flash. The **Input window** uses its shape alone to keep the **Capsule** area clickable during any **Morph**, shrink to the **Circle** hit area only once the **Widget** is fully **Idle**, and add the **Quit** menu rectangle while the menu is open. The transparent margin and the **Visual window** stay **Click-through**.
- The **Widget** follows the system light and dark colour scheme and the KDE **Accent**. Its idle hover scale (160ms) and **Running indicator** pulse (1.8s) are unchanged, and reduced motion disables the 480ms **Morph** while preserving **Start**, **Reset**, and the correct hit area.
- Launching the **Widget** again while it is already running does not open a second one.
- Every launch leaves the **Timer** **Idle** with **Elapsed** at zero. The **Timer**'s state and **Elapsed** are never saved between launches.
- The **Widget** adds no autostart entry, so it appears only when you launch it. While it runs, the **Tray** sits in the KDE system tray; its menu has **Quit**.

## Quit

There are two ways to take the running **Widget** down:

- Right-click the **Widget** and choose **Quit** from its menu.
- Choose **Quit** from the **Tray** menu in the KDE system tray.

Either way the **Widget** and **Tray** disappear and the process exits cleanly. The next launch starts **Idle** at zero **Elapsed** in the remembered **Position**. The **Tray** and the right-click **Quit** menu are deliberate controls that override the original issue #2 no-tray / no-extra-chrome requirement; see [ADR-0002](docs/adr/0002-two-window-input-shield-and-tray.md).

## Requirements

- Linux with KDE Plasma (the **Widget** reads KDE settings and targets the Plasma desktop; other desktops are not supported)
- Node.js 22 or newer
- npm
- An X11 session, or a Wayland session with XWayland (see [XWayland on Wayland](#xwayland-on-wayland))

Electron is installed by `npm install`; you do not need to install it separately.

## Install

1. Clone the repository and open a terminal in the checkout.
2. Install the dependencies with `npm install`.
3. Build the **Widget** with `npm run build`.
4. Register the KDE application launcher entry and the application icon with `npm run install-desktop`.
5. Launch **Desktop Timer** from the KDE application launcher.
6. Pin it once: right-click **Desktop Timer** in the application launcher and choose **Pin to Task Manager** (KDE labels the **Dock**'s pin target "Task Manager"). From then on, launch **Desktop Timer** from the pinned **Dock** icon.

The launcher entry points at your local checkout with absolute paths, so launching from the KDE application launcher runs the build in that checkout. The pinned **Dock** icon is a launcher only: while **Desktop Timer** runs, the **Widget** adds no separate **Dock** entry and stays out of the window switcher, and **Quit** stays in the **Tray** menu and the **Widget**'s right-click menu. The launcher installs its icon under the unique name `sitting-timer` in your local hicolor scalable application icon theme directory, so KDE icon lookup cannot mistake it for a Breeze icon, and its launcher entry names that installed file by absolute path (`Icon=~/.local/share/icons/hicolor/scalable/apps/sitting-timer.svg`, expanded). Plasma then reads the installed SVG directly instead of resolving an icon theme name. When the KDE tools are available, the installer validates the launcher entry, refreshes the KDE menu cache so the entry and its icon appear promptly, and refreshes the GTK icon cache for the hicolor theme with `gtk-update-icon-cache`. A running Plasma shell only scans icon directories that existed when it started, so when the installed hicolor icon directory is newer than a running `plasmashell` for the same data home, the installer restarts `plasma-plasmashell.service` with `systemctl --user`, and prints `systemctl --user restart plasma-plasmashell.service` by hand when that restart is unavailable. Steady-state installs, installs into a temporary `XDG_DATA_HOME`, and uninstalls leave the running shell alone.

The installed application icon draws the **Widget**'s **Idle** **Circle**: a light **Surface** disc (`#fcfcfc`) with a dark outline and the **Accent**-coloured **Start icon** in the centre. It ships with the Breeze fallback **Accent**, `#3daee9`, because a static icon cannot follow the KDE **Accent**; the dark outline keeps the disc and the **Start icon** legible on light and dark Plasma panels.

If the checkout moves, run `npm run install-desktop` again so the launcher entry points at the new location. If you update the checkout in place, run `npm run build` again; the launcher entry keeps pointing at the same checkout. Installation never creates an autostart entry, so **Desktop Timer** runs only when you launch it.

You can also run the **Widget** directly from the checkout without installing the launcher entry by running `npm start`.

## Uninstall

If **Desktop Timer** is running, quit it first: right-click the **Widget** and choose **Quit**, or use **Quit** in the **Tray** menu. Then run `npm run uninstall-desktop` from the checkout. This removes the KDE application launcher entry and the installed application icon, including the `desktop-timer.svg` icon left in that directory by earlier installers, refreshes the KDE menu cache and, when `gtk-update-icon-cache` is available, the GTK icon cache, and leaves other launcher entries and icons untouched. A pinned **Dock** icon is not removed automatically; unpin it from its context menu if you no longer want it. It is safe to run when **Desktop Timer** is not installed. Since nothing is added to autostart, there is nothing else to remove.

## Where your Position is stored

The **Widget** remembers only its **Position** — where the **Anchor** sits on the desktop — in `position.json` in Electron's per-user application data directory, which on Linux is `~/.config/Desktop Timer/position.json`. If there is no saved **Position**, or the saved one is no longer on a connected display, the **Widget** uses the **Default position**: horizontally centred at 40 percent of the primary display's work area. The **Timer**'s state and **Elapsed** are never stored, so every launch leaves the **Timer** **Idle** with **Elapsed** at zero.

## KDE settings

- **Accent**: read from `AccentColor` in the `[General]` group of `~/.config/kdeglobals`. Both a hex value and an `R,G,B` triplet are accepted. When the key is missing or cannot be parsed, the **Widget** falls back to the Breeze light **Accent**, `#3daee9`. The **Accent** colours the **Start icon** and the **Running indicator**.
- **Debounce**: the KDE double-click interval is read from `DoubleClickInterval` in the `[KDE]` group of `~/.config/kdeglobals`, in milliseconds, defaulting to 400 when the key is missing or cannot be parsed. That one interval is the fixed **Debounce** after each accepted **Start** or **Reset**, during which further clicks are ignored without extending it, and the threshold at which pressing without moving becomes a **Hold** rather than a click.
- Light and dark appearance follows the system colour scheme.

## XWayland on Wayland

On a Wayland session the **Widget** runs through XWayland. This keeps always-on-top, all-desktops, fullscreen visibility, dragging, and the transparent padding that passes clicks through to the desktop beneath reliable under KWin. No configuration is needed; the **Widget** pins itself to XWayland when it launches.

## Development

CI runs `npm ci`, `npm run check`, and `npm run build` on every pull request and push to `main` through GitHub Actions (`.github/workflows/ci.yml`). CI has no X11 display or KDE Plasma session, so it cannot prove real-display behaviour such as always-on-top, tray icon registration, accent colours, or X11 input. Running `npm run smoke` locally against a real X11/KDE session remains the UI gate for UI changes.

Live-display GUI checks take over the user's desktop and require explicit handoff. Before running anything that moves or clicks the real pointer, types, launches helper apps or extra windows, steals focus, or takes screenshots — including `DISPLAY=:0 npm run smoke` and XTest input through `scripts/x11-input.py` — an agent must ask the user for permission, state the commands and actions, and wait for an explicit go-ahead. Until then, stay with headless checks such as `npm run check` and `npm run build`.

Use `npm run check` to run the full local check: type checking, linting, formatting check, and unit tests. Each step is also available on its own:

- `npm run typecheck` — type-check the main process, renderer, and tests.
- `npm run lint` — run ESLint with strict and type-aware rules.
- `npm run format` — format the code with Prettier.
- `npm run format:check` — check formatting without changing files.
- `npm run test` — run the unit tests with Vitest.
- `npm run build` — compile the application and copy static renderer assets.
- `npm start` — build and run the **Widget**.
- `npm run smoke` — run the GUI smoke check against the current X display, for example `DISPLAY=:0 npm run smoke`. **Requires explicit handoff / permission:** it drives real X11 input through `scripts/x11-input.py` (XTest) on the live desktop, moving and clicking the real pointer and opening **Widget** and test windows, so run it only after the user explicitly hands over the desktop. It needs `DISPLAY`, `npm`, `xprop`, `gdbus`, `python3` with `libX11` and `libXtst` (for real X11 input through `scripts/x11-input.py`), the local Electron binary, and a Plasma session with `org.kde.StatusNotifierWatcher` available on the session bus. Missing prerequisites fail loudly with the exact missing item instead of skipping checks, and the run ends with an explicit ran/skipped summary. The check proves single-click **Start** and **Reset**, the fixed **Debounce**, **Hold**/**Drag** no-ops, **Click-through** outside the shaped **Input window**, the fixed **Visual**/**Input** bounds and shape changes, the 480ms **Morph**, the **Quit** menu from the **Input window**, and tray Quit. It activates tray Quit through the StatusNotifierItem `dbusmenu` interface rather than clicking the rendered tray popup. Because both **Widget** windows are unmanaged, a raised override-redirect window could still cover the **Widget**; the smoke check covers a raised normal window and lists this as a known limitation rather than a silent skip.
- `npm run check` — typecheck, lint, format check, and tests in one command.
- `npm run install-desktop` — install the KDE application launcher entry and application icon for this checkout.
- `npm run uninstall-desktop` — remove the KDE application launcher entry and application icon.

## Architecture and documentation

- [GLOSSARY.md](GLOSSARY.md) defines the domain vocabulary used in code, tests, and docs, including **Dock**, **Tray**, **Quit**, **Morph**, **Visual window**, and **Input window**.
- [docs/adr/0001-electron-and-typescript.md](docs/adr/0001-electron-and-typescript.md) records the Electron and TypeScript stack choice.
- [docs/adr/0002-two-window-input-shield-and-tray.md](docs/adr/0002-two-window-input-shield-and-tray.md) records the two-window input shield and the **Tray**/**Quit** override. Its override of the original issue #2 no-tray requirement is intentional and must not be revived.
- [docs/adr/0003-constant-size-windows-and-shape-only-input.md](docs/adr/0003-constant-size-windows-and-shape-only-input.md) records the fixed-size **Visual window** and **Input window** bounds and the shape-only **Input window** hit area that supersede ADR-0002's per-state window bounds and resizing.

## License

Desktop Timer is released under the MIT License. See [LICENSE](LICENSE). Copyright (c) 2026 Nicholas Ladefoged.
