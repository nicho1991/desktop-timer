import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { OZONE_PLATFORM_SWITCH, rootDir } from './project.mjs';
import {
  findMenuItemIdByLabel,
  formatPrerequisiteFailure,
  formatSmokeSummary,
  parseStatusNotifierItems,
  parseStatusNotifierMenuPath,
} from './smoke-support.mjs';

const require = createRequire(import.meta.url);
const display = process.env.DISPLAY ?? '';

function resolveElectronPath() {
  try {
    const binary = require('electron');
    return typeof binary === 'string' && binary !== '' && existsSync(binary) ? binary : null;
  } catch {
    return null;
  }
}

const electronPath = resolveElectronPath();
const env = { ...process.env, DISPLAY: display };

const KNOWN_LIMITATIONS = [
  'The Plasma tray popup UI is not rendered or clicked; tray Quit is activated directly through the StatusNotifierItem dbusmenu interface.',
  'Both Widget windows are unmanaged, so a raised override-redirect/unmanaged X11 window can still cover the Widget; only a raised window-manager-managed window is covered here.',
];

const VISUAL_WIDTH = 232;
const VISUAL_HEIGHT = 136;
const CAPSULE_WIDTH = 152;
const CAPSULE_HEIGHT = 56;
const CIRCLE_DIAMETER = 56;
const MORPH_DURATION_MS = 480;
const MORPH_DURATION_CSS = `${String(MORPH_DURATION_MS / 1000)}s`;
const MIN_MORPH_ELAPSED_MS = 300;
const VISUAL_SIZE_TOLERANCE = 4;
const MORPH_WIDTH_TOLERANCE = 0.5;
const COLLAPSED_WIDTH_TOLERANCE = 2;
const CAPSULE_ONLY_PROBE = { x: 60, y: 68 };
const QUIT_MENU_PROBE = { x: 96, y: 120 };
const OUTSIDE_CAPSULE_PROBE = { x: 60, y: 120 };
const MENU_GAP_PROBE = { x: 96, y: 98 };

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function executableOnPath(name) {
  const pathValue = process.env.PATH ?? '';
  for (const directory of pathValue.split(path.delimiter)) {
    if (directory === '') {
      continue;
    }
    const candidate = path.join(directory, name);
    try {
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {
      // Keep searching PATH.
    }
  }
  return null;
}

function checkPrerequisites() {
  const problems = [];
  if (display.trim() === '') {
    problems.push('DISPLAY is not set (run with e.g. DISPLAY=:0 npm run smoke)');
  }

  const tools = {};
  for (const tool of ['python3', 'xprop', 'gdbus', 'npm']) {
    const toolPath = executableOnPath(tool);
    tools[tool] = toolPath;
    if (toolPath === null) {
      problems.push(`${tool} is not on PATH`);
    }
  }

  if (electronPath === null) {
    problems.push('the local Electron binary is unavailable; run npm install');
  }

  let pythonReady = false;
  if (tools.python3 !== null) {
    const libs = spawnSync(
      tools.python3,
      ['-c', "import ctypes; ctypes.CDLL('libX11.so.6'); ctypes.CDLL('libXtst.so.6')"],
      { encoding: 'utf8', env },
    );
    if (libs.status !== 0) {
      problems.push(
        `python3 cannot load libX11.so.6 and libXtst.so.6 (${(libs.stderr || libs.stdout || libs.error?.message || '').trim() || `exit ${String(libs.status)}`})`,
      );
    } else {
      pythonReady = true;
    }
  }

  if (pythonReady && display.trim() !== '') {
    const openedDisplay = spawnSync(
      tools.python3,
      [
        '-c',
        "import ctypes, sys; X = ctypes.CDLL('libX11.so.6'); X.XOpenDisplay.restype = ctypes.c_void_p; X.XOpenDisplay.argtypes = [ctypes.c_char_p]; sys.exit(0 if X.XOpenDisplay(sys.argv[1].encode()) else 1)",
        display,
      ],
      { encoding: 'utf8', env },
    );
    if (openedDisplay.status !== 0) {
      problems.push(
        `X display ${JSON.stringify(display)} cannot be opened (check DISPLAY and the X11/XWayland session)`,
      );
    }
  }

  if (tools.xprop !== null && display.trim() !== '') {
    const rootList = spawnSync(tools.xprop, ['-root', '_NET_CLIENT_LIST'], {
      encoding: 'utf8',
      env,
    });
    if (
      rootList.error !== undefined ||
      rootList.status !== 0 ||
      rootList.stdout.includes('no such atom') ||
      rootList.stdout.includes('not found')
    ) {
      const detail = (rootList.error?.message ?? rootList.stderr ?? rootList.stdout ?? '').trim();
      problems.push(
        `xprop cannot read _NET_CLIENT_LIST from DISPLAY ${JSON.stringify(display)} (${detail || `exit ${String(rootList.status)}`})`,
      );
    }
  }

  if (tools.gdbus !== null) {
    const watcher = spawnSync(
      tools.gdbus,
      [
        'call',
        '--session',
        '--dest',
        'org.kde.StatusNotifierWatcher',
        '--object-path',
        '/StatusNotifierWatcher',
        '--method',
        'org.freedesktop.DBus.Properties.Get',
        'org.kde.StatusNotifierWatcher',
        'RegisteredStatusNotifierItems',
      ],
      { encoding: 'utf8', env },
    );
    if (watcher.error !== undefined || watcher.status !== 0) {
      const detail = (watcher.error?.message ?? watcher.stderr ?? watcher.stdout ?? '').trim();
      problems.push(
        `org.kde.StatusNotifierWatcher is not available on the session bus (${detail || `gdbus exit ${String(watcher.status)}`})`,
      );
    }
  }

  if (problems.length > 0) {
    throw new Error(formatPrerequisiteFailure(problems));
  }
}

function gdbusCall(args) {
  const result = spawnSync('gdbus', ['call', '--session', ...args], { encoding: 'utf8', env });
  if (result.error !== undefined) {
    throw new Error(`gdbus could not run: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(
      `gdbus ${args.join(' ')} failed (exit ${String(result.status)}): ${(result.stderr || result.stdout).trim()}`,
    );
  }
  return result.stdout.trim();
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        server.close(() => reject(new Error('Could not allocate a debugging port')));
        return;
      }
      const { port } = address;
      server.close(() => resolve(port));
    });
  });
}

function listElectronMainPids(userDataDir) {
  const output = execFileSync('ps', ['-eo', 'pid=,args='], { encoding: 'utf8' });
  const pids = [];
  for (const line of output.split('\n')) {
    const match = /^(\d+)\s+(.*)$/.exec(line.trim());
    if (match === null) {
      continue;
    }
    const [, pid, command] = match;
    if (
      command.includes('electron/dist/electron') &&
      command.includes(`--user-data-dir=${userDataDir}`) &&
      !command.includes('--type=')
    ) {
      pids.push(Number(pid));
    }
  }
  return pids;
}

async function waitForPageTarget(port, child, getLog, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastError;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `The application exited before its Widget appeared (code ${String(child.exitCode)}): ${getLog()}`,
      );
    }
    try {
      const response = await globalThis.fetch(`http://127.0.0.1:${port}/json/list`);
      if (response.ok) {
        const targets = await response.json();
        const page = targets.find(
          (target) =>
            target.type === 'page' &&
            typeof target.webSocketDebuggerUrl === 'string' &&
            !String(target.url).includes('/input/'),
        );
        if (page !== undefined) {
          return page;
        }
      }
    } catch (error) {
      lastError = error;
    }
    await delay(100);
  }

  throw new Error(
    `DevTools page target did not appear: ${lastError instanceof Error ? lastError.message : 'timeout'}`,
  );
}

function connectToPage(webSocketDebuggerUrl) {
  const socket = new globalThis.WebSocket(webSocketDebuggerUrl);
  const pending = new Map();
  let nextId = 1;

  const opened = new Promise((resolve, reject) => {
    socket.addEventListener('open', () => resolve(), { once: true });
    socket.addEventListener('error', () => reject(new Error('DevTools socket error')), {
      once: true,
    });
  });

  socket.addEventListener('message', (event) => {
    const message = JSON.parse(String(event.data));
    if (typeof message.id === 'number' && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error !== undefined) {
        reject(new Error(message.error.message));
      } else {
        resolve(message.result);
      }
    }
  });

  async function send(method, params) {
    await opened;
    const id = nextId;
    nextId += 1;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }

  return {
    send,
    async evaluate(expression) {
      const result = await send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (result.exceptionDetails !== undefined) {
        throw new Error(`Renderer evaluation failed: ${result.exceptionDetails.text}`);
      }
      return result.result.value;
    },
    close() {
      socket.close();
    },
  };
}

