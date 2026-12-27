# UI Verification

Use this for any change that touches the window, rendering, input, tray, or the desktop install/uninstall path.

## Live testing: KDE Sandbox by default

Live GUI, input-injection, and install checks use the KDE Sandbox by default: `../pocockpit/tools/kde-sandbox/kde-harness`, following `../docs/agents/live-desktop-testing.md` and `../pocockpit/docs/agents/kde-sandbox.md`. The Sandbox gives a Nested Desktop with the Plasma panel/tray while leaving the host desktop, config, and input devices untouched; earlier Xvfb/nested-display restrictions for live checks no longer apply. The toolset ships a generic clean Fedora 43 KDE desktop proof (`../pocockpit/tools/kde-sandbox/proofs/kde-desktop.py`) that launches no app; drive Desktop Timer journeys through the harness.

Host desktop is fallback only: for host-specific or OS-level claims the Sandbox cannot prove, or when the Sandbox cannot run (missing rootless Podman or `/dev/dri/renderD128`). Fallback still requires explicit handoff and the host safety rules in `../docs/agents/live-desktop-testing.md`. Before any live GUI test on the user's display that moves or clicks the pointer, types, launches helper apps or extra windows, steals focus, or takes screenshots, the agent must ask the user for permission, state the commands and actions it will perform, and wait for an explicit handoff. Without that handoff, only headless work is allowed: builds, typecheck, lint, unit tests, and static checks.

`DISPLAY=:0 npm run smoke` drives real X11 input through `scripts/x11-input.py` (XTest): it moves and clicks the real pointer, launches the **Widget** and test windows, and can steal focus on the live session. It is a host-desktop fallback check, not the default, and is not guaranteed to work unchanged in the Sandbox. Never run it, or call `scripts/x11-input.py` directly, unless the user has explicitly handed over the desktop for that run — ask first and wait. Use Sandbox/harness proof where applicable.

## Required before opening a PR

1. **Run live checks in the KDE Sandbox by default.** Use the harness to exercise real input, hit-testing, and state. `npm run smoke` drives the running **Widget** with real X11 input through `scripts/x11-input.py` (XTest), including clicks, dragging, and hit-testing over another window, but it is a host-desktop fallback: ask first, state the command and actions, and run it only once the user explicitly hands over the desktop, for example:
   ```sh
   DISPLAY=:0 npm run smoke
   ```
   Synthetic input through CDP bypasses X11 hit-testing and is **not** proof that clicks reach the **Widget**. Do not substitute CDP-only output for real input.
2. **Walk the real desktop journey.** Do not rely on unit tests or the smoke alone. Run it in the Sandbox by default; host desktop only after explicit handoff and the host safety rules in `../docs/agents/live-desktop-testing.md`:
   - install/launch → click the **Widget** → quit → relaunch;
   - quit from both the **Widget** menu and the system tray;
   - for install/uninstall changes, run the removal path too (`npm run uninstall-desktop`) and check the launcher entry, icon, tray icon, and process are gone.
3. **Record real proof in the PR per `../docs/agents/proof-and-review.md`.** Include exact commands and results (for example `npm run check` and the Sandbox proof), a screenshot or short GIF showing the real interaction/state (for example the Running Capsule with elapsed time plus panel/tray where relevant) and environment, manifest/transcript or key artifacts, and known platform limits (Wayland/XWayland, desktop environment, display scaling, or paths not exercised). Weak proof (idle state, text-file wall, marker-dominated frame, or missing desktop chrome) blocks the PR; do not claim live verification without real proof. If no Sandbox run and no handoff were possible, record the missing live verification as a known limit instead of claiming it passed.

## Briefs and reviews

- **Implementer and spec-reviewer briefs** for UI/input work must list every user journey from the spec — launching, clicking, dragging, resetting, quitting from the **Widget** menu and the tray, removal/uninstall, and relaunching — and require evidence for each journey that applies. They must also restate the live-testing rule: live checks default to the KDE Sandbox; host-desktop fallback (including `DISPLAY=:0 npm run smoke` and XTest input) requires explicit user handoff and the host safety rules in `../docs/agents/live-desktop-testing.md`, and the agent waits for the go-ahead; until then only headless checks are allowed. Time boxes, checkpoints, and timeout recovery follow `../docs/agents/delegation.md`.
- **Spec reviewers** walk those journeys against the running app or the PR's recorded demo/evidence, including exit/removal and relaunch, and apply the human-acceptance test in `../docs/agents/proof-and-review.md`: weak proof (idle state, text-file wall, marker-dominated frame, or missing desktop chrome) is a blocking finding. Reviewers must not take over the host desktop themselves without the same explicit handoff; use the KDE Sandbox by default. Treat synthetic-only checks (CDP or similar) as insufficient proof of real input hit-testing.
