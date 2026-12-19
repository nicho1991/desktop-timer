# UI Verification

Use this for any change that touches the window, rendering, input, tray, or the desktop install/uninstall path.

## Required before opening a PR

1. **Run the real-input smoke on a real display.** `npm run smoke` drives the running **Widget** with real X11 input through `scripts/x11-input.py` (XTest), including clicks, dragging, and hit-testing over another window. Run it against a live display, for example:
   ```sh
   DISPLAY=:0 npm run smoke
   ```
   Synthetic input through CDP bypasses X11 hit-testing and is **not** proof that clicks reach the **Widget**. Do not substitute CDP-only output for the real-input smoke.
2. **Walk the real desktop journey on a real display.** Do not rely on unit tests or the smoke alone:
   - install/launch → click the **Widget** → quit → relaunch;
   - quit from both the **Widget** menu and the system tray;
   - for install/uninstall changes, run the removal path too (`npm run uninstall-desktop`) and check the launcher entry, icon, tray icon, and process are gone.
3. **Record evidence in the PR.** Include the commands run and their results (for example `npm run check` and `DISPLAY=:0 npm run smoke`), a screenshot or short GIF for any visible UI change, and any known platform limits (Wayland/XWayland, desktop environment, display scaling, or paths not exercised).

## Briefs and reviews

- **Implementer and spec-reviewer briefs** for UI/input work must list every user journey from the spec — launching, clicking, dragging, resetting, quitting from the **Widget** menu and the tray, removal/uninstall, and relaunching — and require evidence for each journey that applies. Time boxes, checkpoints, and timeout recovery follow `docs/agents/delegation.md`.
- **Spec reviewers** walk those journeys against the running app or the PR's recorded demo/evidence, including exit/removal and relaunch. Treat synthetic-only checks (CDP or similar) as insufficient proof of real input hit-testing.
