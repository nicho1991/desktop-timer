import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const electronPath = require('electron');
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const display = process.env.DISPLAY ?? ':0';
const env = { ...process.env, DISPLAY: display };

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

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
          (target) => target.type === 'page' && typeof target.webSocketDebuggerUrl === 'string',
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

  return {
    async evaluate(expression) {
      await opened;
      const id = nextId;
      nextId += 1;
      const result = await new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        socket.send(
          JSON.stringify({
            id,
            method: 'Runtime.evaluate',
            params: { expression, returnByValue: true, awaitPromise: true },
          }),
        );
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

const SNAPSHOT_EXPRESSION = `(() => {
  const widget = document.querySelector('#widget');
  if (document.readyState !== 'complete' || !widget || !window.desktopTimer) return null;
  if (document.documentElement.style.getPropertyValue('--accent') === '') return null;
  const style = getComputedStyle(widget);
  const rect = widget.getBoundingClientRect();
  const icon = widget.querySelector('.start-icon');
  const iconStyle = icon ? getComputedStyle(icon) : null;
  const iconRect = icon ? icon.getBoundingClientRect() : null;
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
    },
    bodyPointerEvents: getComputedStyle(document.body).pointerEvents,
    accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
    icon: icon && iconStyle && iconRect ? {
      width: iconRect.width,
      height: iconRect.height,
      fill: iconStyle.fill,
      path: icon.querySelector('path')?.getAttribute('d') ?? null,
    } : null,
    dark: window.matchMedia('(prefers-color-scheme: dark)').matches,
    hasWindowRequire: typeof window.require,
    hasWindowProcess: typeof window.process,
    bridgeKeys: Object.keys(window.desktopTimer).sort(),
    csp: cspMeta ? cspMeta.getAttribute('content') : null,
  };
})()`;

async function waitForIdleSnapshot(cdp, child, getLog, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `The application exited before the Idle Widget was ready (code ${String(child.exitCode)}): ${getLog()}`,
      );
    }
    try {
      const snapshot = await cdp.evaluate(SNAPSHOT_EXPRESSION);
      if (snapshot !== null && snapshot !== undefined) {
        return snapshot;
      }
    } catch {
      // The page target may not be ready for evaluation yet.
    }
    await delay(100);
  }
  throw new Error('The Idle Widget did not become ready in the renderer');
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

const userDataDir = mkdtempSync(path.join(tmpdir(), 'desktop-timer-smoke-'));
let firstChild;
let secondChild;
let cdp;
let appLog = '';

try {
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
  const snapshot = await waitForIdleSnapshot(cdp, firstChild, getLog, 10000);

  assert.equal(snapshot.title, 'Desktop Timer');
  assert.equal(snapshot.state, 'idle');
  assert.equal(snapshot.text, '');
  assert.equal(snapshot.visibilityState, 'visible');
  assert.equal(snapshot.hidden, false);
  assert.ok(
    Math.abs(snapshot.innerWidth - 136) <= 4,
    `Expected a ~136px wide transparent window, got ${snapshot.innerWidth}`,
  );
  assert.ok(
    Math.abs(snapshot.innerHeight - 136) <= 4,
    `Expected a ~136px tall transparent window, got ${snapshot.innerHeight}`,
  );
  assert.equal(snapshot.widget.width, 56);
  assert.equal(snapshot.widget.height, 56);
  assert.ok(
    Math.abs(snapshot.widget.centreX - snapshot.innerWidth / 2) <= 1,
    'The Idle Circle should be centred horizontally in the window',
  );
  assert.ok(
    Math.abs(snapshot.widget.centreY - snapshot.innerHeight / 2) <= 1,
    'The Idle Circle should be centred vertically in the window',
  );
  assert.equal(snapshot.widget.borderRadius, '28px');
  assert.ok(Number.parseFloat(snapshot.widget.borderTopWidth) > 0);
  assert.equal(snapshot.widget.borderTopStyle, 'solid');
  assert.notEqual(snapshot.widget.boxShadow, 'none');
  assert.equal(snapshot.widget.pointerEvents, 'auto');
  assert.equal(snapshot.bodyPointerEvents, 'none');
  assert.equal(
    snapshot.widget.backgroundColor,
    snapshot.dark ? 'rgb(42, 46, 50)' : 'rgb(252, 252, 252)',
  );
  assert.match(snapshot.accent, /^#[0-9a-f]{6}$/);
  assert.deepEqual(snapshot.icon, {
    width: 18,
    height: 18,
    fill: hexToRgb(snapshot.accent),
    path: 'M8 5v14l11-7z',
  });
  assert.equal(snapshot.hasWindowRequire, 'undefined');
  assert.equal(snapshot.hasWindowProcess, 'undefined');
  assert.deepEqual(snapshot.bridgeKeys, ['getAccentColor', 'notifyReady']);
  assert.ok(snapshot.csp !== null && snapshot.csp.includes("default-src 'none'"));
  assert.ok(snapshot.csp.includes("script-src 'self'"));
  assert.ok(snapshot.csp.includes("style-src 'self'"));

  const pids = listElectronMainPids(userDataDir);
  assert.equal(pids.length, 1, `Expected one Electron process, found ${pids.length}`);
  const [electronPid] = pids;
  const processCommand = readFileSync(`/proc/${electronPid}/cmdline`, 'utf8');
  assert.ok(
    processCommand.includes('--ozone-platform=x11'),
    'The application should launch pinned to XWayland',
  );

  secondChild = spawn(
    electronPath,
    ['--ozone-platform=x11', '.', `--user-data-dir=${userDataDir}`],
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
    pagesAfterSecondLaunch.filter((target) => target.type === 'page').length,
    1,
    'A second launch should not create another Widget',
  );

  console.log(
    `Smoke check passed: the Idle Widget appeared (${snapshot.dark ? 'dark' : 'light'} Surface, Accent ${snapshot.accent}, ${String(snapshot.innerWidth)}x${String(snapshot.innerHeight)} window), runs on XWayland, and a second launch created no second Widget.`,
  );
} catch (error) {
  console.error('Smoke check failed:', error instanceof Error ? error.message : error);
  if (appLog.trim() !== '') {
    console.error('Application output:\n' + appLog.slice(-3000).trim());
  }
  process.exitCode = 1;
} finally {
  cdp?.close();
  await stopProcess(firstChild);
  await stopProcess(secondChild);
  rmSync(userDataDir, { recursive: true, force: true });
}
