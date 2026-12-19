# Two-window input shield and Tray Quit override

## Context

The **Widget** has to receive real X11 pointer input, not only synthetic DevTools events. Clicks on the visible **Circle** or **Capsule** must take precedence over whatever is beneath it, including a raised normal window, while clicks on the transparent shadow margin around the **Widget** must fall through to the desktop underneath instead of performing **Start**. The **Widget** is pointer-only, stays above fullscreen windows on every virtual desktop, and stays out of the taskbar and window switcher.

The first single-window implementation started with `setIgnoreMouseEvents(true)` and polled `screen.getCursorScreenPoint()` every 10 ms to decide when to accept input. Under KDE Wayland/XWayland that Electron API is unsupported or stale once the window ignores input, so the X11 input shape stayed empty `(0,0,1,1)` and every real click passed through forever. The CDP-driven smoke check could not see this because synthetic `Input.dispatchMouseEvent` bypasses X11 hit-testing.

The PR #12 review also reported that once the **Timer** was **Running** there was no way to remove the **Widget** again, and required toolbar/system tray access. That contradicts issue #2, whose story 41 asks for "no tray icon, no extra chrome" and whose Out of Scope section lists "A tray icon". That requirement is overridden here on the user's review (see [Override of issue #2](#override-of-issue-2)).

## Decision

The **Widget** is rendered by two frameless, transparent Electron `BrowserWindow`s sharing one fixed **Anchor**:

1. **Visual window** (`src/renderer/`) draws the **Circle** or **Capsule**, **Surface**, border, shadow, **Start icon**, **Running indicator**, and **Elapsed** inside a 136×136 (**Idle**) or 232×136 (**Running**) window with a 40px transparent shadow margin. It is permanently click-through with `setIgnoreMouseEvents(true)`, so its padding never intercepts input.
2. **Input window** (`src/input/`) is transparent and covers exactly the visible shape: 56×56 over the **Circle** or 152×56 over the **Capsule**. It uses `setShape()` with `widgetShapeRects`, a per-pixel-row mask of the rounded shape, so pointer input only lands on the visible shape and everything outside passes through. It receives real pointer down/move/up/cancel/enter/leave events and forwards them over IPC to the **Widget** renderer, where the existing pure timer state machine decides **Start**, **Reset**, **Drag**, and **Hold**.

The **Input window** is moved and reshaped with the **Visual window** on every **Start**, **Reset**, and **Drag**, and is created after the **Visual window** so it sits above it among unmanaged windows. Right-clicking opens an in-window menu with **Quit**: the **Input window** grows to include the menu rectangle and adds that rectangle to its shape. Both windows are `focusable: false` on Linux so KWin leaves them unmanaged: they stay above fullscreen windows, appear on all workspaces, never enter the taskbar or window switcher, and never steal focus from the active application. They are shown inactive once both pages are ready, and a second launch only re-shows the existing pair.

### Tray and Quit

A **Tray** icon (`assets/tray-icon.png`) is created with Electron `Tray` while the app runs, showing the **Desktop Timer** tooltip in the KDE system tray with a menu containing **Quit**. Right-clicking the **Widget** also opens its own **Quit** menu. Both paths call `app.quit()`: `before-quit` destroys the **Tray**, both windows tear down together, and the process ends cleanly. The next launch starts **Idle** at zero **Elapsed** in the remembered **Position**.

## Override of issue #2

This decision overrides issue #2 story 41 and the Out of Scope bullet "A tray icon". The original no-tray / no-extra-chrome requirement must not be revived: the review required a reachable way to remove the running **Widget**, and the **Tray** icon plus the right-click **Quit** menu are the intended controls. The rest of the silence contract is unchanged: no sounds, no notifications, no autostart, no accounts, and no network activity. The visible **Widget** face still carries no extra chrome; the **Tray** and the right-click menu are shown only as controls.

