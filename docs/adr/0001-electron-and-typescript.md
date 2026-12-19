# Electron + TypeScript for the widget

We build the widget as an Electron app with plain HTML, CSS, and TypeScript. Electron was chosen over GTK4/PyGObject and Tauri because Electron 40 is already cached on the target machine and gives direct control over transparent frameless windows, always-on-top behavior, drag regions, and CSS animation without installing another toolchain. TypeScript (strict) and linting are required because most of the code will be written by AI agents, where static safety matters more than keeping the app tiny.

## Considered Options

- GTK4 via Python/PyGObject — already installed and lighter, but weaker animation/transparency ergonomics and awkward keep-above behavior on Wayland.
- Tauri — lighter, but would require installing the Rust toolchain first.
