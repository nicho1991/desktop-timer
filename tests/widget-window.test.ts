import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createWidgetWindow } from '../src/main/widget-window';
import { IPC_CHANNELS } from '../src/shared/bridge';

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

  class FakeWebContents {
    readonly sent: { channel: string; payload: unknown }[] = [];
    readonly listeners = new Map<string, Listener[]>();
    readonly calls: string[] = [];

    setWindowOpenHandler(): void {
      this.calls.push('setWindowOpenHandler');
    }

    on(name: string, listener: Listener): void {
      this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener]);
    }

    once(name: string, listener: Listener): void {
      this.on(name, listener);
    }

    send(channel: string, payload: unknown): void {
      this.sent.push({ channel, payload });
    }
  }

  class FakeWindow {
    bounds: FakeBounds;
    readonly webContents = new FakeWebContents();
    readonly listeners = new Map<string, Listener[]>();
    readonly shapes: FakeBounds[][] = [];
    readonly boundsWrites: FakeBounds[] = [];
    readonly calls: string[] = [];
    readonly ignoredMouseEvents: boolean[] = [];
    shows = 0;
    destroyed = false;

    constructor(options: FakeBounds) {
      this.bounds = {
        x: options.x,
        y: options.y,
        width: options.width,
        height: options.height,
      };
      instances.push(this);
    }

    setMenuBarVisibility(): void {
      this.calls.push('setMenuBarVisibility');
    }
    setAlwaysOnTop(): void {
      this.calls.push('setAlwaysOnTop');
    }
    setSkipTaskbar(): void {
      this.calls.push('setSkipTaskbar');
    }
    setVisibleOnAllWorkspaces(): void {
      this.calls.push('setVisibleOnAllWorkspaces');
    }
    setIgnoreMouseEvents(ignore: boolean): void {
      this.ignoredMouseEvents.push(ignore);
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

  const instances: FakeWindow[] = [];
  const ipcListeners = new Map<string, Listener[]>();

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

  return { FakeWindow, instances, electronMock, emit };
});

vi.mock('electron', () => harness.electronMock);

interface Launched {
  visual: InstanceType<typeof harness.FakeWindow>;
  input: InstanceType<typeof harness.FakeWindow>;
  show(): void;
}

function launch(): Launched {
  harness.instances.length = 0;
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

beforeEach(() => {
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

    expect(launched.visual.ignoredMouseEvents).toEqual([true]);
    expect(launched.input.ignoredMouseEvents).toEqual([]);
    expect(launched.visual.calls).toContain('setVisibleOnAllWorkspaces');
    expect(launched.input.calls).toContain('setVisibleOnAllWorkspaces');
  });
});

describe('createWidgetWindow Position memory', () => {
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