function startX11Helper() {
  const child = spawn('python3', [path.join(rootDir, 'scripts', 'x11-input.py'), display], {
    env,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const lines = [];
  const waiters = [];
  let buffer = '';
  let stderr = '';
  let failure = null;

  const fail = (error) => {
    if (failure !== null) {
      return;
    }
    failure = error;
    while (waiters.length > 0) {
      waiters.shift().reject(error);
    }
  };

  child.once('error', (error) => {
    fail(new Error(`The X11 helper could not start: ${error.message}`));
  });
  child.once('exit', (code, signal) => {
    fail(
      new Error(
        `The X11 helper exited unexpectedly (code ${String(code)}, signal ${String(signal)}): ${stderr.trim().slice(-1000)}`,
      ),
    );
  });
  child.stdin.on('error', (error) => {
    fail(new Error(`The X11 helper input failed: ${error.message}`));
  });
  child.stdout.on('data', (chunk) => {
    buffer += chunk.toString();
    let index = buffer.indexOf('\n');
    while (index >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      const waiter = waiters.shift();
      if (waiter === undefined) {
        lines.push(line);
      } else {
        waiter.resolve(line);
      }
      index = buffer.indexOf('\n');
    }
  });
  child.stderr.on('data', (chunk) => {
    const text = chunk.toString();
    stderr += text;
    appLog += text;
  });

  async function send(command) {
    if (failure !== null) {
      throw failure;
    }
    child.stdin.write(`${command}\n`);
    const line =
      lines.length > 0
        ? lines.shift()
        : await new Promise((resolve, reject) => {
            waiters.push({ resolve, reject });
          });
    if (
      line !== 'ok' &&
      !line.startsWith('presses ') &&
      !line.startsWith('normal ') &&
      !line.startsWith('hit ') &&
      !line.startsWith('gap ')
    ) {
      throw new Error(`The X11 helper rejected "${command}": ${line}`);
    }
    return line;
  }

  return { child, send };
}

function statusNotifierTarget(item) {
  const separator = item.indexOf('/');
  if (separator <= 0 || separator === item.length - 1) {
    throw new Error(`Invalid StatusNotifierItem address: ${JSON.stringify(item)}`);
  }
  return {
    destination: item.slice(0, separator),
    objectPath: item.slice(separator),
  };
}

function statusNotifierProperty(item, property) {
  const { destination, objectPath } = statusNotifierTarget(item);
  return gdbusCall([
    '--dest',
    destination,
    '--object-path',
    objectPath,
    '--method',
    'org.freedesktop.DBus.Properties.Get',
    'org.kde.StatusNotifierItem',
    property,
  ]);
}

function statusNotifierItems() {
  const output = gdbusCall([
    '--dest',
    'org.kde.StatusNotifierWatcher',
    '--object-path',
    '/StatusNotifierWatcher',
    '--method',
    'org.freedesktop.DBus.Properties.Get',
    'org.kde.StatusNotifierWatcher',
    'RegisteredStatusNotifierItems',
  ]);
  return parseStatusNotifierItems(output);
}

function statusNotifierToolTip(item) {
  try {
    return statusNotifierProperty(item, 'ToolTip');
  } catch {
    // Another tray item can disappear between listing and querying it.
    return null;
  }
}

function isDesktopTimerTrayItem(item) {
  return (statusNotifierToolTip(item) ?? '').includes('Desktop Timer');
}

async function waitForNewDesktopTimerTrayItem(before, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastNewItems = [];
  while (Date.now() < deadline) {
    lastNewItems = statusNotifierItems().filter((item) => !before.includes(item));
    const ourItems = lastNewItems.filter(isDesktopTimerTrayItem);
    if (ourItems.length === 1) {
      return ourItems[0];
    }
    if (ourItems.length > 1) {
      throw new Error(
        `Expected one new Desktop Timer StatusNotifierItem, found ${JSON.stringify(ourItems)}`,
      );
    }
    await delay(200);
  }
  throw new Error(
    `Expected one new Desktop Timer StatusNotifierItem, found ${JSON.stringify(lastNewItems)}`,
  );
}

async function waitForTrayItemRemoved(item, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!statusNotifierItems().includes(item)) {
      return;
    }
    await delay(200);
  }
  throw new Error(`Expected the Desktop Timer StatusNotifierItem ${item} to disappear after Quit`);
}

function activateTrayQuit(item) {
  const { destination } = statusNotifierTarget(item);
  const menuProperty = statusNotifierProperty(item, 'Menu');
  const menuPath = parseStatusNotifierMenuPath(menuProperty);
  if (menuPath === null) {
    throw new Error(
      `The Desktop Timer tray item does not expose a dbusmenu Menu object path: ${menuProperty}`,
    );
  }
  gdbusCall([
    '--dest',
    destination,
    '--object-path',
    menuPath,
    '--method',
    'com.canonical.dbusmenu.AboutToShow',
    '0',
  ]);
  const layout = gdbusCall([
    '--dest',
    destination,
    '--object-path',
    menuPath,
    '--method',
    'com.canonical.dbusmenu.GetLayout',
    '0',
    '4',
    "['label','enabled','visible']",
  ]);
  const quitId = findMenuItemIdByLabel(layout, 'Quit');
  if (quitId === null) {
    throw new Error(`The Desktop Timer tray menu does not contain a Quit item: ${layout}`);
  }
  gdbusCall([
    '--dest',
    destination,
    '--object-path',
    menuPath,
    '--method',
    'com.canonical.dbusmenu.Event',
    String(quitId),
    'clicked',
    '<int32 0>',
    '0',
  ]);
}

const SNAPSHOT_EXPRESSION = `(() => {
  const widget = document.querySelector('#widget');
  if (document.readyState !== 'complete' || !widget || !window.desktopTimer) return null;
  if (document.documentElement.style.getPropertyValue('--accent') === '') return null;
  const style = getComputedStyle(widget);
  const rect = widget.getBoundingClientRect();
  const icon = widget.querySelector('.start-icon');
  const iconStyle = icon ? getComputedStyle(icon) : null;
  const iconRect = icon ? icon.getBoundingClientRect() : null;
  const indicator = widget.querySelector('.running-indicator');
  const indicatorStyle = indicator ? getComputedStyle(indicator) : null;
  const indicatorRect = indicator ? indicator.getBoundingClientRect() : null;
  const elapsedElement = widget.querySelector('#elapsed');
  const elapsedStyle = elapsedElement ? getComputedStyle(elapsedElement) : null;
  const elapsedRect = elapsedElement ? elapsedElement.getBoundingClientRect() : null;
  const cspMeta = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
  return {
    title: document.title,
    state: widget.dataset.state ?? null,
    text: (widget.textContent ?? '').trim(),
    visibilityState: document.visibilityState,
    hidden: document.hidden,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    screenX: window.screenX,
    screenY: window.screenY,
    devicePixelRatio: window.devicePixelRatio,
    widget: {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      centreX: rect.x + rect.width / 2,
      centreY: rect.y + rect.height / 2,
      borderRadius: style.borderRadius,
      backgroundColor: style.backgroundColor,
      borderTopWidth: style.borderTopWidth,
      borderTopStyle: style.borderTopStyle,
      boxShadow: style.boxShadow,
      pointerEvents: style.pointerEvents,
      transitionDuration: style.transitionDuration,
      transitionTimingFunction: style.transitionTimingFunction,
      transitionProperty: style.transitionProperty,
    },
    bodyPointerEvents: getComputedStyle(document.body).pointerEvents,
    accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
    icon: icon && iconStyle && iconRect ? {
      display: iconStyle.display,
      width: iconRect.width,
      height: iconRect.height,
      fill: iconStyle.fill,
      path: icon.querySelector('path')?.getAttribute('d') ?? null,
    } : null,
    indicator: indicator && indicatorStyle && indicatorRect ? {
      display: indicatorStyle.display,
      width: Number.parseFloat(indicatorStyle.width),
      height: Number.parseFloat(indicatorStyle.height),
      backgroundColor: indicatorStyle.backgroundColor,
      animationName: indicatorStyle.animationName,
      animationDuration: indicatorStyle.animationDuration,
    } : null,
    elapsed: elapsedElement && elapsedStyle && elapsedRect ? {
      text: elapsedElement.textContent ?? '',
      display: elapsedStyle.display,
      width: elapsedRect.width,
      height: elapsedRect.height,
      fontSize: elapsedStyle.fontSize,
      fontWeight: elapsedStyle.fontWeight,
      fontVariantNumeric: elapsedStyle.fontVariantNumeric,
    } : null,
    dark: window.matchMedia('(prefers-color-scheme: dark)').matches,
    hasWindowRequire: typeof window.require,
    hasWindowProcess: typeof window.process,
    bridgeKeys: Object.keys(window.desktopTimer).sort(),
    csp: cspMeta ? cspMeta.getAttribute('content') : null,
  };
})()`;

