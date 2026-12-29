'use strict';
// The only part that talks to Windows directly. It only asks questions: no keyboard hook, nothing injected into games.
const { covers } = require('../core/cover');
let under = null, moves = 0, kept = 0;
let keyDown = null, tap = null;
let seenApps = null; let bare = null, number = null;
let query = null, key = null, place = null, front = null, error = null;
if (process.platform === 'win32') {
  try {
    const koffi = require('koffi');
    const shell = koffi.load('shell32.dll'), user = koffi.load('user32.dll');
    const q = shell.func('int __stdcall SHQueryUserNotificationState(_Out_ int *state)'), k = user.func('short __stdcall GetAsyncKeyState(int key)');
    const pos = user.func('bool __stdcall SetWindowPos(intptr_t window, intptr_t after, int x, int y, int w, int h, uint32_t flags)');
    place = h => pos(h, 1, 0, 0, 0, 0, 0x0213); // 1 = behind every other window; not moved, not resized, not activated
    query = () => { const o = [0]; return q(o) === 0 ? o[0] : 5; };
    tap = user.func('void __stdcall keybd_event(uint8_t key, uint8_t scan, uint32_t flags, uintptr_t extra)');
    keyDown = n => (k(n) & 0x8000) !== 0;
    key = () => (k(0xA3) & 0x8000) !== 0; // 0xA3 is the right Ctrl key
  } catch (e) { error = e.message; }
  try {
    const koffi = require('koffi'), user = koffi.load('user32.dll'); koffi.struct('ALF_POINT', { x: 'int32_t', y: 'int32_t' });
    const where = user.func('bool __stdcall GetCursorPos(_Out_ ALF_POINT *p)'), at = user.func('intptr_t __stdcall WindowFromPoint(ALF_POINT p)'), root = user.func('intptr_t __stdcall GetAncestor(intptr_t w, uint32_t f)'), name = user.func('int32_t __stdcall GetClassNameW(intptr_t w, _Out_ uint16_t *s, int32_t n)');
    // Is the mouse on the bare desktop, or on this one window of his? Not when another program lies over it.
    bare = h => { const p = {}, b = new Uint16Array(64); if (!where(p)) return false; const w = root(at(p), 2); if (BigInt(w) === BigInt(h)) return true; const n = name(w, b, 64), s = String.fromCharCode(...b.subarray(0, Math.max(0, n))); return s === 'Progman' || s === 'WorkerW'; };
    koffi.struct('ALF_SCREEN', { size: 'uint32_t', all: koffi.array('int32_t', 4), work: koffi.array('int32_t', 4), flags: 'uint32_t', name: koffi.array('uint16_t', 32) }); const near = user.func('intptr_t __stdcall MonitorFromPoint(ALF_POINT p, uint32_t f)'), facts = user.func('GetMonitorInfoW', 'bool', ['intptr_t', koffi.inout(koffi.pointer('ALF_SCREEN'))]);
    // The number Windows gives the screen at this point: \\.\DISPLAY2 is 2
    number = p => { const h = near(p, 0); if (!h) return null; const i = { size: 104, all: [0, 0, 0, 0], work: [0, 0, 0, 0], flags: 0, name: Array(32).fill(0) }; if (!facts(h, i)) return null; const m = /DISPLAY(\d+)/.exec(String.fromCharCode(...i.name)); return m ? +m[1] : null; };
  } catch (e) { error = 'mouse: ' + e.message; }
  try {
    const koffi = require('koffi'), user = koffi.load('user32.dll');
    koffi.struct('ALF_RECT', { left: 'int32_t', top: 'int32_t', right: 'int32_t', bottom: 'int32_t' }); koffi.struct('ALF_MONITOR', { size: 'uint32_t', all: 'ALF_RECT', work: 'ALF_RECT', flags: 'uint32_t' });
    const fg = user.func('intptr_t __stdcall GetForegroundWindow()'), rect = user.func('bool __stdcall GetWindowRect(intptr_t w, _Out_ ALF_RECT *r)'), style = user.func('int32_t __stdcall GetWindowLongW(intptr_t w, int32_t i)'), cls = user.func('int32_t __stdcall GetClassNameW(intptr_t w, _Out_ uint16_t *s, int32_t n)'), from = user.func('intptr_t __stdcall MonitorFromWindow(intptr_t w, uint32_t f)'), info = user.func('bool __stdcall GetMonitorInfoW(intptr_t m, _Inout_ ALF_MONITOR *i)'), pid = user.func('uint32_t __stdcall GetWindowThreadProcessId(intptr_t w, _Out_ uint32_t *p)');
    const kern = koffi.load('kernel32.dll'), openP = kern.func('intptr_t __stdcall OpenProcess(uint32_t a, bool i, uint32_t p)'), closeP = kern.func('bool __stdcall CloseHandle(intptr_t h)'), image = kern.func('bool __stdcall QueryFullProcessImageNameW(intptr_t h, uint32_t f, _Out_ uint16_t *s, _Inout_ uint32_t *n)'), titleOf = user.func('int32_t __stdcall GetWindowTextW(intptr_t w, _Out_ uint16_t *s, int32_t n)'), exes = new Map();
    const exe = w => { const p = [0]; pid(w, p); if (!p[0] || p[0] === process.pid) return null; if (exes.has(p[0])) return exes.get(p[0]); let v = null; const h = openP(0x1000, false, p[0]); if (h) { const b = new Uint16Array(520), n = [520]; if (image(h, 0, b, n)) v = String.fromCharCode(...b.subarray(0, n[0])); closeP(h); } if (exes.size > 400) exes.clear(); exes.set(p[0], v); return v; };
    // The program in front, the programs that have a window, and the title of the music program only. Other titles are never read.
    seenApps = () => { const f = fg(), all = new Set(); let song = null, w = f; for (let i = 0; w && i < 800; i++, w = nextWin(w, 2)) { if (!seenWin(w)) continue; const e = exe(w); if (!e) continue; all.add(e); if (/[\\/]spotify\.exe$/i.test(e) && !song) { const b = new Uint16Array(200), n = titleOf(w, b, 200); song = n > 0 ? String.fromCharCode(...b.subarray(0, n)) : null; } } return { front: f ? exe(f) : null, all: [...all], song }; };
    const nextWin = user.func('intptr_t __stdcall GetWindow(intptr_t w, uint32_t c)'), seenWin = user.func('bool __stdcall IsWindowVisible(intptr_t w)');
    // Is he already behind every open window? Then he must not be moved again, because each move can make the picture flicker.
    under = h => { const b = new Uint16Array(64); let w = nextWin(h, 2); for (let i = 0; w && i < 1500; i++, w = nextWin(w, 2)) { if (!seenWin(w)) continue; const n = cls(w, b, 64), s = String.fromCharCode(...b.subarray(0, Math.max(0, n))); return s === 'Progman' || s === 'WorkerW'; } return true; };
    front = () => {
      const w = fg(); if (!w) return null; const r = {}, m = { size: 40, all: { left: 0, top: 0, right: 0, bottom: 0 }, work: { left: 0, top: 0, right: 0, bottom: 0 }, flags: 0 }, p = [0], b = new Uint16Array(128); if (!rect(w, r) || !info(from(w, 2), m)) return null; pid(w, p); const n = cls(w, b, 128);
      return { rect: [r.left, r.top, r.right, r.bottom], monitor: [m.all.left, m.all.top, m.all.right, m.all.bottom], style: style(w, -16) >>> 0, name: String.fromCharCode(...b.subarray(0, Math.max(0, n))), mine: p[0] === process.pid };
    };
  } catch (e) { error = (error ? error + '; ' : '') + 'front window: ' + e.message; }
}
/** 1 locked, 2 full-screen program, 3 full-screen game, 4 presentation, 5 normal */
const screenState = () => { const q = query ? query() : 5; if (q >= 1 && q <= 4) return q; try { return front && covers(front()) ? 2 : q; } catch (e) { error = 'front window: ' + e.message; front = null; return q; } };
const look = () => { let w = null; try { w = front?.(); } catch (e) { error = e.message; } return { windows: query ? query() : null, front: w, covers: covers(w), error }; };
const handle = win => { const b = win.getNativeWindowHandle(); return b.length === 8 ? b.readBigInt64LE() : b.readInt32LE(); };
const uncovered = win => { if (process.platform !== 'win32') return true; try { return bare ? bare(handle(win)) : false; } catch (e) { error = 'mouse: ' + e.message; bare = null; return false; } };
const screenNumber = p => { try { return number ? number({ x: Math.round(p.x), y: Math.round(p.y) }) : null; } catch (e) { error = 'screens: ' + e.message; number = null; return null; } };
const toBack = win => { if (!place) return false; const b = win.getNativeWindowHandle(); const h = b.length === 8 ? b.readBigInt64LE() : b.readInt32LE(); try { if (under && under(h)) { kept++; return true; } } catch (e) { error = 'order: ' + e.message; under = null; } moves++; return place(h); };
// Only whether some other key is down, never which one. Then right Ctrl is part of a shortcut and not a call for him.
const KEYS = [8, 9, 13, 27, ...Array.from({ length: 15 }, (_, i) => 32 + i), ...Array.from({ length: 43 }, (_, i) => 48 + i), ...Array.from({ length: 28 }, (_, i) => 96 + i), 0xA0, 0xA1, 0xA2, 0xA4, 0xA5, ...Array.from({ length: 7 }, (_, i) => 0xBA + i), 0xDB, 0xDC, 0xDD, 0xDE, 0xDF, 0xE2];
const otherKey = () => keyDown ? KEYS.some(k => keyDown(k)) : false;
// The keys for sound that every keyboard has
const SOUND = { up: 0xAF, down: 0xAE, mute: 0xAD, next: 0xB0, back: 0xB1, play: 0xB3 };
function press(w, n = 1) { if (!tap || !SOUND[w]) return false; for (let i = 0; i < Math.min(n, 20); i++) { tap(SOUND[w], 0, 1, 0); tap(SOUND[w], 0, 3, 0); } return true; }
const rightCtrl = () => key ? key() : false;
const programs = () => { try { return seenApps ? seenApps() : null; } catch (e) { error = 'programs: ' + e.message; seenApps = null; return null; } };
module.exports = { programs, look, screenState, rightCtrl, otherKey, press, toBack, uncovered, screenNumber, moved: () => `${moves} moves, ${kept} times left alone`, works: () => !!query, error: () => error };
