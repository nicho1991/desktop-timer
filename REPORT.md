# desktop_timer spec #37 — live KDE Sandbox proof (artifacts)

Commit under test: `5b531def8706cb1b0f6dfef4c6b2a46707bb235d` (desktop_timer, "Merge ticket #37 review fixes").
Sandbox: `desktop-timer-proof-37` (container `kde-sandbox-desktop-timer-proof-37`, id in `manifest.json`), 1280x800 nested sway + KWin + Plasma shell. Host desktop untouched; Sandbox stopped after the run.

## Start here
- `proof-running-capsule.png` — full 1280x800 frame, 2.6 s after **one real public `kde-harness click`** on the Idle Circle: Running Capsule with elapsed `0:00:01`, running indicator, Plasma wallpaper, bottom panel with Desktop Timer tray icon and clock. Window bounds identical to Idle (visual 232x136, input 152x100).
- `morph-strip-start.png` — vertical strip of the real 480 ms Start morph frames (widths 54 → 62 → 98 → 104 → 114 → 120 → 126 → 132 → 134 → 138 → 140 → 142 → 144 → 146 → 148 → 150 px), no black box.
- `morph-strip-reset.png` — Reset morph frames (150 → 100 → 78 → 66 → 62 → 58 → 56 → 54 px).
- `proof-quit-menu.png` / `crop-quit-menu.png` — right-click Quit menu rendered directly below the Widget.
- `proof-relaunch-idle.png` — after Quit + relaunch: Idle Circle at the remembered Position (1040, 240), elapsed zero.
- `crop-tray.png` — the Plasma system tray strip showing the Desktop Timer tray icon.
- `transcript.md` — every command and result.
- `manifest.json` — commands, numbers, environment, SHA-256 of every PNG, limitations.
- `morph-verification.json` — per-frame width and black/near-black pixel stats for all 128 morph frames.
- `smoke-output.txt` — the attempted `npm run smoke` run inside the Sandbox and where it stopped.

## Key measurements
- Idle Circle centre click → Start begins on release: first morph frame at 177 ms after the pointer request (helper acknowledged at 225 ms, i.e. release ≈ 145 ms), no 400 ms double-click wait.
- Elapsed ticks: visible elapsed text region changed 77 px between frames 1.4 s apart.
- Bounds: visual 232x136 @ (924,172), input 152x100 @ (964,212) in Idle, Running, after Reset, with the Quit menu open, and after relaunch — never resized.
- Debounce: two real clicks 110 ms apart while Idle → Start only once, stayed Running (width 54 → 150, no collapse back).
- Tray: `org.kde.StatusNotifierWatcher` owned, host `org.kde.StatusNotifierHost-102` registered, item `chrome_status_icon_1` pid = app pid, status `Active`, dbusmenu `/com/canonical/dbusmenu`; item gone after Quit.
- Quit: left click on the menu's Quit item (1020, 292) → windows gone, pid gone, tray item gone.
- Black flash: 0 pure-black and 0 near-black (max channel ≤ 12) pixels inside the 272x176 band around the Widget across all 128 morph frames (baseline Idle frame: 0).