async function waitForSnapshot(cdp, child, getLog, description, timeoutMs, accept) {
  const deadline = Date.now() + timeoutMs;
  let lastSnapshot = null;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `The application exited before ${description} (code ${String(child.exitCode)}): ${getLog()}`,
      );
    }
    const snapshot = await cdp.evaluate(SNAPSHOT_EXPRESSION).catch(() => null);
    if (snapshot !== null && snapshot !== undefined) {
      lastSnapshot = snapshot;
      if (accept(snapshot)) {
        return snapshot;
      }
    }
    await delay(50);
  }
  throw new Error(
    `The Widget did not reach ${description} in time; last snapshot: ${JSON.stringify(lastSnapshot)}`,
  );
}

async function screenPointOf(cdp, x, y) {
  const origin = await cdp.evaluate('({ x: window.screenX, y: window.screenY })');
  return { x: Math.round(origin.x + x), y: Math.round(origin.y + y) };
}

async function clickAt(cdp, x, y, button = 1) {
  const point = await screenPointOf(cdp, x, y);
  await x11.send(`click ${String(point.x)} ${String(point.y)} ${String(button)}`);
}

async function pressAt(cdp, x, y) {
  const point = await screenPointOf(cdp, x, y);
  await x11.send(`move ${String(point.x)} ${String(point.y)}`);
  await x11.send('press 1');
}

async function movePointerTo(cdp, x, y) {
  const point = await screenPointOf(cdp, x, y);
  await x11.send(`move ${String(point.x)} ${String(point.y)}`);
}

async function hitNameAt(cdp, x, y) {
  const point = await screenPointOf(cdp, x, y);
  const line = await x11.send(`hit ${String(point.x)} ${String(point.y)}`);
  const id = line.split(' ')[1];
  if (id === undefined || id === '0x0') {
    return '';
  }
  const property = spawnSync('xprop', ['-id', id, 'WM_NAME'], { encoding: 'utf8', env });
  if (property.error !== undefined || property.status !== 0) {
    return '';
  }
  return property.stdout;
}

function isWidgetWindowName(name) {
  return name.includes('Desktop Timer');
}

async function clickThroughMorph({
  cdp,
  child,
  getLog,
  x,
  y,
  state,
  targetWidth,
  debounceMs,
  morphSampleDelayMs,
  rapidClick = false,
  label,
  duringMidMorph,
}) {
  const point = await screenPointOf(cdp, x, y);
  const clickInstant = Date.now();
  if (rapidClick) {
    const reply = await x11.send(`double-click ${String(point.x)} ${String(point.y)} 1`);
    const clickGapMs = Number.parseFloat(reply.slice('gap '.length));
    assert.ok(
      Number.isFinite(clickGapMs) && clickGapMs < debounceMs,
      `Expected the rapid click gap ${String(clickGapMs)}ms to fall inside the ${String(debounceMs)}ms Debounce`,
    );
  } else {
    await x11.send(`click ${String(point.x)} ${String(point.y)} 1`);
  }
  await delay(morphSampleDelayMs);
  const mid = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  const action = state === 'running' ? 'Start' : 'Reset';
  assert.equal(mid.state, state, `A single click should ${action} immediately on release`);
  assert.ok(
    mid.widget.width > CIRCLE_DIAMETER && mid.widget.width < CAPSULE_WIDTH,
    `Expected the Widget to be mid-Morph during ${label}, got ${String(mid.widget.width)}`,
  );
  if (duringMidMorph !== undefined) {
    await duringMidMorph();
  }
  const settledTolerance =
    targetWidth === CAPSULE_WIDTH ? MORPH_WIDTH_TOLERANCE : COLLAPSED_WIDTH_TOLERANCE;
  const settled = await waitForSnapshot(
    cdp,
    child,
    getLog,
    `the settled ${state === 'running' ? 'Running Capsule' : 'Idle Circle'} after ${label}`,
    5000,
    (candidate) =>
      candidate.state === state &&
      Math.abs(candidate.widget.width - targetWidth) <= settledTolerance,
  );
  const elapsed = Date.now() - clickInstant;
  assert.ok(
    elapsed >= MIN_MORPH_ELAPSED_MS,
    `Expected the ${String(MORPH_DURATION_MS)}ms ${label} Morph not to finish instantly, took ${String(elapsed)}ms`,
  );
  return { mid, settled, elapsed };
}

async function releaseAt() {
  await x11.send('release 1');
}

function parseElapsedSeconds(text) {
  const match = /^(\d+):(\d{2}):(\d{2})$/.exec(text);
  if (match === null) {
    return null;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  return hours * 3600 + minutes * 60 + seconds;
}

function hexToRgb(hexColor) {
  const red = Number.parseInt(hexColor.slice(1, 3), 16);
  const green = Number.parseInt(hexColor.slice(3, 5), 16);
  const blue = Number.parseInt(hexColor.slice(5, 7), 16);
  return `rgb(${red}, ${green}, ${blue})`;
}

function waitForExit(child, timeoutMs) {
  return new Promise((resolve, reject) => {
    let log = '';
    child.stdout?.on('data', (chunk) => {
      log += chunk.toString();
    });
    child.stderr?.on('data', (chunk) => {
      log += chunk.toString();
    });
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Process did not exit in time'));
    }, timeoutMs);
    child.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('exit', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, log });
    });
  });
}

async function stopProcess(child) {
  if (
    child === null ||
    child === undefined ||
    child.exitCode !== null ||
    child.signalCode !== null
  ) {
    return;
  }
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    child.kill('SIGTERM');
  }
  const exited = await Promise.race([
    new Promise((resolve) => child.once('exit', () => resolve(true))),
    delay(3000).then(() => false),
  ]);
  if (!exited) {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {
      child.kill('SIGKILL');
    }
    await Promise.race([
      new Promise((resolve) => child.once('exit', () => resolve(true))),
      delay(2000),
    ]);
  }
}

async function reapElectronProcesses() {
  const pids = listElectronMainPids(userDataDir);
  for (const pid of pids) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      continue;
    }
  }
  if (pids.length > 0) {
    await delay(300);
  }
  assert.equal(
    listElectronMainPids(userDataDir).length,
    0,
    'No Widget process should be left running after cleanup',
  );
}

