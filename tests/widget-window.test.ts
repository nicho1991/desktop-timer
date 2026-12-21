import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createWidgetWindow } from '../src/main/widget-window';
import { IPC_CHANNELS } from '../src/shared/bridge';
import {
  inputShapeRects,
  inputWindowBounds,
  quitMenuRect,
  widgetShapeRects,
} from '../src/main/widget-geometry';

const mocks = vi.hoisted(() => ({ rememberPosition: vi.fn() }));

vi.mock('../src/main/position-store', () => ({
  rememberPosition: mocks.rememberPosition,
  readRememberedPosition: () => null,
}));

const harness = vi.hoisted(() => {
  type Listener = (event: unknown, payload?: unknown) => void;

  interface FakeBounds {
    x: number;
    y: number;
    width: number;
    height: number;
  }

  interface FakeWindowOptions extends FakeBounds {
    focusable?: boolean;
  }

  interface SentMessage {
    channel: string;
    payload: unknown;
  }

  const ipcListeners = new Map<string, Listener[]>();
  let created = 0;

  const noop = (): void => {
    // Electron setup API the tests do not observe.
  };

  class FakeWebContents {
    readonly listeners = new Map<string, Listener[]>();
    readonly sent: SentMessage[] = [];

    setWindowOpenHandler = noop;

    send(channel: string, payload?: unknown): void {
      this.sent.push({ channel, payload });
    }

    on(name: string, listener: Listener): void {
      this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener]);
    }

    once(name: string, listener: Listener): void {
      this.on(name, listener);
    }
  }

  class FakeWindow {
    bounds: FakeBounds;
    readonly options: FakeWindowOptions;
    readonly creationIndex: number;
    readonly webContents = new FakeWebContents();
    readonly listeners = new Map<string, Listener[]>();
    readonly shapes: FakeBounds[][] = [];
    readonly boundsWrites: FakeBounds[] = [];
    ignoresMouseEvents = false;
    visibleOnAllWorkspaces = false;
    shows = 0;
    destroyed = false;

    constructor(options: FakeWindowOptions) {
      this.options = { ...options };
      this.bounds = {
        x: options.x,
        y: options.y,
        width: options.width,
        height: options.height,
      };
      this.creationIndex = ++created;
    }

    setMenuBarVisibility = noop;
    setAlwaysOnTop = noop;
    setSkipTaskbar = noop;
    setVisibleOnAllWorkspaces(visible: boolean): void {
      this.visibleOnAllWorkspaces = visible;
    }
    setIgnoreMouseEvents(ignore: boolean): void {
      this.ignoresMouseEvents = ignore;
    }
    loadFile(): Promise<void> {
      return Promise.resolve();
    }
    getBounds(): FakeBounds {
      return { ...this.bounds };
    }
    setBounds(next: FakeBounds): void {
      this.bounds = { ...next };
      this.boundsWrites.push({ ...next });
    }
    setShape(rects: FakeBounds[]): void {
      this.shapes.push(rects);
    }
    isDestroyed(): boolean {
      return this.destroyed;
    }
    destroy(): void {
      this.destroyed = true;
    }
    showInactive(): void {
      this.shows += 1;
    }
    on(name: string, listener: Listener): void {
      this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener]);
    }
    once(name: string, listener: Listener): void {
      this.on(name, listener);
    }
    emit(name: string): void {
      for (const listener of this.listeners.get(name) ?? []) {
        listener({});
      }
    }
  }

  const display = {
    bounds: { x: 0, y: 0, width: 1920, height: 1080 },
    workArea: { x: 0, y: 0, width: 1920, height: 1080 },
  };

  const electronMock = {
    app: { quit: vi.fn() },
    BrowserWindow: FakeWindow,
    ipcMain: {
      on(channel: string, listener: Listener): void {
        ipcListeners.set(channel, [...(ipcListeners.get(channel) ?? []), listener]);
      },
      removeListener(channel: string, listener: Listener): void {
        ipcListeners.set(
          channel,
          (ipcListeners.get(channel) ?? []).filter((registered) => registered !== listener),
        );
      },
    },
    screen: {
      getPrimaryDisplay: () => display,
      getAllDisplays: () => [display],
    },
  };

  function emit(channel: string, sender: FakeWebContents, payload?: unknown): void {
    for (const listener of ipcListeners.get(channel) ?? []) {
      listener({ sender }, payload);
    }
  }

  function reset(): void {
    ipcListeners.clear();
    created = 0;
  }

  return { FakeWindow, electronMock, emit, reset };
});

