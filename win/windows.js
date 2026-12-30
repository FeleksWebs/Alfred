'use strict';

// Reads and controls visible top-level windows on Windows via koffi.
// Returns safe empty answers on other platforms and never throws.

const isWin = process.platform === 'win32';

const GW_HWNDNEXT = 2;
const GW_OWNER = 4;
const GWL_EXSTYLE = -20;
const WS_EX_TOOLWINDOW = 0x00000080;
const WS_EX_APPWINDOW = 0x00040000;
const DWMWA_EXTENDED_FRAME_BOUNDS = 9;
const DWMWA_CLOAKED = 14;
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
const SWP_NOZORDER_NOACTIVATE = 0x0014;
const SW_MAXIMIZE = 3;
const SW_MINIMIZE = 6;
const SW_RESTORE = 9;
const MAX_STEPS = 2000;

const SKIP_CLASS = new Set([
  'Progman',
  'Shell_TrayWnd',
  'Shell_SecondaryTrayWnd',
  'Windows.UI.Core.CoreWindow',
]);

let lastError = null;
let api = null;

// Pre-allocated buffers reused across all calls on Windows.
let titleBuf = null;
let classBuf = null;
let pathBuf = null;
let pathLenBuf = null;
let pidBuf = null;
let rectBuf = null;
let dwmRectBuf = null;
let cloakBuf = null;

function rememberError(err) {
  lastError = err && err.message ? String(err.message) : String(err);
}

function validHandle(h) {
  return typeof h === 'number' && Number.isSafeInteger(h) && h !== 0;
}

function zeroFrame() {
  return { l: 0, t: 0, r: 0, b: 0 };
}

if (isWin) {
  try {
    const koffi = require('koffi');
    const user = koffi.load('user32.dll');
    const dwm = koffi.load('dwmapi.dll');
    const kernel = koffi.load('kernel32.dll');

    api = {
      getTopWindow: user.func('intptr_t __stdcall GetTopWindow(intptr_t hwnd)'),
      getWindow: user.func('intptr_t __stdcall GetWindow(intptr_t hwnd, uint32_t cmd)'),
      isWindow: user.func('int __stdcall IsWindow(intptr_t hwnd)'),
      isWindowVisible: user.func('int __stdcall IsWindowVisible(intptr_t hwnd)'),
      isIconic: user.func('int __stdcall IsIconic(intptr_t hwnd)'),
      isZoomed: user.func('int __stdcall IsZoomed(intptr_t hwnd)'),
      getWindowTextLengthW: user.func('int __stdcall GetWindowTextLengthW(intptr_t hwnd)'),
      getWindowTextW: user.func('int __stdcall GetWindowTextW(intptr_t hwnd, uint16_t *buf, int maxCount)'),
      getClassNameW: user.func('int __stdcall GetClassNameW(intptr_t hwnd, uint16_t *buf, int maxCount)'),
      getWindowLongW: user.func('uint32_t __stdcall GetWindowLongW(intptr_t hwnd, int index)'),
      getWindowRect: user.func('int __stdcall GetWindowRect(intptr_t hwnd, int32_t *rect)'),
      getWindowThreadProcessId: user.func('uint32_t __stdcall GetWindowThreadProcessId(intptr_t hwnd, uint32_t *pid)'),
      setWindowPos: user.func('int __stdcall SetWindowPos(intptr_t window, intptr_t after, int x, int y, int w, int h, uint32_t flags)'),
      showWindow: user.func('int __stdcall ShowWindow(intptr_t hwnd, int cmd)'),
      setForegroundWindow: user.func('int __stdcall SetForegroundWindow(intptr_t hwnd)'),
      dwmGetWindowAttribute: dwm.func('int32_t __stdcall DwmGetWindowAttribute(intptr_t hwnd, uint32_t attr, void *out, uint32_t size)'),
      openProcess: kernel.func('intptr_t __stdcall OpenProcess(uint32_t access, int inherit, uint32_t pid)'),
      queryFullProcessImageNameW: kernel.func('int __stdcall QueryFullProcessImageNameW(intptr_t proc, uint32_t flags, uint16_t *buf, uint32_t *size)'),
      closeHandle: kernel.func('int __stdcall CloseHandle(intptr_t handle)'),
    };

    titleBuf = new Uint16Array(512);
    classBuf = new Uint16Array(256);
    pathBuf = new Uint16Array(1024);
    pathLenBuf = new Uint32Array(1);
    pidBuf = new Uint32Array(1);
    rectBuf = new Int32Array(4);
    dwmRectBuf = new Int32Array(4);
    cloakBuf = new Uint32Array(1);
  } catch (err) {
    rememberError(err);
    api = null;
  }
}

function decodeUtf16(buf, len) {
  if (!len || len <= 0) return '';
  return Buffer.from(buf.buffer, buf.byteOffset, len * 2).toString('utf16le');
}

function readAppName(pid) {
  if (!pid) return '';
  const proc = api.openProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
  if (!proc) return '';
  try {
    pathLenBuf[0] = pathBuf.length;
    if (!api.queryFullProcessImageNameW(proc, 0, pathBuf, pathLenBuf)) return '';
    const full = decodeUtf16(pathBuf, pathLenBuf[0]);
    if (!full) return '';
    const slash = Math.max(full.lastIndexOf('\\'), full.lastIndexOf('/'));
    const base = (slash >= 0 ? full.slice(slash + 1) : full).toLowerCase();
    return base.endsWith('.exe') ? base.slice(0, -4) : base;
  } finally {
    api.closeHandle(proc);
  }
}

