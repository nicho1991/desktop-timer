# Desktop Timer

A small desktop widget that tracks how long its user has been sitting at the computer; the user checks it to decide when to take a break.

## Language

### Widget and timer

**Widget**:
The visible on-screen object the user clicks and drags to control the **Timer**.
_Avoid_: window, app, button, timer

**Timer**:
The two-state tracker, **Idle** or **Running**, that measures **Elapsed**.
_Avoid_: stopwatch, clock, counter

**Idle**:
The **Timer**'s resting state, in which no time is counted and **Elapsed** is zero.
_Avoid_: stopped, paused, off

**Running**:
The **Timer**'s counting state, entered by a **Start**, in which **Elapsed** increases.
_Avoid_: active, started, on

**Start**:
The transition from **Idle** to **Running**, triggered by a click on the **Widget** while **Idle** outside a **Debounce**, taking effect on pointer release. It marks the instant from which **Elapsed** is measured.
_Avoid_: begin, launch

**Elapsed**:
The real time that has passed since **Start**, shown in hours, minutes, and seconds. It keeps counting through screen lock, suspend, and sleep.
_Avoid_: duration, total, time

**Reset**:
The transition from **Running** back to **Idle**, triggered by a click on the **Widget** while **Running** outside a **Debounce**, taking effect on pointer release. It returns **Elapsed** to zero. Quitting or crashing the app also leaves the **Timer** **Idle** on next launch.
_Avoid_: stop, pause, freeze, clear

**Update**:
Replacement of Desktop Timer's installed code with the latest code on the repository's default branch, followed by a relaunch into it. An **Update** applies only while the **Timer** is **Idle**, so it never resets **Elapsed**.
_Avoid_: upgrade, auto-update, patch

### Forms and geometry

**Circle**:
The **Widget**'s compact round form, shown while the **Timer** is **Idle** once no **Morph** is in progress.
_Avoid_: orb, badge, round button

**Capsule**:
The **Widget**'s expanded horizontal form, shown while the **Timer** is **Running** and through a collapse **Morph** until it finishes, containing the **Running indicator** and **Elapsed**.
_Avoid_: pill, bar, panel

**Morph**:
The 480ms animated transition of the **Widget** between the **Circle** and the **Capsule**. During a **Morph** the **Widget** keeps its **Anchor** and the **Input window** stays **Capsule**-shaped; under reduced motion the **Morph** is skipped.
_Avoid_: animation, expand, collapse, resize

**Anchor**:
The **Widget**'s fixed centre point, which stays put when the **Widget** changes between **Circle** and **Capsule**.
_Avoid_: pivot, origin, center

### Gesture

**Drag**:
Moving the **Widget** to a new **Position** by pressing it, holding it, and moving the pointer. A **Drag** never changes the **Timer**.
_Avoid_: move, reposition, grab, window move

**Hold**:
Keeping the **Widget** pressed without moving it, which changes nothing in either state.
_Avoid_: long press, pause

**Debounce**:
The fixed interval after a **Start** or **Reset** click during which further clicks on the **Widget** do nothing.
_Avoid_: cooldown, throttle, double-click

### Appearance

**Start icon**:
The triangular mark in the **Circle** that signals **Start**.
_Avoid_: play button, play icon, glyph

**Running indicator**:
The pulsing **Accent**-coloured marker in the **Capsule** that signals **Running**.
_Avoid_: dot, pulse, status light, spinner

**Accent**:
The system highlight colour applied to the **Start icon** and **Running indicator**.
_Avoid_: brand colour, primary colour, theme colour

**Surface**:
The **Widget**'s base colour, following the desktop's light or dark colour scheme.
_Avoid_: background, card, fill

### Controls

**Dock**:
The KDE panel where the **Desktop Timer** launcher can be pinned and started from, separate from the **Tray**. KDE labels the **Dock**'s pin target "Task Manager".
_Avoid_: taskbar, task list

**Tray**:
The **Desktop Timer** icon in the KDE system tray, shown whenever the **Widget** is on the desktop, whether the **Timer** is **Idle** or **Running**, whose menu contains **Quit**. It overrides the original issue #2 no-tray requirement (see [ADR-0002](docs/adr/0002-two-window-input-shield-and-tray.md)).
_Avoid_: notification area, systray, tray applet, status icon

**Quit**:
The action that removes the running **Widget** from the desktop, available from the **Widget**'s right-click menu and the **Tray** menu. The **Widget** and **Tray** disappear, the process ends, and the next launch starts **Idle** at zero **Elapsed** in the remembered **Position**.
_Avoid_: exit, close, kill, stop

### Position

**Position**:
The **Widget**'s place on the desktop, remembered between launches.
_Avoid_: location, coordinates, placement, window state

**Default position**:
The **Position** used when there is no remembered **Position** or the remembered one is no longer visible on a connected display.
_Avoid_: home position, starting position, fallback position

### Windows and input

**Visual window**:
The click-through window that draws the **Widget**'s **Surface**, shadow, **Start icon** or **Running indicator**, and **Elapsed**. It never takes pointer input; the **Input window** sits over it.
_Avoid_: main window, canvas window, background window

**Input window**:
The transparent window laid over the **Widget** whose shaped input area covers the **Circle** or **Capsule** (staying **Capsule**-shaped during a **Morph**) and, when open, the **Quit** menu; it receives real pointer input, hosts the right-click **Quit** menu, and forwards pointer events to the **Widget**'s renderer. Clicks outside its shaped area are **Click-through** to whatever is beneath.
_Avoid_: input surface, overlay, hit window, shield window

**Click-through**:
A window or region that takes no pointer input, so clicks reach whatever is beneath it, such as the transparent shadow margin around the **Widget** or the **Visual window** as a whole.
_Avoid_: pass-through, mouse-transparent, ghost window