vi.mock('electron', () => harness.electronMock);

interface Launched {
  visual: InstanceType<typeof harness.FakeWindow>;
  input: InstanceType<typeof harness.FakeWindow>;
  show(): void;
}

function launch(): Launched {
  return createWidgetWindow(null) as unknown as Launched;
}

function readyAll(launched: Launched): void {
  launched.visual.emit('ready-to-show');
  launched.input.webContents.listeners.get('did-finish-load')?.[0]?.({}, undefined);
  harness.emit(IPC_CHANNELS.rendererReady, launched.visual.webContents);
}

function dragging(launched: Launched, isDragging: boolean): void {
  harness.emit(IPC_CHANNELS.dragging, launched.visual.webContents, isDragging);
}

function dragMove(launched: Launched, dx: number, dy: number): void {
  harness.emit(IPC_CHANNELS.dragMove, launched.visual.webContents, { dx, dy });
}

function setTimerStatus(launched: Launched, status: 'idle' | 'running'): void {
  harness.emit(IPC_CHANNELS.timerStatus, launched.visual.webContents, status);
}

function morphComplete(launched: Launched): void {
  harness.emit(IPC_CHANNELS.morphComplete, launched.visual.webContents);
}

function openMenu(launched: Launched): void {
  harness.emit(IPC_CHANNELS.contextMenu, launched.input.webContents);
}

function closeMenu(launched: Launched): void {
  harness.emit(IPC_CHANNELS.menuClose, launched.input.webContents);
}

function lastShape(launched: Launched) {
  return launched.input.shapes.at(-1) ?? [];
}

beforeEach(() => {
  harness.reset();
  mocks.rememberPosition.mockClear();
});

describe('createWidgetWindow show', () => {
  it('shows both windows inactive once the first launch is ready', () => {
    const launched = launch();

    expect(launched.visual.shows).toBe(0);
    expect(launched.input.shows).toBe(0);

    readyAll(launched);

    expect(launched.visual.shows).toBe(1);
    expect(launched.input.shows).toBe(1);
  });

  it('waits for readiness before a show request shows both windows inactive', () => {
    const launched = launch();

    launched.show();

    expect(launched.visual.shows).toBe(0);
    expect(launched.input.shows).toBe(0);

    readyAll(launched);

    expect(launched.visual.shows).toBe(1);
    expect(launched.input.shows).toBe(1);
  });

  it('keeps both windows hidden while the renderer is not ready, then shows both inactive', () => {
    const launched = launch();

    launched.visual.emit('ready-to-show');
    launched.input.webContents.listeners.get('did-finish-load')?.[0]?.({}, undefined);
    launched.show();

    expect(launched.visual.shows).toBe(0);
    expect(launched.input.shows).toBe(0);

    harness.emit(IPC_CHANNELS.rendererReady, launched.visual.webContents);

    expect(launched.visual.shows).toBe(1);
    expect(launched.input.shows).toBe(1);
  });

  it('re-shows both windows after the pair is already shown, without changing bounds or shape', () => {
    const launched = launch();
    readyAll(launched);
    const visualBoundsWrites = launched.visual.boundsWrites.length;
    const inputBoundsWrites = launched.input.boundsWrites.length;
    const inputShapes = launched.input.shapes.length;

    launched.show();

    expect(launched.visual.shows).toBe(2);
    expect(launched.input.shows).toBe(2);
    expect(launched.visual.boundsWrites).toHaveLength(visualBoundsWrites);
    expect(launched.input.boundsWrites).toHaveLength(inputBoundsWrites);
    expect(launched.input.shapes).toHaveLength(inputShapes);
  });
});

