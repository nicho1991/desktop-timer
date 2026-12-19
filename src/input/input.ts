import type { PointerInputKind } from '../shared/pointer-input.js';

const menuElement = document.querySelector<HTMLElement>('#menu');
const quitButton = document.querySelector<HTMLButtonElement>('#quit');

if (menuElement === null || quitButton === null) {
  throw new Error('The Widget input document is missing its menu elements');
}

const menu: HTMLElement = menuElement;
const quit: HTMLButtonElement = quitButton;

let isPointerInside = false;
let isMenuOpen = false;

// Chromium reports a second pointer id for captured mouse motion, so the
// single mouse pointer is forwarded under one stable id.
const MOUSE_POINTER_ID = 1;

function send(kind: PointerInputKind, event: PointerEvent): void {
  window.desktopTimer.sendPointerInput({
    kind,
    pointerId: MOUSE_POINTER_ID,
    button: event.button,
    screenX: event.screenX,
    screenY: event.screenY,
  });
}

window.desktopTimer.onMenuLayout((layout) => {
  if (layout === null) {
    isMenuOpen = false;
    menu.hidden = true;
    return;
  }
  isMenuOpen = true;
  menu.hidden = false;
  menu.style.left = `${String(layout.x)}px`;
  menu.style.top = `${String(layout.y)}px`;
  menu.style.width = `${String(layout.width)}px`;
  menu.style.height = `${String(layout.height)}px`;
});

window.addEventListener(
  'pointerdown',
  (event: PointerEvent) => {
    if (isMenuOpen) {
      if (event.target !== quit) {
        window.desktopTimer.closeContextMenu();
      }
      return;
    }
    setPointerCapture(event.pointerId);
    send('down', event);
  },
  true,
);

quit.addEventListener('click', () => {
  window.desktopTimer.requestQuit();
});

function setPointerCapture(pointerId: number): void {
  try {
    document.documentElement.setPointerCapture(pointerId);
  } catch {
    // The implicit X11 grab still delivers motion while the button is held.
  }
}

function releasePointerCapture(pointerId: number): void {
  try {
    document.documentElement.releasePointerCapture(pointerId);
  } catch {
    // The pointer was never captured.
  }
}

window.addEventListener('pointermove', (event: PointerEvent) => {
  if (isMenuOpen) {
    return;
  }
  send('move', event);
});

window.addEventListener('pointerup', (event: PointerEvent) => {
  releasePointerCapture(event.pointerId);
  if (isMenuOpen) {
    return;
  }
  send('up', event);
});

window.addEventListener('pointercancel', (event: PointerEvent) => {
  releasePointerCapture(event.pointerId);
  if (isMenuOpen) {
    return;
  }
  send('cancel', event);
});

window.addEventListener(
  'pointerleave',
  (event: PointerEvent) => {
    if (!isPointerInside) {
      return;
    }
    isPointerInside = false;
    send('leave', event);
  },
  true,
);

window.addEventListener(
  'pointerenter',
  (event: PointerEvent) => {
    if (isPointerInside) {
      return;
    }
    isPointerInside = true;
    send('enter', event);
  },
  true,
);

window.addEventListener('contextmenu', (event: MouseEvent) => {
  event.preventDefault();
  if (isMenuOpen) {
    window.desktopTimer.closeContextMenu();
    return;
  }
  window.desktopTimer.showContextMenu();
});
