# Constant-size widget windows and shape-only input

To remove the expand/collapse lag and the brief black box on **Start** and **Reset**, the **Visual window** and **Input window** keep fixed bounds for the whole run instead of being resized between **Circle** and **Capsule**: the **Visual window** keeps the **Capsule**-sized bounds including its shadow margin, and the **Input window** keeps bounds large enough for the **Capsule** and the open **Quit** menu. The **Visual window** is click-through anyway, so its transparent margin never takes input; the **Input window** enforces click-through through `setShape()` alone, staying **Capsule**-shaped during a **Morph**, shrinking to the **Circle** shape once the **Widget** is fully **Idle**, and adding the **Quit** menu rectangle only while the menu is open. Resizing a transparent X11 surface exposed an unpainted black region and clipped the collapse **Morph**; shape updates do not repaint. The **Circle** ↔ **Capsule** **Morph** runs over 480ms in the renderer with compositor-friendly CSS, and the full **Capsule** stays clickable throughout the **Morph**.

## Considered Options

- **Retiming the existing native window resize** — rejected because the transparent X11 surface still flashes black when resized and the collapsing widget is still clipped by the shrinking window.
- **Per-state window resize as in ADR-0002** — the original approach. This decision supersedes the per-state window bounds and move-on-every-state parts of ADR-0002; its two-window input shield, **Tray**, and **Quit** decisions remain in force.