describe('createWidgetWindow ADR-0002 windows', () => {
  it('keeps the Visual window click-through while the Input window takes pointer input', () => {
    const launched = launch();

    expect(launched.visual.ignoresMouseEvents).toBe(true);
    expect(launched.input.ignoresMouseEvents).toBe(false);
    expect(launched.visual.visibleOnAllWorkspaces).toBe(true);
    expect(launched.input.visibleOnAllWorkspaces).toBe(true);
  });

  it('creates both windows non-focusable with the Input window stacked above the Visual window', () => {
    const launched = launch();

    expect(launched.visual.options.focusable).toBe(false);
    expect(launched.input.options.focusable).toBe(false);
    expect(launched.input.creationIndex).toBeGreaterThan(launched.visual.creationIndex);
  });

  it('keeps the Visual window permanently click-through across Start, Reset, and Drag', () => {
    const launched = launch();

    setTimerStatus(launched, 'running');
    expect(launched.visual.ignoresMouseEvents).toBe(true);
    setTimerStatus(launched, 'idle');
    morphComplete(launched);
    expect(launched.visual.ignoresMouseEvents).toBe(true);
    dragging(launched, true);
    dragMove(launched, 12, 8);
    dragging(launched, false);
    expect(launched.visual.ignoresMouseEvents).toBe(true);
  });
});

describe('createWidgetWindow ADR-0003 fixed bounds and shape-only input', () => {
  it('creates the fixed Capsule-sized Visual window and fixed Input window around the Anchor', () => {
    const launched = launch();

    expect(launched.visual.bounds).toEqual({ x: 844, y: 364, width: 232, height: 136 });
    expect(launched.input.bounds).toEqual({ x: 884, y: 404, width: 152, height: 100 });
    expect(launched.input.bounds).toEqual(inputWindowBounds(launched.visual.bounds));
  });

  it('starts Idle with the Circle input shape inside the fixed Input window', () => {
    const launched = launch();

    expect(launched.input.shapes).toHaveLength(1);
    expect(lastShape(launched)).toEqual(widgetShapeRects('circle'));
  });

  it('never resizes either window on Start and uses the Capsule shape immediately', () => {
    const launched = launch();
    const visualWrites = launched.visual.boundsWrites.length;
    const inputWrites = launched.input.boundsWrites.length;

    setTimerStatus(launched, 'running');

    expect(launched.visual.boundsWrites).toHaveLength(visualWrites);
    expect(launched.input.boundsWrites).toHaveLength(inputWrites);
    expect(launched.visual.bounds).toEqual({ x: 844, y: 364, width: 232, height: 136 });
    expect(launched.input.bounds).toEqual({ x: 884, y: 404, width: 152, height: 100 });
    expect(lastShape(launched)).toEqual(widgetShapeRects('capsule'));
  });

  it('keeps the Capsule shape during the collapse morph and shrinks to the Circle only once Idle', () => {
    const launched = launch();
    setTimerStatus(launched, 'running');
    const visualWrites = launched.visual.boundsWrites.length;
    const inputWrites = launched.input.boundsWrites.length;

    setTimerStatus(launched, 'idle');

    expect(launched.visual.boundsWrites).toHaveLength(visualWrites);
    expect(launched.input.boundsWrites).toHaveLength(inputWrites);
    expect(lastShape(launched)).toEqual(widgetShapeRects('capsule'));

    morphComplete(launched);

    expect(lastShape(launched)).toEqual(widgetShapeRects('circle'));
    expect(launched.visual.boundsWrites).toHaveLength(visualWrites);
    expect(launched.input.boundsWrites).toHaveLength(inputWrites);
  });

  it('stays Capsule when a new Start arrives before the collapse morph completes', () => {
    const launched = launch();
    setTimerStatus(launched, 'running');
    setTimerStatus(launched, 'idle');
    setTimerStatus(launched, 'running');

    morphComplete(launched);

    expect(lastShape(launched)).toEqual(widgetShapeRects('capsule'));
  });

  it('ignores a morph completion when the Widget was not morphing', () => {
    const launched = launch();
    const shapesBefore = launched.input.shapes.length;

    morphComplete(launched);

    expect(launched.input.shapes).toHaveLength(shapesBefore);
    expect(lastShape(launched)).toEqual(widgetShapeRects('circle'));
  });

  it('adds the Quit menu rectangle to the shape only while the menu is open, without resizing', () => {
    const launched = launch();
    const visualWrites = launched.visual.boundsWrites.length;
    const inputWrites = launched.input.boundsWrites.length;

    openMenu(launched);

    expect(launched.visual.boundsWrites).toHaveLength(visualWrites);
    expect(launched.input.boundsWrites).toHaveLength(inputWrites);
    expect(lastShape(launched)).toEqual(inputShapeRects('circle', true));
    expect(launched.input.webContents.sent.at(-1)).toEqual({
      channel: IPC_CHANNELS.menuLayout,
      payload: quitMenuRect(),
    });

    closeMenu(launched);

    expect(lastShape(launched)).toEqual(widgetShapeRects('circle'));
    expect(launched.input.webContents.sent.at(-1)).toEqual({
      channel: IPC_CHANNELS.menuLayout,
      payload: null,
    });
  });

  it('adds the Quit menu rectangle to the Capsule shape while Running and closes it on Reset', () => {
    const launched = launch();
    setTimerStatus(launched, 'running');
    openMenu(launched);

    expect(lastShape(launched)).toEqual(inputShapeRects('capsule', true));

    setTimerStatus(launched, 'idle');

    expect(lastShape(launched)).toEqual(widgetShapeRects('capsule'));
    expect(launched.input.webContents.sent.at(-1)).toEqual({
      channel: IPC_CHANNELS.menuLayout,
      payload: null,
    });

    morphComplete(launched);

    expect(lastShape(launched)).toEqual(widgetShapeRects('circle'));
  });

  it('keeps the fixed Input bounds and shape while the menu is open across a Drag', () => {
    const launched = launch();
    openMenu(launched);
    const shapeBefore = lastShape(launched);

    dragging(launched, true);
    dragMove(launched, 10, -4);
    dragging(launched, false);

    expect(launched.visual.bounds).toEqual({ x: 854, y: 360, width: 232, height: 136 });
    expect(launched.input.bounds).toEqual({ x: 894, y: 400, width: 152, height: 100 });
    expect(lastShape(launched)).toEqual(shapeBefore);
  });

  it('keeps the Visual and Input windows aligned on the same Anchor after a Drag', () => {
    const launched = launch();

    dragging(launched, true);
    dragMove(launched, 40, 30);
    dragging(launched, false);

    const visual = launched.visual.bounds;
    const input = launched.input.bounds;
    expect(visual.x + visual.width / 2).toBe(960 + 40);
    expect(visual.y + visual.height / 2).toBe(432 + 30);
    expect(input.x + 76).toBe(960 + 40);
    expect(input.y + 28).toBe(432 + 30);
    expect(visual.width).toBe(232);
    expect(visual.height).toBe(136);
    expect(input.width).toBe(152);
    expect(input.height).toBe(100);
  });
});

