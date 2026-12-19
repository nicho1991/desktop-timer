# Desktop Timer

A small desktop widget that tracks how long its user has been sitting at the computer; the user checks it to decide when to take a break.

## Language

**Idle**:
The timer's resting state, in which no time is counted and **Elapsed** is zero.
_Avoid_: stopped, paused, off

**Running**:
The timer's active state, entered by a **Start**, in which **Elapsed** counts up.
_Avoid_: active, started, on

**Start**:
The transition from **Idle** to **Running**, triggered by a single click on the widget. It marks the instant from which **Elapsed** is measured.

**Elapsed**:
The real time that has passed since **Start**, shown in hours, minutes, and seconds. It keeps counting through screen lock, suspend, and sleep.
_Avoid_: duration, total, time

**Reset**:
The transition from **Running** back to **Idle**, triggered by double-clicking the widget, which returns **Elapsed** to zero. Quitting or crashing the app also leaves the timer **Idle** on next launch.
_Avoid_: stop, pause, freeze, clear
