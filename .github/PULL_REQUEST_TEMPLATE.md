## How to try it

<!-- Lead with a runnable demo, not a file tree. Give the shortest path from a fresh checkout to the running app, e.g.:
npm install
npm run start
  Or for the installed desktop path:
npm install
npm run build
npm run install-desktop
  Then launch Desktop Timer from the KDE application launcher.
Add the exact steps and what the reviewer should see. -->

## Screenshot / GIF

<!-- For any visible UI change, attach a screenshot or short GIF of the real running app showing the change (before/after when useful). Say what it shows. Write N/A only if the change has no visible UI. -->

## Verification evidence

<!-- Commands and results, not just "tests pass". Live-display checks take over the user's desktop and require explicit handoff/permission first; do not run them without the user's go-ahead, and say under Known limits if no handoff was given. After explicit handoff, for window/input changes include the real-input smoke on a real display, e.g.:
- `npm run check` — passed
- `DISPLAY=:0 npm run smoke` — passed
- Real desktop journey: install/launch → click → quit (menu and tray) → relaunch — passed
- Removal/uninstall path (when touched) — passed
CDP/synthetic input alone does not prove X11 hit-testing. -->

## Known limits

<!-- Platform/environment limits, journeys not exercised, and anything a reviewer should re-check by hand (e.g. Wayland/XWayland, display scaling, KDE version). -->

## Details

<!-- File-by-file notes, implementation decisions, risks, and follow-ups. -->

Refs #