describe('createWidgetWindow Position memory', () => {
  it('keeps the remembered Position on the fixed Anchor across Start and Reset', () => {
    const launched = launch();

    setTimerStatus(launched, 'running');
    setTimerStatus(launched, 'idle');
    morphComplete(launched);
    dragging(launched, true);
    dragMove(launched, 10, -4);
    dragging(launched, false);

    expect(mocks.rememberPosition).toHaveBeenCalledTimes(1);
    expect(mocks.rememberPosition).toHaveBeenCalledWith({ x: 970, y: 428 });
  });

  it('remembers the current Position when an ended Drag moved the Widget', () => {
    const launched = launch();

    dragging(launched, true);
    dragMove(launched, 10, -4);
    dragging(launched, false);

    expect(mocks.rememberPosition).toHaveBeenCalledTimes(1);
    expect(mocks.rememberPosition).toHaveBeenCalledWith({ x: 970, y: 428 });
  });

  it('does not remember a Position when a drag gesture moved nothing', () => {
    const launched = launch();

    dragging(launched, true);
    dragging(launched, false);

    expect(mocks.rememberPosition).not.toHaveBeenCalled();
  });

  it('does not remember a Position when a drag end arrives without a drag', () => {
    const launched = launch();

    dragging(launched, false);

    expect(mocks.rememberPosition).not.toHaveBeenCalled();
  });
});