function readVisibleRect(h) {
  if (api.dwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS, dwmRectBuf, 16) === 0) {
    return {
      x: dwmRectBuf[0],
      y: dwmRectBuf[1],
      width: dwmRectBuf[2] - dwmRectBuf[0],
      height: dwmRectBuf[3] - dwmRectBuf[1],
    };
  }
  if (api.getWindowRect(h, rectBuf)) {
    return {
      x: rectBuf[0],
      y: rectBuf[1],
      width: rectBuf[2] - rectBuf[0],
      height: rectBuf[3] - rectBuf[1],
    };
  }
  return { x: 0, y: 0, width: 0, height: 0 };
}

function readFrame(h) {
  if (!api.getWindowRect(h, rectBuf)) return zeroFrame();
  if (api.dwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS, dwmRectBuf, 16) !== 0) {
    return zeroFrame();
  }
  return {
    l: dwmRectBuf[0] - rectBuf[0],
    t: dwmRectBuf[1] - rectBuf[1],
    r: rectBuf[2] - dwmRectBuf[2],
    b: rectBuf[3] - dwmRectBuf[3],
  };
}

function list() {
  if (!isWin || !api) return [];
  try {
    const out = [];
    let h = api.getTopWindow(0);
    let steps = 0;

    while (h && steps < MAX_STEPS) {
      steps++;
      const cur = h;
      h = api.getWindow(cur, GW_HWNDNEXT);

      if (!api.isWindowVisible(cur)) continue;

      const tlen = api.getWindowTextLengthW(cur);
      if (tlen <= 0) continue;
      const gotTitle = api.getWindowTextW(cur, titleBuf, titleBuf.length);
      const title = decodeUtf16(titleBuf, gotTitle);
      if (!title.trim()) continue;

      const exStyle = api.getWindowLongW(cur, GWL_EXSTYLE);
      if ((exStyle & WS_EX_TOOLWINDOW) !== 0) continue;

      const owner = api.getWindow(cur, GW_OWNER);
      if (owner && (exStyle & WS_EX_APPWINDOW) === 0) continue;

      const gotClass = api.getClassNameW(cur, classBuf, classBuf.length);
      const cls = decodeUtf16(classBuf, gotClass);
      if (SKIP_CLASS.has(cls)) continue;

      cloakBuf[0] = 0;
      if (api.dwmGetWindowAttribute(cur, DWMWA_CLOAKED, cloakBuf, 4) === 0 && cloakBuf[0] !== 0) {
        continue;
      }

      pidBuf[0] = 0;
      api.getWindowThreadProcessId(cur, pidBuf);
      const pid = pidBuf[0];

      const state = api.isIconic(cur) ? 'min' : (api.isZoomed(cur) ? 'max' : 'normal');

      out.push({
        h: Number(cur),
        title,
        app: readAppName(pid),
        rect: readVisibleRect(cur),
        state,
        mine: pid === process.pid,
      });
    }

    return out;
  } catch (err) {
    rememberError(err);
    return [];
  }
}

function frame(h) {
  if (!isWin) return null;
  if (!api || !validHandle(h)) return zeroFrame();
  try {
    if (!api.isWindow(h)) return zeroFrame();
    return readFrame(h);
  } catch (err) {
    rememberError(err);
    return zeroFrame();
  }
}

function move(h, rect) {
  if (!isWin || !api) return false;
  try {
    if (!validHandle(h) || !rect || typeof rect !== 'object') return false;
    if (
      !Number.isFinite(rect.x) ||
      !Number.isFinite(rect.y) ||
      !Number.isFinite(rect.width) ||
      !Number.isFinite(rect.height) ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      return false;
    }
    if (!api.isWindow(h)) return false;

    if (api.isZoomed(h) || api.isIconic(h)) {
      api.showWindow(h, SW_RESTORE);
    }

    // Move twice so a second monitor with a different DPI scale gets the right border.
    for (let pass = 0; pass < 2; pass++) {
      const b = readFrame(h);
      const ok = api.setWindowPos(
        h,
        0,
        Math.round(rect.x - b.l),
        Math.round(rect.y - b.t),
        Math.round(rect.width + b.l + b.r),
        Math.round(rect.height + b.t + b.b),
        SWP_NOZORDER_NOACTIVATE
      );
      if (!ok) return false;
    }

    return true;
  } catch (err) {
    rememberError(err);
    return false;
  }
}

function show(h, how) {
  if (!isWin || !api) return false;
  try {
    if (!validHandle(h) || !api.isWindow(h)) return false;

    if (how === 'max') {
      api.showWindow(h, SW_MAXIMIZE);
      return true;
    }
    if (how === 'min') {
      api.showWindow(h, SW_MINIMIZE);
      return true;
    }
    if (how === 'back') {
      api.showWindow(h, SW_RESTORE);
      return true;
    }
    if (how === 'front') {
      if (api.isIconic(h)) {
        api.showWindow(h, SW_RESTORE);
      }
      return Boolean(api.setForegroundWindow(h));
    }
    return false;
  } catch (err) {
    rememberError(err);
    return false;
  }
}

function alive(h) {
  if (!isWin || !api) return false;
  try {
    if (!validHandle(h)) return false;
    return Boolean(api.isWindow(h));
  } catch (err) {
    rememberError(err);
    return false;
  }
}

function error() {
  return lastError;
}

module.exports = {
  list,
  frame,
  move,
  show,
  alive,
  error,
};