function managedWindowNames() {
  const result = spawnSync('xprop', ['-root', '_NET_CLIENT_LIST'], { encoding: 'utf8', env });
  if (result.error !== undefined) {
    throw new Error(`xprop could not run: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(
      `xprop -root _NET_CLIENT_LIST failed (exit ${String(result.status)}): ${(result.stderr || result.stdout).trim()}`,
    );
  }
  if (result.stdout.includes('no such atom') || result.stdout.includes('not found')) {
    throw new Error(
      `xprop could not read _NET_CLIENT_LIST from DISPLAY ${JSON.stringify(display)}: ${result.stdout.trim()}`,
    );
  }
  const windowIds = result.stdout.match(/0x[0-9a-f]+/g) ?? [];
  const names = [];
  for (const windowId of windowIds) {
    const property = spawnSync('xprop', ['-id', windowId, 'WM_NAME'], { encoding: 'utf8', env });
    if (property.error !== undefined) {
      throw new Error(`xprop could not query window ${windowId}: ${property.error.message}`);
    }
    if (property.status !== 0) {
      throw new Error(
        `xprop could not query window ${windowId} (exit ${String(property.status)}): ${(property.stderr || property.stdout).trim()}`,
      );
    }
    names.push(property.stdout);
  }
  return names;
}

const userDataDir = mkdtempSync(path.join(tmpdir(), 'desktop-timer-smoke-'));
const positionFilePath = path.join(userDataDir, 'position.json');
const ranChecks = [];
const skippedChecks = [];
function ran(check) {
  ranChecks.push(check);
}
let firstChild;
let secondChild;
let relaunchedChild;
let cdp;
let relaunchCdp;
let appLog = '';
let x11;

try {
  checkPrerequisites();
  ran(
    `prerequisites verified (DISPLAY=${display}, python3 with libX11/libXtst, xprop, gdbus, Electron, Plasma StatusNotifierWatcher)`,
  );
  const trayItemsBefore = statusNotifierItems();
  x11 = startX11Helper();
  await x11.send('move 8 8');

  const port = await getFreePort();
  firstChild = spawn(
    'npm',
    ['start', '--', `--user-data-dir=${userDataDir}`, `--remote-debugging-port=${port}`],
    { cwd: rootDir, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  firstChild.stdout.on('data', (chunk) => {
    appLog += chunk.toString();
  });
  firstChild.stderr.on('data', (chunk) => {
    appLog += chunk.toString();
  });
  const getLog = () => appLog.slice(-2000);

  const pageTarget = await waitForPageTarget(port, firstChild, getLog, 30000);
  cdp = connectToPage(pageTarget.webSocketDebuggerUrl);
  const snapshot = await waitForSnapshot(
    cdp,
    firstChild,
    getLog,
    'the Idle Widget',
    10000,
    (candidate) => candidate.state === 'idle',
  );

  assert.equal(snapshot.title, 'Desktop Timer');
  assert.equal(snapshot.state, 'idle');
  assert.equal(snapshot.text, '');
  assert.equal(snapshot.visibilityState, 'visible');
  assert.equal(snapshot.hidden, false);
  assert.ok(
    Math.abs(snapshot.innerWidth - VISUAL_WIDTH) <= VISUAL_SIZE_TOLERANCE,
    `Expected a fixed ~232px wide Capsule-sized Visual window while Idle, got ${snapshot.innerWidth}`,
  );
  assert.ok(
    Math.abs(snapshot.innerHeight - VISUAL_HEIGHT) <= VISUAL_SIZE_TOLERANCE,
    `Expected a fixed ~136px tall Visual window while Idle, got ${snapshot.innerHeight}`,
  );
  assert.ok(Math.abs(snapshot.widget.width - CIRCLE_DIAMETER) <= MORPH_WIDTH_TOLERANCE);
  assert.equal(snapshot.widget.height, CAPSULE_HEIGHT);
  assert.ok(
    Math.abs(snapshot.widget.centreX - snapshot.innerWidth / 2) <= 1,
    'The Idle Circle should be centred horizontally in the fixed Visual window',
  );
  assert.ok(
    Math.abs(snapshot.widget.centreY - snapshot.innerHeight / 2) <= 1,
    'The Idle Circle should be centred vertically in the fixed Visual window',
  );
  assert.equal(snapshot.widget.borderRadius, '28px');
  assert.ok(Number.parseFloat(snapshot.widget.borderTopWidth) > 0);
  assert.equal(snapshot.widget.borderTopStyle, 'solid');
  assert.notEqual(snapshot.widget.boxShadow, 'none');
  assert.equal(snapshot.widget.pointerEvents, 'auto');
  assert.equal(snapshot.bodyPointerEvents, 'none');
  assert.ok(
    snapshot.widget.transitionProperty.includes('width'),
    `Expected the Morph to animate width, got ${snapshot.widget.transitionProperty}`,
  );
  assert.ok(
    snapshot.widget.transitionDuration.includes(MORPH_DURATION_CSS),
    `Expected a ${MORPH_DURATION_CSS} Morph transition, got ${snapshot.widget.transitionDuration}`,
  );
  assert.ok(
    snapshot.widget.transitionDuration.includes('0.16s'),
    `Expected the unchanged 0.16s hover scale transition, got ${snapshot.widget.transitionDuration}`,
  );
  assert.ok(
    snapshot.widget.transitionTimingFunction.includes('cubic-bezier(0.2, 0.8, 0.2, 1)'),
    `Expected the calm Morph curve, got ${snapshot.widget.transitionTimingFunction}`,
  );
  assert.equal(
    snapshot.widget.backgroundColor,
    snapshot.dark ? 'rgb(42, 46, 50)' : 'rgb(252, 252, 252)',
  );
  assert.match(snapshot.accent, /^#[0-9a-f]{6}$/);
  assert.notEqual(snapshot.icon.display, 'none');
  assert.equal(snapshot.icon.width, 18);
  assert.equal(snapshot.icon.height, 18);
  assert.equal(snapshot.icon.fill, hexToRgb(snapshot.accent));
  assert.equal(snapshot.icon.path, 'M8 5v14l11-7z');
  assert.equal(snapshot.indicator.display, 'none');
  assert.equal(snapshot.elapsed.display, 'none');
  assert.equal(snapshot.hasWindowRequire, 'undefined');
  assert.equal(snapshot.hasWindowProcess, 'undefined');
  assert.deepEqual(snapshot.bridgeKeys, [
    'closeContextMenu',
    'getAccentColor',
    'getDoubleClickInterval',
    'moveWidgetBy',
    'notifyMorphComplete',
    'notifyReady',
    'onMenuLayout',
    'onPointerInput',
    'requestQuit',
    'sendPointerInput',
    'setDragging',
    'setTimerStatus',
    'showContextMenu',
  ]);
  assert.ok(snapshot.csp !== null && snapshot.csp.includes("default-src 'none'"));
  assert.ok(snapshot.csp.includes("script-src 'self'"));
  assert.ok(snapshot.csp.includes("style-src 'self'"));
  ran(
    'Idle Widget geometry, fixed Capsule-sized Visual window, 480ms Morph CSS, Surface, Accent, bridge surface, and CSP',
  );

  const managedNames = managedWindowNames();
  assert.ok(
    !managedNames.some((name) => name.includes('Desktop Timer')),
    'The Widget window should not be a window-manager-managed client',
  );
  ran('Widget windows are unmanaged and absent from the window-manager client list');

  const doubleClickIntervalMs = await cdp.evaluate('window.desktopTimer.getDoubleClickInterval()');
  assert.ok(
    typeof doubleClickIntervalMs === 'number' && doubleClickIntervalMs > 0,
    'The renderer should read the configured double-click interval for the Debounce',
  );
  const morphSampleDelay = Math.min(120, Math.max(20, Math.floor(doubleClickIntervalMs / 4)));

  assert.ok(
    isWidgetWindowName(await hitNameAt(cdp, snapshot.widget.centreX, snapshot.widget.centreY)),
    'The Circle centre should hit the Input window while Idle',
  );
  assert.ok(
    !isWidgetWindowName(await hitNameAt(cdp, CAPSULE_ONLY_PROBE.x, CAPSULE_ONLY_PROBE.y)),
    'The Capsule-only area inside the fixed Input window bounds should be Click-through while Idle',
  );
  assert.ok(
    !isWidgetWindowName(await hitNameAt(cdp, QUIT_MENU_PROBE.x, QUIT_MENU_PROBE.y)),
    'The Quit menu area inside the fixed Input window bounds should be Click-through while Idle',
  );
  ran(
    'fixed Input shape hits the Circle while Idle and is Click-through in the Capsule-only and Quit menu areas inside the Input window bounds',
  );

  const trayItem = await waitForNewDesktopTimerTrayItem(trayItemsBefore, 5000);
  ran('tray icon registered with the Plasma StatusNotifierItem watcher');

  const paddingSnapshot = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  await x11.send(
    `beneath ${String(paddingSnapshot.screenX)} ${String(paddingSnapshot.screenY)} ${String(paddingSnapshot.innerWidth)} ${String(paddingSnapshot.innerHeight)}`,
  );
  await delay(300);
  const paddingPoint = {
    x: paddingSnapshot.screenX + 6,
    y: paddingSnapshot.screenY + 6,
  };
  await x11.send(`click ${String(paddingPoint.x)} ${String(paddingPoint.y)} 1`);
  await delay(300);
  const afterPaddingClick = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  assert.equal(
    afterPaddingClick.state,
    'idle',
    'A click on the transparent padding should not Start',
  );
  assert.equal(afterPaddingClick.elapsed.text, '');
  const beneathPresses = await x11.send('beneath-presses');
  assert.equal(
    beneathPresses,
    'presses 1',
    `A click on the transparent padding should reach the window beneath, got ${beneathPresses}`,
  );
  ran('transparent padding click-through');

  await x11.send('beneath-destroy');
  const normalPosition = await x11.send(
    `normal ${String(paddingSnapshot.screenX)} ${String(paddingSnapshot.screenY)} ${String(paddingSnapshot.innerWidth)} ${String(paddingSnapshot.innerHeight)}`,
  );
  const [, normalX, normalY] = normalPosition.split(' ').map(Number);
  const widgetCentre = {
    x: paddingSnapshot.screenX + paddingSnapshot.widget.centreX,
    y: paddingSnapshot.screenY + paddingSnapshot.widget.centreY,
  };
  assert.ok(
    widgetCentre.x >= normalX &&
      widgetCentre.x <= normalX + paddingSnapshot.innerWidth &&
      widgetCentre.y >= normalY &&
      widgetCentre.y <= normalY + paddingSnapshot.innerHeight,
    `Expected the raised normal window at (${String(normalX)}, ${String(normalY)}) to cover the Widget centre (${String(widgetCentre.x)}, ${String(widgetCentre.y)})`,
  );
  await delay(300);
  const expandOverNormal = await clickThroughMorph({
    cdp,
    child: firstChild,
    getLog,
    x: afterPaddingClick.widget.centreX,
    y: afterPaddingClick.widget.centreY,
    state: 'running',
    targetWidth: CAPSULE_WIDTH,
    debounceMs: doubleClickIntervalMs,
    morphSampleDelayMs: morphSampleDelay,
    label: 'expand',
  });
  const clickedOverNormalWindow = expandOverNormal.settled;
  assert.equal(clickedOverNormalWindow.state, 'running');
  assert.ok(
    Math.abs(clickedOverNormalWindow.innerWidth - VISUAL_WIDTH) <= VISUAL_SIZE_TOLERANCE,
    `Expected the fixed ~232px wide Visual window while Running, got ${clickedOverNormalWindow.innerWidth}`,
  );
  assert.ok(
    Math.abs(clickedOverNormalWindow.innerHeight - VISUAL_HEIGHT) <= VISUAL_SIZE_TOLERANCE,
    `Expected the fixed ~136px tall Visual window while Running, got ${clickedOverNormalWindow.innerHeight}`,
  );
  assert.equal(clickedOverNormalWindow.screenX, afterPaddingClick.screenX);
  assert.equal(clickedOverNormalWindow.screenY, afterPaddingClick.screenY);

  await delay(doubleClickIntervalMs + 150);
  const collapseOverNormal = await clickThroughMorph({
    cdp,
    child: firstChild,
    getLog,
    x: clickedOverNormalWindow.widget.centreX,
    y: clickedOverNormalWindow.widget.centreY,
    state: 'idle',
    targetWidth: CIRCLE_DIAMETER,
    debounceMs: doubleClickIntervalMs,
    morphSampleDelayMs: morphSampleDelay,
    label: 'collapse',
  });
  const resetAfterRealClick = collapseOverNormal.settled;
  assert.equal(resetAfterRealClick.state, 'idle');
  assert.equal(resetAfterRealClick.screenX, clickedOverNormalWindow.screenX);
  assert.equal(resetAfterRealClick.screenY, clickedOverNormalWindow.screenY);
  await x11.send('normal-destroy');
  await delay(300);
  ran(
    'single-click Start and Reset over a raised normal window with fixed bounds and a 480ms Morph',
  );

  const idleBeforeDrag = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  await pressAt(cdp, idleBeforeDrag.widget.centreX, idleBeforeDrag.widget.centreY);
  await delay(500);
  await movePointerTo(cdp, idleBeforeDrag.widget.centreX + 40, idleBeforeDrag.widget.centreY + 30);
  await delay(150);
  const draggedIdle = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  const idleMovedX = draggedIdle.screenX - idleBeforeDrag.screenX;
  const idleMovedY = draggedIdle.screenY - idleBeforeDrag.screenY;
  assert.ok(
    Math.abs(idleMovedX - 40) <= 8 && Math.abs(idleMovedY - 30) <= 8,
    `Dragging while Idle should move the Widget by (40, 30), moved (${String(idleMovedX)}, ${String(idleMovedY)})`,
  );
  assert.equal(draggedIdle.state, 'idle');
  assert.equal(draggedIdle.widget.borderRadius, '28px');
  assert.ok(
    Math.abs(draggedIdle.innerWidth - VISUAL_WIDTH) <= VISUAL_SIZE_TOLERANCE &&
      Math.abs(draggedIdle.innerHeight - VISUAL_HEIGHT) <= VISUAL_SIZE_TOLERANCE,
    `The Visual window should keep its fixed bounds while dragged, got ${String(draggedIdle.innerWidth)}x${String(draggedIdle.innerHeight)}`,
  );
  assert.ok(
    Math.abs(draggedIdle.widget.width - CIRCLE_DIAMETER) <= 3,
    `The Widget should keep its Circle form while dragged in Idle, got ${String(draggedIdle.widget.width)}`,
  );
  await releaseAt();
  await delay(600);
  const afterIdleDrag = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  assert.equal(afterIdleDrag.state, 'idle', 'Dragging while Idle should never perform Start');
  assert.equal(afterIdleDrag.elapsed.text, '');

  const quickDragBefore = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  await pressAt(cdp, quickDragBefore.widget.centreX, quickDragBefore.widget.centreY);
  await delay(60);
  await movePointerTo(
    cdp,
    quickDragBefore.widget.centreX + 20,
    quickDragBefore.widget.centreY + 10,
  );
  await delay(60);
  await releaseAt();
  await delay(doubleClickIntervalMs + 350);
  const afterQuickDrag = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  const quickMovedX = afterQuickDrag.screenX - quickDragBefore.screenX;
  const quickMovedY = afterQuickDrag.screenY - quickDragBefore.screenY;
  assert.ok(
    Math.abs(quickMovedX - 20) <= 8 && Math.abs(quickMovedY - 10) <= 8,
    `A quick press-move-release should move the Widget by (20, 10), moved (${String(quickMovedX)}, ${String(quickMovedY)})`,
  );
  assert.equal(afterQuickDrag.state, 'idle', 'A quick press-move-release should never Start');
  assert.equal(afterQuickDrag.elapsed.text, '');

  await pressAt(cdp, afterQuickDrag.widget.centreX, afterQuickDrag.widget.centreY);
  await delay(doubleClickIntervalMs + 250);
  await releaseAt();
  await delay(600);
  const afterIdlePressHold = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  assert.equal(afterIdlePressHold.state, 'idle', 'A Hold should never perform Start');
  assert.equal(afterIdlePressHold.elapsed.text, '');
  ran('Idle Drag, quick Drag, and Hold no-ops with fixed bounds');

  const beforeStart = afterIdlePressHold;
  const expand = await clickThroughMorph({
    cdp,
    child: firstChild,
    getLog,
    x: beforeStart.widget.centreX,
    y: beforeStart.widget.centreY,
    state: 'running',
    targetWidth: CAPSULE_WIDTH,
    debounceMs: doubleClickIntervalMs,
    morphSampleDelayMs: morphSampleDelay,
    rapidClick: true,
    label: 'expand',
  });
  const running = expand.settled;
  assert.equal(running.text, running.elapsed.text);
  assert.match(running.text, /^\d+:\d{2}:\d{2}$/);
  assert.ok(
    Math.abs(running.innerWidth - VISUAL_WIDTH) <= VISUAL_SIZE_TOLERANCE,
    `Expected the fixed ~232px wide Visual window while Running, got ${running.innerWidth}`,
  );
  assert.ok(
    Math.abs(running.innerHeight - VISUAL_HEIGHT) <= VISUAL_SIZE_TOLERANCE,
    `Expected the fixed ~136px tall Visual window while Running, got ${running.innerHeight}`,
  );
  assert.ok(
    Math.abs(running.widget.width - CAPSULE_WIDTH) <= MORPH_WIDTH_TOLERANCE,
    `Expected the ~152px wide Capsule, got ${running.widget.width}`,
  );
  assert.equal(running.widget.height, CAPSULE_HEIGHT);
  assert.equal(running.widget.borderRadius, '28px');
  assert.ok(
    Math.abs(running.widget.centreX - running.innerWidth / 2) <= 1,
    'The Running Capsule should be centred horizontally in the fixed Visual window',
  );
  assert.ok(
    Math.abs(running.widget.centreY - running.innerHeight / 2) <= 1,
    'The Running Capsule should be centred vertically in the fixed Visual window',
  );
  assert.equal(running.screenX, beforeStart.screenX);
  assert.equal(running.screenY, beforeStart.screenY);
  const idleAnchorX = beforeStart.screenX + beforeStart.widget.centreX;
  const idleAnchorY = beforeStart.screenY + beforeStart.widget.centreY;
  const runningAnchorX = running.screenX + running.widget.centreX;
  const runningAnchorY = running.screenY + running.widget.centreY;
  assert.ok(
    Math.abs(runningAnchorX - idleAnchorX) <= 1,
    `The Anchor should stay fixed horizontally (${String(idleAnchorX)} -> ${String(runningAnchorX)})`,
  );
  assert.ok(
    Math.abs(runningAnchorY - idleAnchorY) <= 1,
    `The Anchor should stay fixed vertically (${String(idleAnchorY)} -> ${String(runningAnchorY)})`,
  );
  for (const property of ['backgroundColor', 'borderTopWidth', 'borderTopStyle', 'boxShadow']) {
    assert.equal(
      running.widget[property],
      snapshot.widget[property],
      `Surface, border, and shadow should stay identical while Running (${property})`,
    );
  }
  assert.equal(running.icon.display, 'none');
  assert.equal(running.indicator.display, 'block');
  assert.equal(running.indicator.width, 8);
  assert.equal(running.indicator.height, 8);
  assert.equal(running.indicator.backgroundColor, hexToRgb(snapshot.accent));
  assert.equal(running.indicator.animationName, 'running-pulse');
  assert.equal(running.indicator.animationDuration, '1.8s');
  assert.equal(running.elapsed.display, 'block');
  assert.equal(running.elapsed.fontSize, '16px');
  assert.equal(running.elapsed.fontWeight, '600');
  assert.equal(running.elapsed.fontVariantNumeric, 'tabular-nums');
  const initialSeconds = parseElapsedSeconds(running.elapsed.text);
  assert.ok(initialSeconds !== null, `Expected H:MM:SS Elapsed, got ${running.elapsed.text}`);

  assert.ok(
    isWidgetWindowName(await hitNameAt(cdp, CAPSULE_ONLY_PROBE.x, CAPSULE_ONLY_PROBE.y)),
    'The Capsule-only area should hit the Input window while Running',
  );
  assert.ok(
    !isWidgetWindowName(await hitNameAt(cdp, OUTSIDE_CAPSULE_PROBE.x, OUTSIDE_CAPSULE_PROBE.y)),
    'The area inside the fixed Input window bounds but outside the Capsule shape should be Click-through while Running',
  );

  const ticked = await waitForSnapshot(
    cdp,
    firstChild,
    getLog,
    'a ticked Elapsed',
    3000,
    (candidate) => {
      const seconds = parseElapsedSeconds(candidate.elapsed.text);
      return seconds !== null && seconds > initialSeconds;
    },
  );
  const tickedSeconds = parseElapsedSeconds(ticked.elapsed.text);
  assert.ok(tickedSeconds !== null && tickedSeconds > initialSeconds);
  ran(
    'Running Capsule geometry, fixed Anchor, fixed bounds, Capsule hit area, 480ms Morph, and wall-clock Elapsed',
  );

  await clickAt(cdp, running.widget.centreX, running.widget.centreY, 3);
  await delay(300);
  assert.ok(
    isWidgetWindowName(await hitNameAt(cdp, QUIT_MENU_PROBE.x, QUIT_MENU_PROBE.y)),
    'The Quit menu rectangle should be added to the Input shape while open',
  );
  assert.ok(
    !isWidgetWindowName(await hitNameAt(cdp, MENU_GAP_PROBE.x, MENU_GAP_PROBE.y)),
    'The gap between the Widget and Quit menu should stay Click-through',
  );
  await clickAt(cdp, running.widget.centreX, running.widget.centreY);
  await delay(300);
  const afterMenuDismiss = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  assert.equal(
    afterMenuDismiss.state,
    'running',
    'Clicking the Widget while the Quit menu is open should dismiss only the menu',
  );
  const afterMenuDismissSeconds = parseElapsedSeconds(afterMenuDismiss.elapsed.text);
  assert.ok(
    afterMenuDismissSeconds !== null && afterMenuDismissSeconds >= tickedSeconds,
    `Dismissing the Quit menu should not Reset or alter Elapsed (${ticked.elapsed.text} -> ${afterMenuDismiss.elapsed.text})`,
  );
  assert.ok(
    !isWidgetWindowName(await hitNameAt(cdp, QUIT_MENU_PROBE.x, QUIT_MENU_PROBE.y)),
    'The Quit menu rectangle should leave the Input shape once dismissed',
  );
  ran('right-click Quit menu opens over fixed bounds, is clickable, and dismisses without Reset');

  await pressAt(cdp, afterMenuDismiss.widget.centreX, afterMenuDismiss.widget.centreY);
  await delay(doubleClickIntervalMs + 250);
  await releaseAt();
  await delay(600);
  const afterHold = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  assert.equal(afterHold.state, 'running');
  const afterHoldSeconds = parseElapsedSeconds(afterHold.elapsed.text);
  assert.ok(
    afterHoldSeconds !== null && afterHoldSeconds >= afterMenuDismissSeconds,
    `A press-and-hold while Running should not Reset or alter Elapsed (${afterMenuDismiss.elapsed.text} -> ${afterHold.elapsed.text})`,
  );
  assert.ok(Math.abs(afterHold.widget.width - CAPSULE_WIDTH) <= MORPH_WIDTH_TOLERANCE);

  const runningBeforeDrag = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  const runningDragX = runningBeforeDrag.widget.centreX - 30;
  const runningDragY = runningBeforeDrag.widget.centreY + 20;
  await pressAt(cdp, runningBeforeDrag.widget.centreX, runningBeforeDrag.widget.centreY);
  await delay(500);
  await movePointerTo(cdp, runningDragX, runningDragY);
  await delay(150);
  const draggedRunning = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  const runningMovedX = draggedRunning.screenX - runningBeforeDrag.screenX;
  const runningMovedY = draggedRunning.screenY - runningBeforeDrag.screenY;
  assert.ok(
    Math.abs(runningMovedX + 30) <= 8 && Math.abs(runningMovedY - 20) <= 8,
    `Dragging while Running should move the Widget by (-30, 20), moved (${String(runningMovedX)}, ${String(runningMovedY)})`,
  );
  assert.equal(draggedRunning.state, 'running');
  assert.ok(Math.abs(draggedRunning.widget.width - CAPSULE_WIDTH) <= MORPH_WIDTH_TOLERANCE);
  assert.ok(
    Math.abs(draggedRunning.innerWidth - VISUAL_WIDTH) <= VISUAL_SIZE_TOLERANCE &&
      Math.abs(draggedRunning.innerHeight - VISUAL_HEIGHT) <= VISUAL_SIZE_TOLERANCE,
    `The Visual window should keep its fixed bounds while dragged while Running, got ${String(draggedRunning.innerWidth)}x${String(draggedRunning.innerHeight)}`,
  );
  const draggedRunningSeconds = parseElapsedSeconds(draggedRunning.elapsed.text);
  assert.ok(
    draggedRunningSeconds !== null && draggedRunningSeconds >= afterMenuDismissSeconds,
    `Dragging while Running should not alter Elapsed (${afterMenuDismiss.elapsed.text} -> ${draggedRunning.elapsed.text})`,
  );
  await releaseAt();
  await delay(300);
  const afterRunningDrag = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  assert.equal(afterRunningDrag.state, 'running', 'Dragging while Running should never Reset');
  const afterRunningDragSeconds = parseElapsedSeconds(afterRunningDrag.elapsed.text);
  assert.ok(
    afterRunningDragSeconds !== null && afterRunningDragSeconds >= draggedRunningSeconds,
    'Elapsed should stay live after a Drag while Running',
  );

  await pressAt(cdp, afterRunningDrag.widget.centreX, afterRunningDrag.widget.centreY);
  await delay(500);
  await releaseAt();
  await delay(300);
  const afterRunningHold = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  assert.equal(afterRunningHold.state, 'running', 'A Hold should never Reset');
  assert.equal(afterRunningHold.screenX, afterRunningDrag.screenX);
  assert.equal(afterRunningHold.screenY, afterRunningDrag.screenY);
  ran('Running Hold and Drag no-ops with fixed bounds');

  await cdp.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await delay(100);
  const reducedMotion = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  assert.equal(reducedMotion.indicator.animationName, 'none');
  assert.ok(
    reducedMotion.widget.transitionDuration
      .split(',')
      .every((value) => Number.parseFloat(value) === 0),
    `Expected no Morph transition under reduced motion, got ${reducedMotion.widget.transitionDuration}`,
  );
  await cdp.send('Emulation.setEmulatedMedia', { features: [] });
  ran('reduced-motion preference');

  const beforeReset = await cdp.evaluate(SNAPSHOT_EXPRESSION);
  const collapse = await clickThroughMorph({
    cdp,
    child: firstChild,
    getLog,
    x: beforeReset.widget.centreX,
    y: beforeReset.widget.centreY,
    state: 'idle',
    targetWidth: CIRCLE_DIAMETER,
    debounceMs: doubleClickIntervalMs,
    morphSampleDelayMs: morphSampleDelay,
    rapidClick: true,
    label: 'collapse',
    duringMidMorph: async () => {
      assert.ok(
        isWidgetWindowName(await hitNameAt(cdp, CAPSULE_ONLY_PROBE.x, CAPSULE_ONLY_PROBE.y)),
        'The Capsule area should stay clickable during the collapse Morph',
      );
    },
  });
  const reset = collapse.settled;
  assert.equal(reset.state, 'idle');
  assert.equal(reset.text, '');
  assert.equal(reset.elapsed.text, '');
  assert.equal(reset.elapsed.display, 'none');
  assert.ok(
    Math.abs(reset.widget.width - CIRCLE_DIAMETER) <= COLLAPSED_WIDTH_TOLERANCE,
    `Expected the contracted ~56px Circle after Reset, got ${reset.widget.width}`,
  );
  assert.equal(reset.widget.height, CAPSULE_HEIGHT);
  assert.equal(reset.widget.borderRadius, '28px');
  assert.ok(
    Math.abs(reset.innerWidth - VISUAL_WIDTH) <= VISUAL_SIZE_TOLERANCE,
    `Expected the fixed ~232px wide Visual window after Reset, got ${reset.innerWidth}`,
  );
  assert.ok(
    Math.abs(reset.innerHeight - VISUAL_HEIGHT) <= VISUAL_SIZE_TOLERANCE,
    `Expected the fixed ~136px tall Visual window after Reset, got ${reset.innerHeight}`,
  );
  assert.equal(reset.screenX, beforeReset.screenX);
  assert.equal(reset.screenY, beforeReset.screenY);
  assert.notEqual(reset.icon.display, 'none');
  assert.equal(reset.indicator.display, 'none');
  assert.ok(
    !isWidgetWindowName(await hitNameAt(cdp, CAPSULE_ONLY_PROBE.x, CAPSULE_ONLY_PROBE.y)),
    'The Capsule-only area should return to Click-through once the Widget is fully Idle',
  );
  assert.ok(
    isWidgetWindowName(await hitNameAt(cdp, reset.widget.centreX, reset.widget.centreY)),
    'The Circle centre should stay clickable once Idle',
  );
  ran(
    'single-click Reset with 480ms collapse Morph, fixed bounds, Debounce ignoring rapid clicks, and Circle shape only once Idle',
  );

  await delay(doubleClickIntervalMs + 150);
  await clickAt(cdp, reset.widget.centreX, reset.widget.centreY);
  const restarted = await waitForSnapshot(
    cdp,
    firstChild,
    getLog,
    'a fresh Running Capsule after Reset',
    5000,
    (candidate) =>
      candidate.state === 'running' &&
      candidate.elapsed.text !== '' &&
      Math.abs(candidate.widget.width - CAPSULE_WIDTH) <= MORPH_WIDTH_TOLERANCE,
  );
  const restartedSeconds = parseElapsedSeconds(restarted.elapsed.text);
  assert.ok(
    restartedSeconds !== null && restartedSeconds <= 2,
    `Expected Elapsed to restart from zero after Reset, got ${restarted.elapsed.text}`,
  );
  ran('fresh Elapsed after Reset');

  const pids = listElectronMainPids(userDataDir);
  assert.equal(pids.length, 1, `Expected one Electron process, found ${pids.length}`);
  const [electronPid] = pids;
  const processCommand = readFileSync(`/proc/${electronPid}/cmdline`, 'utf8');
  assert.ok(
    processCommand.includes(OZONE_PLATFORM_SWITCH),
    'The application should launch pinned to XWayland',
  );
  ran('XWayland pinning and one Electron process');

  secondChild = spawn(
    electronPath,
    [OZONE_PLATFORM_SWITCH, '.', `--user-data-dir=${userDataDir}`],
    { cwd: rootDir, env, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const secondResult = await waitForExit(secondChild, 10000);
  secondChild = undefined;
  assert.equal(
    secondResult.code,
    0,
    `A second launch should exit cleanly; got code ${String(secondResult.code)}, output: ${secondResult.log}`,
  );
  await delay(500);
  assert.equal(firstChild.exitCode, null, 'The first launch should still be running');
  assert.equal(
    listElectronMainPids(userDataDir).length,
    1,
    'A second launch should not create another Widget process',
  );
  const pagesAfterSecondLaunch = await (
    await globalThis.fetch(`http://127.0.0.1:${port}/json/list`)
  ).json();
  assert.equal(
    pagesAfterSecondLaunch.filter(
      (target) => target.type === 'page' && !String(target.url).includes('/input/'),
    ).length,
    1,
    'A second launch should not create another Widget',
  );
  ran('second launch ignored without a second Widget');

  const quitAnchorX = restarted.screenX + restarted.widget.centreX;
  const quitAnchorY = restarted.screenY + restarted.widget.centreY;
  const rememberedDocument = JSON.parse(readFileSync(positionFilePath, 'utf8'));
  assert.ok(
    typeof rememberedDocument === 'object' && rememberedDocument !== null,
    'The remembered Position should be a JSON object',
  );
  assert.deepEqual(Object.keys(rememberedDocument).sort(), ['x', 'y']);
  assert.ok(
    Math.abs(rememberedDocument.x - quitAnchorX) <= 2 &&
      Math.abs(rememberedDocument.y - quitAnchorY) <= 2,
    `The remembered Position should be the dragged Anchor, got (${String(rememberedDocument.x)}, ${String(rememberedDocument.y)}) for (${String(quitAnchorX)}, ${String(quitAnchorY)})`,
  );
  ran('Position persistence in position.json');

  const defaultAnchorX = snapshot.screenX + snapshot.widget.centreX;
  const defaultAnchorY = snapshot.screenY + snapshot.widget.centreY;
  activateTrayQuit(trayItem);
  ran('tray menu Quit activated through the StatusNotifierItem dbusmenu');
  const trayQuitResult = await waitForExit(firstChild, 10000);
  firstChild = undefined;
  assert.equal(
    trayQuitResult.code,
    0,
    `Choosing Quit from the tray menu should exit cleanly; got code ${String(trayQuitResult.code)}: ${trayQuitResult.log}`,
  );
  await delay(300);
  assert.equal(
    listElectronMainPids(userDataDir).length,
    0,
    'Quitting from the tray menu should leave no Widget process behind',
  );
  await waitForTrayItemRemoved(trayItem, 5000);
  ran('tray menu Quit exited cleanly and removed the tray icon');
  await reapElectronProcesses();
  await delay(300);

  const trayItemsBeforeRelaunch = statusNotifierItems();
  const relaunchPort = await getFreePort();
  let relaunchLog = '';
  relaunchedChild = spawn(
    electronPath,
    [
      OZONE_PLATFORM_SWITCH,
      '.',
      `--user-data-dir=${userDataDir}`,
      `--remote-debugging-port=${relaunchPort}`,
    ],
    { cwd: rootDir, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  relaunchedChild.stdout.on('data', (chunk) => {
    relaunchLog += chunk.toString();
  });
  relaunchedChild.stderr.on('data', (chunk) => {
    relaunchLog += chunk.toString();
  });
  const relaunchGetLog = () => relaunchLog.slice(-2000);
  const relaunchTarget = await waitForPageTarget(
    relaunchPort,
    relaunchedChild,
    relaunchGetLog,
    20000,
  );
  relaunchCdp = connectToPage(relaunchTarget.webSocketDebuggerUrl);
  const restored = await waitForSnapshot(
    relaunchCdp,
    relaunchedChild,
    relaunchGetLog,
    'the restored Idle Widget after a quit while Running',
    10000,
    (candidate) => candidate.state === 'idle' && candidate.visibilityState === 'visible',
  );
  assert.equal(restored.state, 'idle', 'Every launch should leave the Timer Idle');
  assert.equal(restored.elapsed.text, '', 'Every launch should leave Elapsed at zero');
  assert.equal(restored.text, '');
  assert.ok(
    Math.abs(restored.innerWidth - VISUAL_WIDTH) <= VISUAL_SIZE_TOLERANCE &&
      Math.abs(restored.innerHeight - VISUAL_HEIGHT) <= VISUAL_SIZE_TOLERANCE,
    `The relaunched Widget should keep the fixed Visual window bounds, got ${String(restored.innerWidth)}x${String(restored.innerHeight)}`,
  );
  const restoredAnchorX = restored.screenX + restored.widget.centreX;
  const restoredAnchorY = restored.screenY + restored.widget.centreY;
  assert.ok(
    Math.abs(restoredAnchorX - quitAnchorX) <= 2 && Math.abs(restoredAnchorY - quitAnchorY) <= 2,
    `The next launch should restore the remembered Position (${String(quitAnchorX)}, ${String(quitAnchorY)}) -> (${String(restoredAnchorX)}, ${String(restoredAnchorY)})`,
  );
  assert.ok(
    Math.abs(restoredAnchorX - defaultAnchorX) > 4 ||
      Math.abs(restoredAnchorY - defaultAnchorY) > 4,
    'The restored Position should be the moved one, not the Default position',
  );
  assert.ok(
    Math.abs(restored.widget.width - CIRCLE_DIAMETER) <= COLLAPSED_WIDTH_TOLERANCE,
    `The next launch should show the Idle Circle, got ${String(restored.widget.width)}`,
  );
  ran('launch after tray Quit restored the moved Position and left the Timer Idle');
  const relaunchedTrayItem = await waitForNewDesktopTimerTrayItem(trayItemsBeforeRelaunch, 5000);
  ran('tray icon re-registered after relaunch');

  await clickAt(relaunchCdp, restored.widget.centreX, restored.widget.centreY, 3);
  await delay(400);
  assert.ok(
    isWidgetWindowName(await hitNameAt(relaunchCdp, QUIT_MENU_PROBE.x, QUIT_MENU_PROBE.y)),
    'The Quit menu should be clickable in the fixed Input window while Idle',
  );
  await clickAt(relaunchCdp, QUIT_MENU_PROBE.x, QUIT_MENU_PROBE.y);
  const quitResult = await waitForExit(relaunchedChild, 10000);
  relaunchedChild = undefined;
  assert.equal(
    quitResult.code,
    0,
    `Choosing Quit from the Widget menu should exit cleanly; got code ${String(quitResult.code)}: ${quitResult.log}`,
  );
  await delay(300);
  assert.equal(
    listElectronMainPids(userDataDir).length,
    0,
    'Quitting should leave no Widget process behind',
  );
  await waitForTrayItemRemoved(relaunchedTrayItem, 5000);
  ran('Widget menu Quit exited cleanly and removed the tray icon');

  console.log(
    `Smoke check passed: the Idle Widget appeared in a fixed ${String(VISUAL_WIDTH)}x${String(VISUAL_HEIGHT)} Visual window with a Circle hit area, a single click Started it with a 480ms flash-free Morph into the Running Capsule, rapid clicks were ignored by the fixed Debounce, a single click Reset it with a 480ms collapse Morph back to the Circle hit area only once Idle, Hold and Drag never changed the Timer, the Quit menu opened over the fixed Input window and dismissed without Reset, runs on XWayland, a second launch created no second Widget, the moved Position was remembered in position.json, choosing Quit from the tray menu exited cleanly, launching again after quitting while Running came back Idle at zero Elapsed at (${String(restoredAnchorX)}, ${String(restoredAnchorY)}), real XTest clicks started and reset the Capsule and passed padding clicks through to a raised normal window beneath, the tray icon registered with the StatusNotifierItem watcher, and choosing Quit from the Widget menu exited cleanly.`,
  );
} catch (error) {
  console.error('Smoke check failed:', error instanceof Error ? error.message : error);
  if (appLog.trim() !== '') {
    console.error('Application output:\n' + appLog.slice(-3000).trim());
  }
  process.exitCode = 1;
} finally {
  try {
    relaunchCdp?.close();
    cdp?.close();
    await stopProcess(firstChild);
    await stopProcess(secondChild);
    await stopProcess(relaunchedChild);
    await reapElectronProcesses();
    if (x11 !== undefined) {
      await x11.send('quit').catch(() => undefined);
      await stopProcess(x11.child);
    }
  } finally {
    console.log(
      `\n${formatSmokeSummary({ ran: ranChecks, skipped: skippedChecks, limitations: KNOWN_LIMITATIONS })}`,
    );
    rmSync(userDataDir, { recursive: true, force: true });
  }
}
