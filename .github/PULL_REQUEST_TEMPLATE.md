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

<!-- Commands and results, not just "tests pass". Live GUI/input/install checks default to the KDE Sandbox; host-desktop checks (including `DISPLAY=:0 npm run smoke`) are fallback only after explicit handoff/permission, so say under Known limits if live verification could not run. Live verification requires real proof: show the real interaction/state and environment, e.g.:
- `npm run check` — passed
- KDE Sandbox Desktop Timer proof — passed (attach screenshot/GIF showing the Running Capsule with elapsed time plus panel/tray; link manifest/transcript)
- Real desktop journey: install/launch → click → quit (menu and tray) → relaunch — passed
- Removal/uninstall path (when touched) — passed
Host fallback after explicit handoff: `DISPLAY=:0 npm run smoke` — passed. CDP/synthetic input alone does not prove X11 hit-testing, and weak proof (idle state, text-file wall, marker-dominated frame, missing desktop chrome) blocks the PR. -->

## Known limits

<!-- Platform/environment limits, journeys not exercised, and anything a reviewer should re-check by hand (e.g. Wayland/XWayland, display scaling, KDE version). -->

## Details

<!-- File-by-file notes, implementation decisions, risks, and follow-ups. -->

Refs #