If a future change proposes removing the **Tray** or the right-click **Quit** path to satisfy issue #2 story 41, it conflicts with this ADR and needs a new ADR that explicitly supersedes this one.

## Rejected alternatives

- **Single click-through window toggling `setIgnoreMouseEvents(false)` from `screen.getCursorScreenPoint()` polling** — rejected because `getCursorScreenPoint()` is unsupported or stale under KDE Wayland/XWayland once the window ignores input, leaving the X11 input shape empty so real clicks never reach the **Widget**; synthetic CDP clicks cannot detect this.
- **Single click-through window with `setIgnoreMouseEvents(true, { forward: true })`** — rejected because the `forward` option is macOS/Windows only in Electron 40, so it cannot forward pointer movement on Linux.
- **Single window that accepts input over its whole rectangle** — rejected because its transparent 40px shadow margin would steal clicks meant for the desktop beneath (issue #2 story 26).
- **Shaping the single visual window with `setShape()`** — rejected because Electron's window shape limits both drawing and user interaction on Linux, which would clip the shadow and animations in the transparent margin. Two windows keep the shadow unclipped while restricting input to the visible shape.
- **CSS `-webkit-app-region: drag` for moving the Widget** — rejected because it swallows clicks and breaks the click and double-click gesture logic; manual **Drag** over forwarded pointer events stays.
- **Native `Menu.popup()` for the right-click menu** — rejected because a non-focusable unmanaged window cannot reliably host a native menu, and it would add focus-dependent native chrome. The in-window **Quit** item keeps the menu pointer-only and styled with the **Surface** and **Accent**.
- **Tray-only Quit** — rejected because the review asked for removing the **Widget**, and the **Tray** can be hidden or unavailable; right-click **Quit** on the **Widget** has to work too.
- **Widget-menu-only Quit** — rejected because the review asked for system tray/toolbar access as well.

## Known platform limits

- **Linux/KDE Plasma only, through X11/XWayland.** The app pins itself to XWayland with `--ozone-platform=x11`. `setShape()` is marked experimental and is supported on Linux and Windows; Electron 40's `skipTaskbar` is macOS/Windows only. On Linux, absence from the taskbar and window switcher comes from `focusable: false` making the windows unmanaged, not from `skipTaskbar`. Nothing here is promised for native Wayland or other desktops.
- **Unmanaged stacking.** With `focusable: false`, KWin does not apply `_NET_WM_STATE_ABOVE`; unmanaged windows stack in creation order, which is why the **Input window** is created after the **Visual window**. This keeps the **Widget** above fullscreen managed windows, but another override-redirect/unmanaged window can still cover it. Always-on-top among unmanaged windows is not guaranteed by the window manager.
- **Pointer-only, focus-less interaction.** Both windows are `focusable: false`, so the **Widget** and its **Quit** menu have no keyboard focus, no keyboard **Quit**, and no Escape dismissal. Dismissal relies on pointer input that reaches the **Input window** (such as clicking the **Widget** or right-clicking again); a click beyond the shaped input window falls through to the desktop and does not dismiss the menu.
- **Integer shape mask and manual synchronisation.** `setShape()` consumes whole-pixel rectangles, so rounded **Circle**/**Capsule** corners are approximated one row per pixel; a few anti-aliased corner pixels can fall just inside the visual shape and outside the input shape, or vice versa. Bounds and shape must be resynchronised on every state change, **Drag**, and menu open/close; a visual change that does not update the **Input window** would misplace the clickable area. The **Quit** menu also opens below the **Widget** and grows the **Input window** without clamping to display edges, so it can extend off-screen near an edge.
- **Tray availability.** The **Tray** registers a StatusNotifierItem with the Plasma watcher and may be hidden by the user or absent when no watcher is running; right-click **Quit** on the **Widget** still works. The smoke check asserts **Tray** registration and removal only when `gdbus` and the watcher are available, and does not click the tray menu item; that item calls the same `app.quit()` path as the **Widget** menu **Quit**, which the smoke check does exercise.
