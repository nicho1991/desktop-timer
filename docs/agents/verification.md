# UI Verification

Use this for any change that touches the window, rendering, input, tray, or the desktop install/uninstall path.

## Ask first: explicit handoff for live desktop tests

Live-display checks take over the user's desktop. Before any live GUI test on the user's display that moves or clicks the pointer, types, launches helper apps or extra windows, steals focus, or takes screenshots, the agent must ask the user for permission, state the commands and actions it will perform, and wait for an explicit handoff. Without that handoff, only headless work is allowed: builds, typecheck, lint, unit tests, and static checks.

In particular, `DISPLAY=:0 npm run smoke` drives real X11 input through `scripts/x11-input.py` (XTest): it moves and clicks the real pointer, launches the **Widget** and test windows, and can steal focus on the live session. Never run it, or call `scripts/x11-input.py` directly, unless the user has explicitly handed over the desktop for that run — ask first and wait. Isolated-display testing (Xvfb/nested display) is only an optional future spike and out of scope here; it is not a current substitute for live verification.

## Required before opening a PR

1. **After explicit handoff, run the real-input smoke on a real display.** `npm run smoke` drives the running **Widget** with real X11 input through `scripts/x11-input.py` (XTest), including clicks, dragging, and hit-testing over another window. Ask first, state the command and actions, and run it only once the user hands over the desktop, for example:
   ```sh
   DISPLAY=:0 npm run smoke
   ```
   Synthetic input through CDP bypasses X11 hit-testing and is **not** proof that clicks reach the **Widget**. Do not substitute CDP-only output for the real-input smoke.
2. **After explicit handoff, walk the real desktop journey on a real display.** Do not rely on unit tests or the smoke alone:
   - install/launch → click the **Widget** → quit → relaunch;
   - quit from both the **Widget** menu and the system tray;
   - for install/uninstall changes, run the removal path too (`npm run uninstall-desktop`) and check the launcher entry, icon, tray icon, and process are gone.
3. **Record evidence in the PR.** Include the commands run and their results (for example `npm run check` and `DISPLAY=:0 npm run smoke`), a screenshot or short GIF for any visible UI change, and any known platform limits (Wayland/XWayland, desktop environment, display scaling, or paths not exercised). If no handoff was given, record the live verification as pending under known limits instead of claiming it passed.

## Briefs and reviews

- **Implementer and spec-reviewer briefs** for UI/input work must list every user journey from the spec — launching, clicking, dragging, resetting, quitting from the **Widget** menu and the tray, removal/uninstall, and relaunching — and require evidence for each journey that applies. They must also restate the ask-first rule: no live-display GUI test, screenshot, or XTest input (`DISPLAY=:0 npm run smoke`) until the user explicitly hands over the desktop and the agent waits for the go-ahead; until then only headless checks are allowed. Time boxes, checkpoints, and timeout recovery follow `../workspace/docs/agents/delegation.md`.
- **Spec reviewers** walk those journeys against the running app or the PR's recorded demo/evidence, including exit/removal and relaunch. Reviewers must not take over the live desktop themselves without the same explicit handoff. Treat synthetic-only checks (CDP or similar) as insufficient proof of real input hit-testing.
