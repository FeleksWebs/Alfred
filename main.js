'use strict';
const { app, BrowserWindow, Tray, Menu, nativeImage, screen, shell, ipcMain, safeStorage, powerMonitor, powerSaveBlocker, session, utilityProcess, dialog, clipboard } = require('electron');
const path = require('path');
const { taskForAI, aboutMe, isRequest } = require('./core/asked');
const { Store } = require('./core/store'), { Memory } = require('./core/memory'), { Todo } = require('./core/todo'), { Reminders } = require('./core/reminders'), { Jobs, single } = require('./core/jobs'), { Questions } = require('./core/questions'), { Talk } = require('./core/talk'), { icon } = require('./core/icon'), { dark } = require('./core/sun'), { yesNo } = require('./core/answers'), { iso, parseWhen, say: sayDate, longDate } = require('./core/dates'), native = require('./win/native'), LOOKS = require('./core/looks'), PEEK = require('./core/peek'), RAIL = require('./core/rail'), DOCK = require('./core/dock'), SUMM = require('./core/summary'), SKILL = require('./core/skill'), HOT = require('./core/hot'), WALK = require('./core/walk'), STUDY = require('./core/study'), ARR = require('./core/arrange'), WINS = require('./win/windows'), NOTE = require('./core/note'), JOUR = require('./core/journal'), { Self } = require('./core/self'), { alike } = require('./core/memory'), READF = require('./core/readwork'), HABITS = require('./core/habits'), LEARN = require('./core/learn'), MANNER = require('./core/manner'), KOR = require('./core/korean'), pc = require('./core/pccheck'), { Brain, findHistory } = require('./core/brain'), { Wishes, missed, honest } = require('./core/wishes'), { makeAct, short } = require('./core/act'), { run: runExam, report: examReport, CASES } = require('./core/exam'), STRESS = require('./core/stress'), { look } = require('./core/open'), { Calendar } = require('./core/calendar'), { offer } = require('./core/advice'), { Team, yesTeam, keepAsk, reuseAsk, isPersonal, cancels, NAME: TEAM } = require('./core/team'), { Mail, pick: pickMail } = require('./core/mail'), { secret } = require('./core/memory'), { nameOf } = require('./core/asked'), { compose, hide: hidePrivate } = require('./core/report'), CALW = require('./core/calwrite'), CALE = require('./core/caledit'), FIND = require('./core/find'), EVE = require('./core/evening'), GROUPS = require('./core/groups'), TODAY = require('./core/today'), CARD = require('./core/daycard'), USE = require('./core/usage'), { Ear } = require('./core/hear'), { Mouth } = require('./core/mouth'), { pieces } = require('./core/aloud'), SETTINGS = require('./core/settings'), AIS = require('./core/ais'), RELAY = require('./core/relay'), UPDATER = require('./core/updater'), TRIAGE = require('./core/triage'), BUGINBOX = require('./core/buginbox'), SETUP = require('./core/setup'), SCREENS = require('./core/screens'), TABS = require('./core/tabs'), CHATSIZE = require('./core/chatsize'), { Overlay } = require('./core/overlay'), FLING = require('./core/fling'), { cleanSinks, pickSink, matchSink } = require('./core/sink');

app.setName('Alfred Desk Buddy'); // his data lives in the Windows user folder, never in the project folder
if (process.env.ALFRED_DATA) app.setPath('userData', process.env.ALFRED_DATA);
for (const s of ['disable-component-update', 'disable-background-networking', 'disable-domain-reliability', 'no-pings']) app.commandLine.appendSwitch(s); // the browser engine may not call home either
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND'); app.commandLine.appendSwitch('no-proxy-server'); // and if it tries, it finds nothing
// He draws himself without the graphics card. That card loads the local AI and runs games, and then a picture on it can blink white.
if (!process.env.ALFRED_GPU) app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion'); // the ring keeps its picture while windows cover it
if (!app.requestSingleInstanceLock()) app.quit();
const SIZES = { small: 74, normal: 96, large: 124 }, WIN = { w: 1040, h: 800 };
let wishes, brain, store, set, memory, todo, reminders, jobs, questions, talk, tray, ring, chat, mem, cfg, dayWin, teamWin = null, teamLog = null, bugsWin = null, setupWin = null, launch, ringReady = false, chatReady = false;
let shown = false, quietAt = 0, busy = 0, hold = false, flying = false, display = null, current = null, iconNow = { colour: 'white', shape: 'ring' }, iconTok = 0, chatLog = [], sayT = 0, lastState = '', held = false, news = 0;
const sir = () => set.sir, T = t => typeof t === 'string' ? t.replace(/\bAI team\b/g, set.teamName || 'online team') : t, S = t => T(talk.s(t)), page = f => path.join(__dirname, 'ui', f);
const opts = extra => ({ show: false, frame: false, transparent: true, resizable: false, thickFrame: false, hasShadow: false, roundedCorners: false, skipTaskbar: true, maximizable: false, minimizable: false, fullscreenable: false, backgroundColor: '#00000000', webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged }, ...extra });

// ---------- the ring ----------
const R = () => SIZES[set.size] || SIZES.normal, RS = () => out && !out.full ? Math.round(R() * .6) : R(), OFF = r => r * 1.75 + 64;
let out = null, ringDrag = null, ringFling = null; // out: { id, x, y, full? }. ringDrag / ringFling: active mouse drag or inertial glide
function stopFling() { if (ringFling) { clearInterval(ringFling.t); ringFling = null; } }
function makeRing() {
  stopFling(); ringReady = false; ring = new BrowserWindow(opts({ width: WIN.w, height: WIN.h, focusable: false, title: 'Alfred' }));
  ring.setIgnoreMouseEvents(true); onSpot = false; spots = []; ringDrag = null; ring.setMenu(null); ring.loadFile(page('ring.html'));
  ring.webContents.on('render-process-gone', () => { if (!app.quitting) { ring.destroy(); makeRing(); } }); // he comes back by himself
}
const mid = d => ({ x: Math.round(d.workArea.x + d.workArea.width / 2), y: Math.round(d.workArea.y + d.workArea.height * .42) });
function placeWin(w, b) { w.setBounds(b); const got = w.getBounds(); if (got.x !== b.x || got.y !== b.y || got.width !== b.width || got.height !== b.height) w.setBounds(b); }
function putRing(d) { display = d; if (out && out.id !== d.id) out = null; if (out) { const r = RS(), w = out.full ? Math.min(WIN.w, d.workArea.width) : Math.max(420, r * 5), h = out.full ? Math.min(WIN.h, d.workArea.height) : Math.round(OFF(r) + r * 1.8 + 110); return placeWin(ring, { x: Math.round(out.x - w / 2), y: Math.round(out.y - OFF(r)), width: w, height: h }); } const m = mid(d), off = OFF(R()), width = Math.min(WIN.w, d.workArea.width), height = Math.min(WIN.h, d.workArea.height); placeWin(ring, { x: Math.max(d.workArea.x, Math.round(m.x - width / 2)), y: Math.max(d.workArea.y, Math.round(m.y - off)), width, height }); }
const freeDisplay = () => { const m = mainScreen(); if (m) return m; const all = screen.getAllDisplays(), used = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()); return all.find(d => d.id !== used.id) || used; };
// Today beside the ring. Looked at every few seconds at most; the calendar files are only read again when they changed.
let dayAt = 0, dayV = null; const todoToday = () => { const now = new Date(), mid0 = +new Date(now.getFullYear(), now.getMonth(), now.getDate()), day = iso(now), openL = [], doneL = []; for (const i of todo.d.items) { if (i.done) { if (i.done >= mid0) doneL.push(i); } else if (!i.day || i.day <= day) openL.push(i); } const some = openL.slice(0, 40), room = 40 - some.length, keep = new Set([...some, ...(room > 0 ? doneL.slice(-room) : [])]); return todo.d.items.filter(i => keep.has(i)).map(i => ({ id: i.id, text: i.text, done: !!i.done })); };
// The ring lets every click through. Only while the mouse is on his circle or his buttons, and nothing lies over him, does it take clicks.
let spots = [], onSpot = false, spotSeen = false;
function takeClicks(on) { if (on === onSpot || !ring || ring.isDestroyed()) return; onSpot = on; if (on && !spotSeen) { spotSeen = true; noteVoice('the mouse reached his to-do list'); } ring.setIgnoreMouseEvents(!on); if (!on) ring.webContents.send('over', null); }
setInterval(() => { if (ringDrag) return; if (!ring || ring.isDestroyed()) return; const can = shown && !busy && !flying && ring.isVisible(); if (!onSpot && !can) return; const p = screen.getCursorScreenPoint(), b = ring.getBounds(), x = p.x - b.x, y = p.y - b.y, r = RS(), inCircle = Math.hypot(x - b.width / 2, y - OFF(r)) <= r * 1.45, inSpot = !overlay.onTop && spots.some(s => x >= s[0] && y >= s[1] && x < s[0] + s[2] && y < s[1] + s[3]); takeClicks(can && (inCircle || inSpot) && (overlay.onTop || native.uncovered(ring))); }, 60);
function runFling(from, res, dst, d) {
  stopFling();
  const reduced = require('electron').systemPreferences.getAnimationSettings().prefersReducedMotion;
  const finish = () => {
    stopFling();
    if (!ring || ring.isDestroyed()) return;
    out = { id: dst.id, x: res.x, y: res.y, full: d.full };
    putRing(dst);
    if (!d.wasTop && !overlay.onTop && !set.top) { ring.setAlwaysOnTop(false); native.toBack(ring); }
    push();
  };
  if (reduced || res.duration <= 0) return finish();
  const t0 = Date.now();
  ring.setAlwaysOnTop(true, 'floating');
  const tick = () => {
    if (!ring || ring.isDestroyed() || busy || set.hid || flying) return stopFling();
    const p = FLING.step(from, res, Date.now() - t0, res.duration);
    placeWin(ring, { x: Math.round(p.x - d.w / 2), y: Math.round(p.y - OFF(d.r)), width: d.w, height: d.h });
    display = screen.getDisplayNearestPoint({ x: p.x, y: p.y });
    if (p.done) finish();
  };
  ringFling = { t: setInterval(tick, 14) };
  tick();
}
function dragRing(step) {
  if (!ring || ring.isDestroyed() || flying || busy) { ringDrag = null; stopFling(); return; }
  const p = screen.getCursorScreenPoint(), t = Date.now();
  if (step === 'start') {
    stopFling();
    const b = ring.getBounds(), r = RS();
    ringDrag = { ox: b.x + b.width / 2 - p.x, oy: b.y + OFF(r) - p.y, w: b.width, h: b.height, r, full: out ? !!out.full : true, wasTop: overlay.onTop || !!set.top, lastMove: 0, samples: [{ x: p.x, y: p.y, t }] };
    clearTimeout(standT); ring.setAlwaysOnTop(true, 'floating'); onSpot = true; ring.setIgnoreMouseEvents(false); return;
  }
  if (!ringDrag) return;
  if (step === 'move') {
    ringDrag.samples.push({ x: p.x, y: p.y, t }); if (ringDrag.samples.length > 24) ringDrag.samples.shift();
    if (t - ringDrag.lastMove < 10) return;
    ringDrag.lastMove = t;
    const cx = p.x + ringDrag.ox, cy = p.y + ringDrag.oy;
    placeWin(ring, { x: Math.round(cx - ringDrag.w / 2), y: Math.round(cy - OFF(ringDrag.r)), width: ringDrag.w, height: ringDrag.h });
    display = screen.getDisplayNearestPoint({ x: Math.round(cx), y: Math.round(cy) }); return;
  }
  const d = ringDrag; ringDrag = null; d.samples.push({ x: p.x, y: p.y, t });
  const all = screen.getAllDisplays(), cx = p.x + d.ox, cy = p.y + d.oy, cur = screen.getDisplayNearestPoint({ x: Math.round(cx), y: Math.round(cy) });
  const res = FLING.target({ id: cur.id, x: cx, y: cy }, d.samples, all, d.r), dst = all.find(q => q.id === res.id) || cur;
  walk?.called(); lastOut = null; homeId = dst.id;
  if (res.mode === 'drop' || Math.hypot(res.x - cx, res.y - cy) < 8) {
    out = { id: dst.id, x: res.x, y: res.y, full: d.full }; putRing(dst);
    if (!d.wasTop && !overlay.onTop && !set.top) { ring.setAlwaysOnTop(false); native.toBack(ring); }
    push(); return;
  }
  runFling({ x: cx, y: cy }, res, dst, d);
}
function dayNow() { if (set.day === false || !calendar || !reminders || !todo) return null; if (Date.now() - dayAt < 4000) return dayV; dayAt = Date.now(); const now = new Date(), a = new Date(now.getFullYear(), now.getMonth(), now.getDate()), b = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1); try { dayV = TODAY.today({ now, events: calendar.between(a, b), reminders: reminders.list(), jobs: todo.open }); const list = todoToday(); if (list.length) dayV = { ...(dayV || { top: null, next: null, then: null, more: 0, clear: false, todo: [], todoMore: 0 }), list }; } catch (e) { dayV = null; logErr('today: ' + e.message); } return dayV; }
const overlay = new Overlay({
  settleMs: 2000,
  fadeFallbackMs: 3000,
  isBusy: () => !!busy || !!set.hid || flying || !ring || ring.isDestroyed() || !ringReady,
  isActive: () => held || phase === 'on' || phase === 'work' || asking || !!reading || !!(mouth && (mouth.on || mouth.busy || mouth.queue.length || mouth.sound.length)),
  onRise: fromBack => {
    if (!ring || ring.isDestroyed()) return;
    takeClicks(false);
    if (!display || !screen.getAllDisplays().some(d => d.id === display.id)) putRing(freeDisplay());
    ring.setAlwaysOnTop(true, 'floating');
    if (!ring.isVisible()) ring.showInactive();
    if (fromBack && ringReady) ring.webContents.send('rise');
    awake(20);
    push();
  },
  onFade: () => {
    clearTimeout(sayT);
    push({ say: '', label: '' });
  },
  onBack: () => {
    if (ring && !ring.isDestroyed()) {
      ring.setAlwaysOnTop(false);
      if (ring.isVisible()) native.toBack(ring);
    }
    push();
  }
});
const stepRow = () => { const v = talk.steps.view(); return { id: 'steps', name: v.name, text: v.text, pct: null, state: 'busy', late: false, left: null }; };
const view = () => ({ work: !busy && (loading || !!reading || teamBusy || jobs.view().some(j => j.state === 'busy')), think: thinkNow(), day: overlay.showDay && (!out || out.full) ? dayNow() : null, show: !set.hid && overlay.showRing(shown, busy, flying === true), fade: overlay.fade, R: RS(), quiet: shown && Date.now() > quietAt && (!overlay.onTop || overlay.stay), stay: overlay.stay && overlay.onTop, dim: dark(new Date()), look: LOOKS.forRing(set.look), jobs: busy || set.hid || flying || chatOpen ? [] : talk?.steps?.on ? [stepRow()] : overlay.onTop ? [] : single(jobs.view()), dots: memory.dots(), hear: held });
// The ring normally lives on the desktop behind open windows. When you talk or write to him,
// he rises on top of windows on his current screen, then slowly fades out and quietly returns behind them.
function layer() { if (ring && !ring.isDestroyed() && ring.isVisible() && !overlay.onTop) native.toBack(ring); }
function push(extra = {}) { if (!ringReady) return; const v = { ...view(), ...extra }, k = JSON.stringify(v); if (k === lastState && !Object.keys(extra).length) return; lastState = JSON.stringify(view()); if ((v.show || v.jobs.length || overlay.onTop) && !ring.isVisible()) { if (!display || !screen.getAllDisplays().some(d => d.id === display.id)) putRing(freeDisplay()); ring.showInactive(); } layer(); ring.webContents.send('state', v); setTimeout(layer, 60); }
const light = (colour, mode) => ringReady && ring.webContents.send('light', { colour, mode });
const awake = (s = 12) => { quietAt = Math.max(quietAt, Date.now() + s * 1000); };
const keepShown = on => { if (set.shown !== on) { set.shown = on; store.save('settings', set); } };
function call(hello = true) { if (busy) return; if (set.hid) { set.hid = false; saveSet(); menu(); chatMenu(); } keepShown(true); if (!shown) { putRing(freeDisplay()); shown = true; } awake(); push(); seen(); if (hello) words(S('Hello, {sir}.')); }
function hide() { keepShown(false); shown = false; clearTimeout(sayT); push({ say: '', label: '', shape: null, green: false }); light(null, 0); }
/** Words under the ring, written letter by letter. */
function words(t, s = 6, extra = {}) { clearTimeout(sayT); awake(s + 3); push({ say: t, ...extra }); sayT = setTimeout(() => { push({ say: '', shape: null, green: false, label: '' }); if (!hold && !shown) return; if (!hold) return; hold = false; shown = false; push(); }, s * 1000 + t.length * 32); }
/** Shows himself for a moment, then hides again if he was hidden. */
function appear(t, s, extra) { if (set.hid) return; if (!shown) { hold = true; putRing(freeDisplay()); shown = true; } words(t, s, extra); }

// ---------- flying to the other monitor ----------
// Screens are counted from left to right, the way they stand on the desk
const winNumbers = all => Object.fromEntries(all.map(d => { const c = { x: d.bounds.x + d.bounds.width / 2, y: d.bounds.y + d.bounds.height / 2 }; return [d.id, native.screenNumber(process.platform === 'win32' ? screen.dipToScreenPoint(c) : c)]; }));
const screenSet = now => { const all = screen.getAllDisplays(); return { all, now, primary: screen.getPrimaryDisplay(), saved: set.screens || {}, win: winNumbers(all) }; }, screenFor = (to, _all, now) => SCREENS.pick(to, screenSet(now));
/** A big number on every screen for a few seconds, like Windows does it */
async function showNumbers() {
  if (busy) return; const o = screenSet(null), n = SCREENS.numbers(o.all, o.saved, o.win), main = SCREENS.found(o.saved.main, o.all), names = Object.entries(o.saved.names || {}), wins = [];
  for (const d of o.all) { const w = new BrowserWindow(opts({ width: 320, height: 260, focusable: false, alwaysOnTop: true })), name = names.find(([, k]) => SCREENS.found(k, o.all)?.id === d.id)?.[0]; w.setIgnoreMouseEvents(true); w.setAlwaysOnTop(true, 'floating'); placeWin(w, { x: Math.round(d.workArea.x + d.workArea.width / 2 - 160), y: Math.round(d.workArea.y + d.workArea.height / 2 - 130), width: 320, height: 260 }); w.readyFor = () => { if (busy || w.isDestroyed()) return; w.webContents.send('state', { n: n.get(d.id), name: [main?.id === d.id ? 'main monitor' : '', name || ''].filter(Boolean).join(', ') }); w.showInactive(); }; w.loadFile(page('number.html')); wins.push(w); }
  setTimeout(() => wins.forEach(w => !w.isDestroyed() && w.destroy()), 6500);
}
const mainScreen = () => set?.screens?.main ? SCREENS.found(set.screens.main, screen.getAllDisplays()) : null;
/** What his monitors are for: core/desk.js. Names go to the monitors, programs get a home (set.homes: program -> monitor) */
const DESK = require('./core/desk'), spot = d => { const l = SCREENS.row(screen.getAllDisplays()), i = l.findIndex(x => x.id === d?.id); return i < 0 ? null : i === 0 ? 'left' : i === l.length - 1 ? 'right' : l.length === 3 ? 'middle' : null; };
const deskPlaces = () => { const o = {}, all = screen.getAllDisplays(); for (const [n, k] of Object.entries(set.screens?.names || {})) { const p = spot(SCREENS.found(k, all)); if (p && n !== 'tv') o[n] = p; } return o; }, homeOf = app => SCREENS.found((set.homes || {})[String(app).toLowerCase()], screen.getAllDisplays());
function deskOp(r) {
  const all = screen.getAllDisplays(), was = structuredClone([set.screens || null, set.homes || null]), o = screenSet(null), names = d => Object.entries(set.screens?.names || {}).filter(([, k]) => SCREENS.found(k, all)?.id === d.id).map(([n]) => n), apps = d => Object.keys(set.homes || {}).filter(a => homeOf(a)?.id === d.id);
  const list = SCREENS.row(all).map(d => ({ of: spot(d), main: mainScreen()?.id === d.id, names: names(d), apps: apps(d) })).filter(x => x.of && (x.main || x.names.length || x.apps.length));
  if (r.op === 'tell') return answer(list.length ? `${DESK.say(list)} Is that right, {sir}?`.replace(' Is that right, {sir}?', '') : 'I do not know yet, {sir}. Tell me, for example: left is my TV, middle is for Discord and right is for work.');
  if (r.op === 'drop') { if (!set.homes?.[r.app]) return answer(`${nameOfWin1(r.app)} has no place of its own, {sir}.`); const h = { ...set.homes }; delete h[r.app]; set.homes = h; saveSet(); talk.did(`${nameOfWin1(r.app)} has its place again`, () => { set.homes = was[1]; saveSet(); }); return answer(`Very good, {sir}. ${nameOfWin1(r.app)} may open anywhere.`); }
  if (r.op === 'home') { const steps = Object.keys(set.homes || {}).map(a => ({ a, d: homeOf(a), w: windowOf({ kind: 'app', name: a }) })).filter(x => x.d && x.w).map(x => ({ do: 'window', what: { kind: 'app', name: x.a }, to: spot(x.d) })).filter(x => x.to); if (!steps.length) return answer(Object.keys(set.homes || {}).length ? 'None of those programs are open, {sir}.' : 'No program has a place yet, {sir}. Say, for example: Discord belongs on the middle monitor.'); return arrange(steps).catch(e => { logErr('desk: ' + e.message); answer('That did not work, {sir}.'); }); }
  const next = structuredClone(set.screens || {}), homes = { ...set.homes }, done = [], lost = []; next.names ||= {};
  for (const x of r.list) { const d = SCREENS.pick(x.of, o); if (!d || x.of === 'middle' && all.length !== 3 || all.length < 2) { lost.push(x.of); continue; } const k = SCREENS.key(d); if (x.names.length) for (const [n, v] of Object.entries(next.names)) if (SCREENS.found(v, all)?.id === d.id) delete next.names[n]; for (const n of x.names) next.names[n] = k; if (x.main) next.main = k; for (const a of x.apps) homes[a] = k; done.push(x); }
  if (!done.length) return answer(`I see ${all.length === 1 ? 'only one monitor' : all.length + ' monitors'}, {sir}, so I cannot tell which one you mean.`);
  set.screens = next; set.homes = homes; saveSet(); talk.did('your monitors are as they were', () => { set.screens = was[0]; set.homes = was[1]; saveSet(); });
  const first = done.find(x => x.apps.length)?.apps[0]; return answer(`I shall remember that, {sir}. ${DESK.say(done)}${first ? ` When I open ${nameOfWin1(first)}, I put it there.` : ''}${lost.length ? ` I do not see a ${lost.join(' or ')} monitor.` : ''}`);
}
/** A program with a place of its own goes there when he has opened it */
async function goHome(name) {
  const d = homeOf(name); if (!d || process.platform !== 'win32' && !process.env.ALFRED_TEST) return; const t = Date.now(); let w = null, same = 0;
  while (Date.now() - t < 25000 && same < 3) { await pause(700); const x = windowOf({ kind: 'app', name }); if (!x) continue; same = w && w.h === x.h ? same + 1 : 0; w = x; } // Discord shows a small window first
  if (!w || w.state === 'min' || screen.getDisplayMatching(dip(w.rect)).id === d.id) return; const r0 = dip(w.rect), from = screen.getDisplayMatching(r0).workArea; if (WINS.move(w.h, raw(ARR.place(r0, from, d.workArea))) && w.state === 'max') WINS.show(w.h, 'max');
}
function screensAsked(r) {
  const all = screen.getAllDisplays(), here = (display && all.find(d => d.id === display.id)) || freeDisplay(), o = screenSet(here), big = t => t.length < 4 ? t.toUpperCase() : t;
  if (r.op === 'show') { showNumbers(); return answer('Here are the numbers, {sir}. If one is wrong, tell me, for example: the left monitor is screen 2.'); }
  if (r.op === 'where') { const n = SCREENS.numbers(all, o.saved, o.win); return answer(all.length === 1 ? 'You have only one screen, {sir}, and I am on it.' : `I am on screen ${n.get(here.id)}, {sir}, ${SCREENS.say(here, all)}.`); }
  if (r.op === 'list') { const n = SCREENS.numbers(all, o.saved, o.win), m = mainScreen() || o.primary; return answer(all.length === 1 ? 'I see one screen, {sir}.' : `I see ${all.length} screens, {sir}. From left to right: ${SCREENS.row(all).map(d => n.get(d.id)).join(', ')}. Your main monitor is ${SCREENS.say(m, all)}, screen ${n.get(m.id)}.`); }
  const was = structuredClone(set.screens || null), keep = (next, name) => { set.screens = next; saveSet(); talk.did(name, () => { set.screens = was; saveSet(); }); };
  if (r.op === 'reset') { keep(null, 'the names of your screens are back'); return answer('Forgotten, {sir}. I use the numbers of Windows again.'); }
  const d = SCREENS.pick(r.of, o); if (!d) return answer(`I cannot find that screen, {sir}. I see ${all.length}. Say: show the screen numbers.`);
  const next = structuredClone(set.screens || {}), k = SCREENS.key(d), place = all.length > 1 ? SCREENS.say(d, all) : 'this one';
  if (r.op === 'main') { next.main = k; keep(next, 'your main monitor is as it was'); return answer(`Noted, {sir}. Your main monitor is ${place}. When something is important, I shall offer to show it there.`); }
  if (r.op === 'number') { const old = SCREENS.numbers(all, o.saved, o.win), other = all.find(x => old.get(x.id) === r.n && x.id !== d.id), mine = old.get(d.id); next.numbers = {}; for (const x of all) next.numbers[x.id === d.id ? r.n : other && x.id === other.id ? mine : old.get(x.id)] = SCREENS.key(x); keep(next, 'the screen numbers are as they were'); return answer(`Noted, {sir}. ${place[0].toUpperCase() + place.slice(1)} is screen ${r.n}.`); }
  next.names = Object.fromEntries(Object.entries(next.names || {}).filter(([, v]) => SCREENS.found(v, all)?.id !== d.id)); next.names[r.name] = k; keep(next, 'the name of that screen is as it was'); return answer(`Noted, {sir}. ${place[0].toUpperCase() + place.slice(1)} is “${big(r.name)}”. You can say: go to the ${big(r.name)}.`);
}
// Something important while he stands on another screen: he asks first, and nothing is lost when nobody answers.
let guest = null;
function important(what, show) {
  const m = mainScreen(), all = screen.getAllDisplays(); if (!m || all.length < 2) return show(); const there = async () => { if (!shown) call(false); if (display?.id !== m.id) await move('main', false); guest = m; show(); };
  if (display?.id === m.id && shown) return there(); ask(S(`I need you to look at something, {sir}: ${what}. Shall I show you on your main monitor?`), y => { if (y) { setTimeout(there, 300); return S('Certainly, {sir}.'); } return S('As you wish, {sir}. It is in the chat.'); });
}
// "Go to my main screen" and "come here": there he stands in front of everything until he is told to go. On the other screens he stays behind the windows.
async function move(want = null, stand = true) {
  const all = screen.getAllDisplays(); if (all.length < 2) return S('There is only one monitor, {sir}.');
  if (flying) return null; if (!shown && !busy) call(false);
  const from = (display && all.find(d => d.id === display.id)) || freeDisplay(), to = want === 'mouse' ? screen.getDisplayNearestPoint(screen.getCursorScreenPoint()) : screenFor(want, all, from); const inFront = stand && !!to && (want === 'mouse' || to.id === (mainScreen() || screen.getPrimaryDisplay()).id || want === 'main'); if (!to) return S(`I cannot find that screen, {sir}. I see ${all.length}. Say: show the screen numbers.`); if (to.id === from.id) { if (inFront) { overlay.remain(); return S('Here I am, {sir}.'); } return S('I am on that screen already, {sir}.'); }
  if (busy) { putRing(to); return null; }
  const m = mid(to); await floatTo({ id: to.id, x: m.x, y: Math.max(to.workArea.y, Math.round(m.y - OFF(R()))) + OFF(R()) }, { full: true, style: walk?.d.style === 'mix' ? walk.way() : walk?.d.style || 'deep' }); walk?.called(); lastOut = null; homeId = null;
  if (inFront && !busy && !set.hid) { overlay.stay = true; overlay.rise(false); push(); } else if (!set.top) { overlay.stay = false; overlay.settle(1500); }
  return null;
}

// ---------- arranging the PC when he is asked: windows, sound output, music: core/arrange.js, win/windows.js, win/sound.ps1 ----------
const soundRun = (more = []) => new Promise(ok => cp.execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'win', 'sound.ps1'), ...more], { windowsHide: true, timeout: 20000, encoding: 'utf8' }, (e, o) => { try { ok(JSON.parse(String(o).replace(/^\ufeff/, '').trim().split(/\r?\n/).at(-1))); } catch { ok({ ok: false, error: String(e?.message || 'no answer').slice(0, 200) }); } }));
let soundTool = soundRun; const dip = r => process.platform === 'win32' ? screen.screenToDipRect(null, r) : r, raw = r => process.platform === 'win32' ? screen.dipToScreenRect(null, r) : r;
/** The monitor he means. from: the one a window is on now, for "the other one" */
function monitorOf(to, from) { const names = Object.keys(set.screens?.names || {}), all = screen.getAllDisplays(); if (/^(?:other|next|second one)$/.test(to)) { const l = SCREENS.row(all), i = l.findIndex(d => d.id === from?.id); if (l.length < 2) return null; if (to === 'second one' && l.length > 2) return l[1]; return l[(i + 1) % l.length]; } const w = SCREENS.which(to, names) || SCREENS.which(to + ' screen', names); if (!w) return null; return SCREENS.pick(w.to === 'here' ? 'main' : w.to, screenSet(from || null)) || null; }
/** The window he means: the one in front, or the program by its name. music: whatever plays */
const MUSIC = require('./core/music'), youtube = () => set.musicAt !== 'spotify';
/** Reads one page of results on YouTube, only when he asks for music: a long video with many viewers. Null: he chooses himself */
let ytGet = async url => { const r = await fetch(url, { headers: { 'Accept-Language': 'en', Cookie: 'SOCS=CAI', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0' }, signal: AbortSignal.timeout(8000) }); return r.ok ? r.text() : ''; };
async function findMusic(what) { if (set.online === false) return null; try { const l = MUSIC.videos(await ytGet(MUSIC.long(what))), v = MUSIC.best(l, set.musicLast || []); if (!v) logErr(`music: ${l.length} videos read, none fits`); else { set.musicLast = [v.id, ...(set.musicLast || []).filter(x => x !== v.id)].slice(0, 4); saveSet(); } return v; } catch (e) { logErr('music: ' + e.message); return null; } }
/** A page in a window of its own, so that the pages he has open stay where they are. Gives the new window, or null */
async function freshPage(url) {
  const fs = require('fs'), fox = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean).map(d => path.join(d, 'Mozilla Firefox', 'firefox.exe')).find(f => fs.existsSync(f)), was = new Set(WINS.list().map(w => w.h));
  if (process.env.ALFRED_TEST) global.testPage?.(url); else if (fox) cp.spawn(fox, ['-new-window', url], { detached: true, stdio: 'ignore' }).on('error', e => logErr('firefox: ' + e.message)).unref(); else await shell.openExternal(url);
  for (let i = 0; i < 30; i++) { await pause(400); const l = WINS.list(), w = l.find(x => !was.has(x.h) && /^(?:firefox|chrome|msedge|brave|opera)$/.test(x.app)) || (!fox && !process.env.ALFRED_TEST && i > 5 ? MUSIC.window(l) : null); if (w) { await pause(600); return WINS.list().find(x => x.h === w.h) || w; } } return null;
}
function windowOf(what, not = []) { if (not.length && !not[0].only && what?.kind === 'app') { const w = windowOf(what, [{ only: not }]); if (w) return w; not = []; } const skip = not[0]?.only || [], l = WINS.list().filter(w => !w.mine && w.app !== 'alfred' && !skip.includes(w.h)); if (what?.name === 'music' && youtube()) return MUSIC.window(l); if (what?.name === 'youtube') return MUSIC.window(l); if (!what || what.kind === 'front') return l.find(w => w.state !== 'min') || null; if (/^(?:the )?(?:video|movie|film|show|series)$/.test(what.name)) return l.find(w => /^(?:vlc|mpv|mpc-?hc|mpc-?be|potplayer|wmplayer|video\.ui)/.test(w.app)) || l.find(w => /youtube|netflix|prime video|disney|twitch|iplayer/i.test(w.title)) || null; const n = what.name.toLowerCase().replace(/ (?:projects?|website|folder)$/, '').replace(/[^a-z0-9]/g, ''), alt = { music: ['spotify', 'vlc', 'foobar2000', 'itunes', 'musicbee', 'winamp'], browser: ['firefox', 'chrome', 'msedge', 'brave', 'opera'], edge: ['msedge'], 'google chrome': ['chrome'], file: ['explorer'], explorer: ['explorer'], word: ['winword'], thunderbird: ['thunderbird'] }[what.name]; if (alt) return l.find(w => alt.includes(w.app)) || null; if (!n) return null; return l.find(w => (w.app || '').replace(/[^a-z0-9]/g, '').includes(n)) || l.find(w => w.title.toLowerCase().replace(/\s+/g, '').includes(n)) || null; }
const nameOfWin = w => w.app ? nameOfWin1(w.app) : 'The window';
/** Layouts: where his windows stand, kept under a name (only program and place, never a title), and all windows of a monitor at once: core/layouts.js */
const LAY = require('./core/layouts');
async function layoutOp(q) {
  const all = screen.getAllDisplays(), row = [...all].sort((a, b) => a.workArea.x - b.workArea.x || a.workArea.y - b.workArea.y), live = () => WINS.list().filter(w => w.app && w.app !== 'alfred' && !w.mine).map(w => ({ ...w, px: w.rect, rect: dip(w.rect) })), byAge = l => [...l].sort((a, b) => a.h - b.h), on = w => screen.getDisplayMatching(w.rect), sets = Object.assign(Object.create(null), set.layouts), here = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const name = d => { const n = Object.entries(set.screens?.names || {}).find(([, k]) => SCREENS.found(k, all)?.id === d.id)?.[0]; return n ? (n.length < 4 ? `the ${n.toUpperCase()}` : `the ${n} monitor`) : SCREENS.say(d, all).replace('the only one', 'your monitor'); }, where = to => to === 'here' ? here : monitorOf(to, here), lost = to => answer(`I do not know the monitor “${to}”, {sir}.`), list = l => LAY.say([...new Set(l)].map(nameOfWin1));
  const back = [], keepOld = w => { const was = { ...w.px }, st = w.state; back.push(() => { if (!WINS.alive(w.h)) return; if (st !== 'min') WINS.move(w.h, was); if (st === 'max') WINS.show(w.h, 'max'); if (st === 'min') WINS.show(w.h, 'min'); }); }, put = (w, r, st) => { const ok = st === 'min' ? WINS.show(w.h, 'min') : WINS.move(w.h, raw(r)); if (ok && st === 'max') WINS.show(w.h, 'max'); if (ok) keepOld(w); return ok; }, undo = say => { if (back.length) talk.did(say, () => { for (const f of back.reverse()) f(); }); };
  if (q.op === 'names') { const n = Object.keys(sets); return answer(n.length ? `I know ${n.length === 1 ? 'one layout' : n.length + ' layouts'}, {sir}: ${n.join(', ')}.` : 'I know no layout yet, {sir}. Put your windows where you like them and say “remember this layout as work”.'); }
  if (q.op === 'save') { const k = LAY.keep(byAge(live()), row); if (!k.length) return answer('I see no windows to remember, {sir}.'); const was = sets[q.name]; set.layouts = { ...sets, [q.name]: k }; saveSet(); talk.did(was ? 'I know the layout as it was' : 'the layout is forgotten', () => { const l = { ...set.layouts }; if (was) l[q.name] = was; else delete l[q.name]; set.layouts = l; saveSet(); }); return answer(`${was ? 'I have changed' : 'I shall remember'} the layout ${q.name}, {sir}: ${list(k.map(x => x.app))}. Say “${q.name} layout” to bring it back.`); }
  if (q.op === 'drop') { const was = sets[q.name]; if (!was) return answer(`I know no layout called ${q.name}, {sir}.`); const l = { ...sets }; delete l[q.name]; set.layouts = l; saveSet(); talk.did('I know the layout again', () => { set.layouts = { ...set.layouts, [q.name]: was }; saveSet(); }); return answer(`The layout ${q.name} is forgotten, {sir}.`); }
  if (q.op === 'use') { const l = sets[q.name]; if (!l) return answer(`I know no layout called ${q.name}, {sir}.${Object.keys(sets).length ? ` I know ${Object.keys(sets).join(', ')}.` : ' Say “remember this layout as ' + q.name + '” and I shall.'}`); const w = byAge(live()), p = LAY.plan(l, w, row), none = p.missing.length === new Set(l.map(x => x.app.toLowerCase())).size; let n = 0; for (const m of p.moves) { const x = w.find(y => y.h === m.h); if (x && put(x, m.rect, m.state)) n++; await pause(60); } undo('everything is where it was'); return answer(`${n ? 'Your windows stand as in' : none ? 'None of the programs are open for' : 'Everything stands already as in'} ${q.name}, {sir}.${!none && p.missing.length ? ` ${LAY.say(p.missing.map(nameOfWin1))} ${p.missing.length === 1 ? 'is' : 'are'} not open.` : ''}${n ? ' Say undo to put it back.' : ''}`); }
  if (q.op === 'list') { const d = q.to ? where(q.to) : null; if (q.to && !d) return lost(q.to); const a = LAY.about(live(), row, d ? row.findIndex(x => x.id === d.id) : null); return answer(a.length ? `${list(a)} ${a.length === 1 ? 'is' : 'are'} open${d ? ` on ${name(d)}` : ''}, {sir}.` : `Nothing is open${d ? ` on ${name(d)}` : ''}, {sir}.`); }
  const w = live().filter(x => x.state !== 'min');
  if (q.op === 'clear') { const d = q.to ? where(q.to) : null; if (q.to && !d) return lost(q.to); const l = w.filter(x => (!d || on(x).id === d.id) && put(x, null, 'min')); undo('your windows are back'); return answer(l.length ? `${l.length === 1 ? 'One window is' : l.length + ' windows are'} put away${d ? ` on ${name(d)}` : ''}, {sir}. Say undo to bring ${l.length === 1 ? 'it' : 'them'} back.` : `Nothing is open${d ? ` on ${name(d)}` : ''}, {sir}.`); }
  const a = q.op === 'swap' ? where(q.a) : null, b = where(q.op === 'swap' ? q.b : q.to); if (!b) return lost(q.op === 'swap' ? q.b : q.to); if (q.op === 'swap' && !a) return lost(q.a); if (a && a.id === b.id) return answer('That is the same monitor twice, {sir}.');
  let n = 0; for (const x of [...w].reverse()) { const d = on(x), to = q.op === 'gather' ? (d.id === b.id ? null : b) : d.id === a.id ? b : d.id === b.id ? a : null; if (!to) continue; if (put(x, ARR.place(x.rect, d.workArea, to.workArea), x.state)) n++; await pause(60); }
  undo('everything is where it was'); return answer(n ? (q.op === 'swap' ? `${name(a)[0].toUpperCase() + name(a).slice(1)} and ${name(b)} have swapped their windows` : `${n === 1 ? 'One window has' : n + ' windows have'} moved to ${name(b)}`) + ', {sir}. Say undo to put it back.' : `There is nothing to move, {sir}.`);
}
const nameOfWin1 = app => ({ msedge: 'Edge', winword: 'Word', explorer: 'File Explorer', excel: 'Excel', code: 'VS Code' })[app] || app[0].toUpperCase() + app.slice(1);
let arrangeLast = Promise.resolve();
const arrange = steps => arrangeLast = arrangeLast.catch(() => {}).then(() => arrangeNow(steps));
async function arrangeNow(steps) {
  const undo = [], did = [], bad = [], used = []; reading = 'Arranging your PC'; push(); const cap = x => x[0].toUpperCase() + x.slice(1), keepUndo = () => { if (undo.length) talk.did('everything is where it was', async () => { for (const f of [...undo].reverse()) await f(); }); };
  const real = w => { if (!w || w.state !== 'min') return w; WINS.show(w.h, 'back'); return { ...(WINS.list().find(x => x.h === w.h) || w), wasMin: true }; };
  const putWin = (w, d, how) => { const was = { ...w.rect, state: w.wasMin ? 'min' : w.state }, r0 = dip(w.rect), from = screen.getDisplayMatching(r0).workArea; const r = how && how !== 'full' ? ARR.side(d.workArea, how) : ARR.place(r0, from, d.workArea), full = how === 'full' || !how && w.state === 'max'; if (!WINS.move(w.h, raw(r))) return false; used.push(w.h); if (full) WINS.show(w.h, 'max'); WINS.show(w.h, 'front'); undo.push(() => { if (!WINS.alive(w.h)) return; if (was.state !== 'min') WINS.move(w.h, { x: was.x, y: was.y, width: was.width, height: was.height }); if (was.state === 'max') WINS.show(w.h, 'max'); if (was.state === 'min') WINS.show(w.h, 'min'); }); return true; }, on = w => screen.getDisplayMatching(dip(w.rect)), label = d => { const n = Object.entries(set.screens?.names || {}).find(([, k]) => SCREENS.found(k, screen.getAllDisplays())?.id === d.id)?.[0]; return n ? (n.length < 4 ? `the ${n.toUpperCase()}` : `the ${n} monitor`) : SCREENS.say(d, screen.getAllDisplays()).replace('the only one', 'your monitor'); };
  const wait = async (what, s = 12) => { for (let i = 0; i < s * 2; i++) { const w = windowOf(what); if (w) return w; await pause(500); } return null; };
  try {
    for (const [i, s] of steps.entries()) {
      if (s.do === 'window') { let w = real(windowOf(s.what, used)); if (!w && s.what.kind === 'app' && !/^(?:music|video|film|movie|window|tab|page)s?$/.test(s.what.name)) { const o = opens(s.what.name, false) || opens(s.what.name.replace(/ projects?$/, ''), false); if (o?.say && !talk.pending) { w = real(await wait(s.what)); if (!w) { bad.push(`I opened ${s.what.name}, but I do not see its window yet`); continue; } } else if (o) talk.pending = null; } if (!w) { bad.push(s.what.kind === 'app' ? `I see no window of ${s.what.name}` : 'I see no window to move'); continue; } const d = monitorOf(s.to, on(w)); if (!d) { bad.push(`I do not know the monitor \u201c${s.to}\u201d`); continue; } if (putWin(w, d)) did.push(`${nameOfWin(w)} is on ${label(d)}`); else bad.push(`${nameOfWin(w)} did not let me move it`); await pause(150); }
      if (s.do === 'size') { const w = s.how === 'small' ? windowOf(s.what) : real(windowOf(s.what)); if (!w) { bad.push('I see no window for that'); continue; } if (s.how === 'small' || s.how === 'back') { const was = w.wasMin ? 'min' : w.state; WINS.show(w.h, s.how === 'small' ? 'min' : 'back'); undo.push(() => WINS.show(w.h, was === 'max' ? 'max' : was === 'min' ? 'min' : 'back')); did.push(`${nameOfWin(w)} is ${s.how === 'small' ? 'put away' : 'back to its normal size'}`); } else if (putWin(w, on(w), s.how)) did.push(`${nameOfWin(w)} ${s.how === 'full' ? 'fills the screen' : `is on the ${s.how} half`}`); else bad.push(`${nameOfWin(w)} did not let me move it`); await pause(150); }
      if (s.do === 'pair') { const a = real(windowOf({ kind: 'app', name: s.a })), b = real(windowOf({ kind: 'app', name: s.b })); if (a && b && a.h === b.h) { bad.push('that is the same window twice'); continue; } if (!a || !b) { bad.push(`I see no window of ${!a ? s.a : s.b}`); continue; } const d = on(a); if (putWin(a, d, 'left') && putWin(b, d, 'right')) { WINS.show(b.h, 'front'); WINS.show(a.h, 'front'); did.push(`${nameOfWin(a)} and ${nameOfWin(b)} stand side by side`); } else bad.push('one of the two did not let me move it'); }
      if (s.do === 'sound') { const l = await soundTool(['-List']); if (!l.ok) { bad.push('I could not reach the sound of Windows'); logErr('sound: ' + l.error); continue; } if (!l.list?.length) { bad.push('I see no sound output on this PC'); continue; } const known = (set.soundNames || {})[s.to], hit = l.list.find(x => x.id === known) || matchSink(s.to, l.list.map(x => ({ ...x, label: x.name })))?.one; if (!hit) { const ch = l.list.map(x => x.name).slice(0, 4); talk.pending = x => { const c = l.list.find(y => y.name.toLowerCase() === x.toLowerCase().trim()) || matchSink(x, l.list.map(y => ({ ...y, label: y.name })))?.one; if (!c?.id) return null; set.soundNames = { ...set.soundNames, [s.to]: c.id }; saveSet(); setTimeout(() => arrange(steps.slice(i)), 200); return { say: 'I shall remember that, {sir}.' }; }; reading = false; push(); keepUndo(); return answer(`${did.length ? cap(did.join(', and ')) + '. ' : ''}${bad.length ? cap(bad.join('. ')) + '. ' : ''}Which sound output do you mean with \u201c${s.to}\u201d, {sir}?`, { choices: ch }); } const was = l.now; if (hit.id === was) { did.push(`the sound is on ${hit.name || hit.label} already`); continue; } const r = await soundTool(['-Set', hit.id]); if (r.ok) { if (was) undo.push(() => soundTool(['-Set', was])); did.push(`the Windows sound comes from ${hit.name || hit.label}`); } else { bad.push('Windows did not let me change the sound'); logErr('sound: ' + r.error); } }
      if (s.do === 'music' && youtube()) {
        const cur = windowOf({ kind: 'app', name: 'music' });
        let w = cur && (!s.what || MUSIC.same(cur.title, s.what)) ? cur : null; const old = w, found = w ? null : await findMusic(s.what); if (!w) w = await freshPage(found ? MUSIC.watch(found.id) : MUSIC.page(s.what)); if (!w) { bad.push('YouTube did not open'); continue; }
        w = real(w); const video = !!old && MUSIC.playing(old.title); let where = '';
        if (s.to) { const d = monitorOf(s.to, on(w)); if (!d) bad.push(`I do not know the monitor \u201c${s.to}\u201d`); else if (putWin(w, d)) where = ` on ${label(d)}`; else bad.push('the window did not let me move it'); } else WINS.show(w.h, 'front');
        const labelWhat = s.what ? (/music|songs?|beats|tunes?/.test(s.what) ? s.what : s.what + ' music') : 'some music';
        did.push(found ? `here is ${labelWhat}${where}, ${MUSIC.lasts(found)} of it` : old && s.what ? `${labelWhat} is already open${where}` : s.what ? `YouTube looks for \u201c${s.what}\u201d${where}: choose one and it plays` : video ? `your video is${where || ' in front'}. If it is quiet, say \u201cresume the music\u201d` : `YouTube is open${where}: choose something and it plays`); continue;
      }
      if (s.do === 'music' || s.do === 'open') { const name = s.do === 'music' ? 'spotify' : s.name; let w = windowOf(s.do === 'music' ? { kind: 'app', name: 'music' } : { kind: 'app', name }); if (!w) { const o = opens(name, true); if (o?.say && !talk.pending) w = await wait({ kind: 'app', name: s.do === 'music' ? 'music' : name }); talk.pending = null; } if (!w) { bad.push(`I could not open ${name}`); continue; } if (s.to) { w = real(w); const d = monitorOf(s.to, on(w)); if (!d) bad.push(`I do not know the monitor \u201c${s.to}\u201d`); else if (putWin(w, d)) did.push(`${nameOfWin(w)} is on ${label(d)}`); else bad.push(`${nameOfWin(w)} did not let me move it`); } if (s.do === 'music' && s.what && w.app === 'spotify') { if (!process.env.ALFRED_TEST) await shell.openExternal('spotify:search:' + encodeURIComponent(s.what)); did.push(`Spotify looks for \u201c${s.what}\u201d: choose one and it plays`); } else if (s.do === 'music') { const p = programsNow()?.song; if (!p) { await pause(700); native.press('play'); undo.push(() => { if (programsNow()?.song) native.press('play'); }); } did.push(s.what ? `the music plays, but I cannot search for ${s.what} in it yet` : 'the music plays'); } }
    }
  } finally { reading = false; push(); }
  keepUndo();
  answer(`${did.length ? `${cap(did.join(', and '))}, {sir}.` : ''}${bad.length ? ` ${cap(bad.join('. '))}${did.length ? '' : ', {sir}'}.` : ''}${undo.length ? ' Say undo to put it back.' : ''}`.trim());
}
// ---------- his walks: core/walk.js says when and where, ui/float.js draws the way, core/study.js is what he learns meanwhile ----------
let walk = null, study = null, studying = '', studyEnd = 0, standT = 0, mouseAt = { x: 0, y: 0, t: Date.now() }, typedAt = 0;
/** Two or three words for the bubble above his head */
const thinkNow = () => { if (!shown && !overlay.onTop) return null; if (building) return 'Learning a new skill'; if (teamBusy) return 'Asking the online team'; if (typeof reading === 'string' && reading) return reading.replace(/^Reading part.*/, 'Reading a long file'); if (reading) return 'Reading emails'; if (summing) return 'Reading back our talks'; if (asking) return 'Thinking'; if (loading) return 'Waking up'; return studying || require('./core/worked').bubble(workedOn()) || null; };
/** Is one of his builders busy with him? Read at most every 5 seconds */
let workT = 0, workNow = null; function workedOn() { if (!isDev()) return null; if (Date.now() - workT < 5000) return workNow; workT = Date.now(); try { workNow = require('./core/worked').read(require('fs').readFileSync(path.join(path.dirname(app.getPath('exe')), 'builders', 'lock.json'), 'utf8')); } catch { workNow = null; } return workNow; }
const updateNews = () => { try { return require('./core/worked').news(require('fs').readFileSync(path.join(path.dirname(wishes.file), 'alfred-update.txt'), 'utf8')); } catch { return ''; } };
/** Which monitors he should leave alone. The mouse and the keys are only counted by time, never by what they do */
function worked() {
  const p = screen.getCursorScreenPoint(), idle = require('electron').powerMonitor.getSystemIdleTime() * 1000, now = Date.now(); if (p.x !== mouseAt.x || p.y !== mouseAt.y) mouseAt = { ...p, t: now }; else if (idle < now - mouseAt.t - 1500) typedAt = now - idle;
  let front = null; try { const f = native.look().front; if (f && !f.mine) { const [l, t, r, b] = f.rect, q = { x: l, y: t, width: r - l, height: b - t }; front = process.platform === 'win32' ? screen.screenToDipRect(null, q) : q; } } catch { /* then only the mouse counts */ }
  return WALK.workedOn(screen.getAllDisplays(), { cursor: p, moved: now - mouseAt.t, typed: now - typedAt, front, full: [] });
}
/** Floats to a place. call: he was called, so he floats straight to the middle and is his full size again */
async function floatTo(to, { call: called = false, full = false, style = 'plain', fling = false, duration = 0, wasTop = false } = {}) {
  stopFling(); if (flying || busy || set.hid || !ring || ring.isDestroyed() || !ringReady) return false; const all = screen.getAllDisplays(), dst = all.find(d => d.id === to.id); if (!dst) return false;
  const top = set.top || overlay.stay, src = (display && all.find(d => d.id === display.id)) || dst, b = ring.getBounds(), R1 = RS(), from = out ? { x: out.x, y: out.y } : { x: b.x + b.width / 2, y: b.y + OFF(R1) }; flying = 1; studying = ''; clearTimeout(sayT); push({ say: '' });
  const L = Math.min(src.workArea.x, dst.workArea.x), Q = Math.max(src.workArea.x + src.workArea.width, dst.workArea.x + dst.workArea.width), T0 = Math.min(src.workArea.y, dst.workArea.y), B0 = Math.max(src.workArea.y + src.workArea.height, dst.workArea.y + dst.workArea.height), on = all.filter(d => d.id === src.id || d.id === dst.id || (d.workArea.x + d.workArea.width > L && d.workArea.x < Q && d.workArea.y + d.workArea.height > T0 && d.workArea.y < B0)), between = on.find(d => d.id !== src.id && d.id !== dst.id);
  const make = d => new Promise(ok => { const w = new BrowserWindow(opts({ ...d.workArea, focusable: false })); placeWin(w, d.workArea); w.setIgnoreMouseEvents(true); w.setAlwaysOnTop(true, 'floating'); w.readyFor = () => ok(w); w.loadFile(page('float.html')); setTimeout(() => ok(w), 2500); }), wins = await Promise.all(on.map(make)), gone = () => wins.forEach(w => !w.isDestroyed() && w.destroy());
  if (busy || set.hid || !ring || ring.isDestroyed()) { gone(); flying = false; push(); return false; }
  const R2 = fling ? R1 : (called || full ? R() : Math.round(R() * .6)), dist = Math.hypot(to.x - from.x, to.y - from.y), T = fling && duration ? duration : called ? Math.min(900, 380 + dist * .22) : full ? Math.min(3200, 1300 + dist * .6) : Math.min(9000, 2600 + dist * 1.5), start = Date.now() + (fling ? 20 : 80), lim = d => [d.workArea.y + R2 * 1.35, d.workArea.y + d.workArea.height - R2 * 1.35], bend = called || fling ? 0 : (Math.random() < .5 ? -1 : 1) * (.14 + Math.random() * .16) * dist;
  wins.forEach((w, i) => { w.showInactive(); w.webContents.send('fly', { from, to: { x: to.x, y: to.y }, at: { x: on[i].workArea.x, y: on[i].workArea.y }, R: R1, R2, start, T, style: called ? 'plain' : style, bend, call: called, lim: [lim(src), lim(dst), between ? lim(between) : null], dots: memory.dots() }); });
  setTimeout(() => { flying = true; if (ring && !ring.isDestroyed()) ring.webContents.send('snap', 0); if (!called && !fling) overlay.drop(); push(); }, fling ? 25 : 100); await pause(T + (fling ? 50 : 120));
  if (ring && !ring.isDestroyed()) { out = fling ? { id: to.id, x: to.x, y: to.y, full } : (called || full ? null : { id: to.id, x: to.x, y: to.y }); shown = true; hold = false; putRing(dst); flying = false; if (!busy && !set.hid) { if (fling && !top && !wasTop) { ring.setAlwaysOnTop(false); native.toBack(ring); } else { if (top || called) overlay.stay = !!top; overlay.rise(false); } ring.showInactive(); push(); ring.webContents.send('snap', 1); } } else flying = false; push(); setTimeout(gone, 110); return true;
}
/** He was called: from where he is, or was last, straight to the middle of that monitor. false: he stands there already */
function comeBack() { if (!walk || flying || busy || set.hid || (!out || out.full) && shown) return false; const all = screen.getAllDisplays(), here = display && all.find(x => x.id === display.id), d = homeId !== null && all.find(x => x.id === homeId) || here || freeDisplay(); if (!out) { if (here && here.id !== d.id) out = lastOut?.id === here.id ? lastOut : { id: here.id, ...mid(here) }; else if (!lastOut || lastOut.id !== d.id) return false; else out = lastOut; putRing(here || d); } lastOut = null; homeId = null; walk.called(); studying = ''; clearTimeout(standT); const m = mid(d); floatTo({ id: d.id, x: m.x, y: Math.max(d.workArea.y, Math.round(m.y - OFF(R()))) + OFF(R()) }, { call: true }).then(() => { if (held || phase === 'on') push({ label: 'Listening', say: '' }); else overlay.settle(4000); }); return true; }
/** The monitor where the user last talked to him. His own walks never change it; a move the user asked for does */
let homeId = null; let lastOut = null, walkAt2 = 0;
function walkTick() {
  if (!walk || Date.now() - walkAt2 < 1000 || set.step < FIRST.length) return; walkAt2 = Date.now(); const free = shown && !busy && !flying && !set.hid && !held && !asking && !reading && !teamBusy && !hold && !current && !questions.open && !talk.pending && !korean?.on && !mouth?.on && !chatOpen && (phase === 'idle' || phase === 'skip') && require('electron').powerMonitor.getSystemIdleTime() < 900, w = worked();
  const why = walk.due({ free, here: display?.id, worked: w }); if (why) stroll(w);
}
async function stroll(w = worked()) {
  const d = screen.getAllDisplays(), r = Math.round(R() * .6), to = WALK.pickSpot(d, r, { avoid: w, from: out || (display ? { id: display.id, ...mid(display) } : null), rnd: Math.random, full: [] }); if (!to) { walk.walked(); return false; }
  const from = display?.id ?? null, ok = await floatTo(to, { style: walk.way() }); walk.walked(); if (!ok) return false; homeId ??= from; lastOut = out; learnOnWay().catch(e => logErr('study: ' + e.message)); clearTimeout(standT); standT = setTimeout(() => { if (out && !set.top && !flying && !held && !asking) overlay.settle(300); }, 45000); return true;
}
/** One thing he teaches himself where he stands. What he wants to keep about the user he asks first */
async function learnOnWay() {
  if (!study || busy) return; const j = journal, bad = (j?.d.trouble || []).filter(x => x.kind === 'not understood' && x.said && !/\(a (?:name|file)|left out/.test(x.said)).map(x => ({ said: x.said, answer: x.answer })), ai = set.model !== 'off' && brain.awake, kind = study.next({ misheard: ai ? bad.filter(x => !study.d.asked[x.said]).length : 0, talks: ai && j?.due() ? 1 : 0, korean: korean ? KOR.ITEMS.length : 0, self: 1, ideas: ai ? 1 : 0 }); if (!kind) return;
  studying = STUDY.KINDS[kind]; push(); const once = (s, t) => brain.once(s, t, { most: 60, signal: AbortSignal.timeout(20000) }), t0 = Date.now(); let r = null;
  try {
    if (kind === 'misheard') { r = await study.misheard(bad, once, t => { try { const z = emptyTalk().hear(t); return !!z && !z.unknown; } catch { return false; } }); if (r) { const q = study.report(kind, r); setTimeout(() => ask(S(q), y => { if (y) { study.learn(r.said, r.means); return S('Thank you, {sir}. I know that now.'); } return S('Then I shall leave it, {sir}.'); }, true), 6000); } }
    if (kind === 'talks') { const k = j.due(); if (k) r = await j.sum(k, (s, t) => brain.once(s, t, { most: 260 })); }
    if (kind === 'korean') r = study.korean(KOR.ITEMS, korean.d.box || {});
    if (kind === 'self') { const l = require('./core/practice').CASES; r = await new Promise(ok => setImmediate(() => ok(study.self(l, t => emptyTalk().hear(t))))); for (const x of r.missed || []) j?.note('missed in his own practice', x); }
    if (kind === 'ideas') { r = await study.ideas((j?.l || []).filter(x => x.me).slice(-30).map(x => x.text), once, wishes.open.map(i => i.text)); if (r) wishes.add('His own idea: ' + r, 'idea'); }
    const say = kind === 'misheard' ? null : study.report(kind, r); if (say) self?.note(say.replace(/,? ?\{sir\}/g, ''));
  } finally { await pause(Math.max(0, 14000 - (Date.now() - t0))); studying = ''; push(); }
}
function walkOp(r) {
  if (r.op === 'go') { const all = screen.getAllDisplays(); reply(S('With pleasure, {sir}.'), { noNote: true }); setTimeout(async () => { closeChat(); await pause(900); if (!shown) { call(false); await pause(1500); } stroll(all.length > 1 ? worked() : new Set()); }, 900); return; }
  const was = { ...walk.d }; if (r.op === 'styles') return answer('Calm, comet, breeze, bubble, firefly, loop, and far and near, {sir}. Say: float like a comet. Or: surprise me with the float.');
  if (r.op === 'on' || r.op === 'off') walk.set({ on: r.op === 'on' }); if (r.op === 'every') walk.set({ every: Math.max(2, Math.min(240, r.minutes || Math.round(walk.d.every * (r.by === 'more' ? .5 : 2)))) }); if (r.op === 'style') { const l = WALK.STYLES || ['plain', 'comet', 'breeze', 'bubble', 'firefly', 'loop', 'deep', 'mix']; walk.set({ style: r.style === 'next' ? l[(l.indexOf(walk.d.style) + 1) % l.length] : r.style }); setTimeout(() => stroll(), 1500); }
  showSettings(); talk.did('my walks are as before', () => { walk.set(was); showSettings(); });
  answer(r.op === 'on' ? 'With pleasure, {sir}. I shall walk around now and then.' : r.op === 'off' ? 'Very good, {sir}. I stay where I am.' : r.op === 'every' ? `Very good, {sir}. I walk about every ${walk.d.every} minutes.` : 'Watch me, {sir}.');
}

// ---------- the small icon near the clock ----------
const cache = new Map(), img = o => { const k = JSON.stringify(o); if (!cache.has(k)) { const i = nativeImage.createEmpty(); for (const f of [1, 1.25, 1.5, 2]) { const z = Math.round(16 * f); i.addRepresentation({ scaleFactor: f, width: z, height: z, buffer: icon({ ...o, size: z }) }); } if (cache.size > 200) cache.clear(); cache.set(k, i); } return cache.get(k); };
const pause = ms => new Promise(r => setTimeout(r, ms));
async function setIcon(colour, shape = 'ring', pulses = 0) {
  const me = ++iconTok, was = iconNow; iconNow = { colour, shape }; pushLaunch(); if (!tray) return;
  tray.setToolTip({ white: 'Alfred', yellow: 'Alfred is waiting or thinking', violet: 'Alfred has news', green: 'A job is finished', red: 'Alfred is listening', blue: 'Alfred is here' }[colour] || 'Alfred');
  if (shape !== was.shape) for (let i = 1; i <= 10; i++) { if (me !== iconTok) return; const back = shape === 'ring', m = i / 10; tray.setImage(img({ colour: back ? was.colour : colour, shape: back ? was.shape : shape, mix: back ? 1 - m : m })); await pause(70); }
  for (let p = 0; p < pulses; p++) for (const s of [1.08, 1.16, 1.08, 1]) { if (me !== iconTok) return; tray.setImage(img({ colour, shape, mix: 1, scale: s })); await pause(s === 1 ? 500 : 170); }
  if (me === iconTok) tray.setImage(img({ colour, shape, mix: shape === 'ring' ? 0 : 1 }));
}
/** He was called, so news and finished jobs are seen. A question keeps the icon yellow until it is answered. */
function seen() { news = 0; if (questions.open) { if (iconNow.colour !== 'yellow') setIcon('yellow'); } else if (iconNow.colour !== 'white') setIcon('white'); }

// ---------- things that happen ----------
// Most answers come within a second. A light for so short a time would only be a flash, so it waits, and once lit it stays for a full turn.
let thinkT = 0, litAt = 0;
function thinking(on) {
  clearTimeout(thinkT); const stop = () => { litAt = 0; light(null, 0); quietAt = 0; awake(4); push({ label: '' }); seen(); };
  if (on) { awake(600); if (litAt) return; thinkT = setTimeout(() => { litAt = Date.now(); push({ label: 'Thinking' }); light('yellow', 2); setIcon('yellow'); }, 1300); }
  else if (litAt) thinkT = setTimeout(stop, Math.max(0, 2600 - (Date.now() - litAt))); else { quietAt = 0; awake(4); }
}
function newsIn(kind, t) { news = 1; newsNow = { colour: 'violet', shape: kind }; setIcon('violet', kind); if (busy) return; appear(t, 5, { shape: kind }); light('violet', 1); }
function finished(t) { news = 1; newsNow = { colour: 'green', shape: 'ring' }; setIcon('green', 'ring', 10); if (busy) return; appear(t, 5, { green: true }); light('green', 1); }
function ask(t, f, once, extra) { questions.ask(t, f, once, extra); tick(); }
// ---------- habits: counted once a minute, asked about once a day at most ----------
const hhmm = d => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); let self = null, habits = null, habitT = 0, habitSave = 0; const mayNotice = k => set.notice && k in set.notice ? !!set.notice[k] : buildersPC, setNotice = (k, on) => { set.notice = { ...Object.fromEntries(Object.keys(HABITS.KINDS).map(x => [x, mayNotice(x)])), [k]: on }; saveSet(); };
function keepHabit(h, self = false) { const r = memory.remember(h.text, { source: 'noticed', kind: 'habit' }); if (r.ok && r.item) { r.item.of = h.kind; r.item.habit = h.id; if (r.item.status === 'waiting') memory.keep(r.item.id); else memory.save(); push(); showMemories(); if (self) { reply(S(`I noted something myself, {sir}: ${h.text[0].toLowerCase() + h.text.slice(1)}. Say forget that if it is wrong.`)); talk.did('that memory is gone', () => { memory.forget(r.item.id); habits.lost(h.kind); push(); }); } } }
function habitAnswer(h, yes) { for (const m of memory.waiting()) if (m.habit === h.id) memory.forget(m.id); const more = habits.answer(h.id, yes); if (yes) keepHabit(h); if (more === 'may') setTimeout(() => ask(S(`You said yes ten times, {sir}. May I remember things about ${HABITS.KINDS[h.kind]} by myself from now on?`), y => { habits.allow(h.kind, y); return y ? S('Thank you, {sir}. I shall tell you each time.') : S('As you wish, {sir}. I shall keep asking.'); }), 4000); showMemories(); push(); }
const again = new (require('./core/again').Again)(), fresh2 = require('./core/again').fresh;
/** Ticked on and off again and again: he asks what is wrong instead of saying well done */
function oddTick(i) {
  answer(`You have ticked \u201c${i.text}\u201d on and off a few times, {sir}. Is something wrong with it?`, { choices: ['Take it off the list', 'It is not done yet', 'I was only testing'] });
  talk.pending = x => /\b(?:take|off|remove|delete)\b/i.test(x) ? (() => { const at = todo.d.items.indexOf(i); if (at < 0) return { say: 'It is off the list already, {sir}.' }; todo.remove(i.id); talk.did(`${i.text} is back on the list`, () => { todo.d.items.splice(at, 0, i); todo.save(); }); push(); alive(); return { say: 'It is off the list, {sir}. Say undo to bring it back.', act: 'todo' }; })() : /\bnot (?:done|finished)|\bstill\b/i.test(x) ? (todo.reopen(i.id), push(), alive(), { say: 'It stays open, {sir}.', act: 'todo' }) : /\b(?:test|nothing|no|fine|play)/i.test(x) ? { say: 'Very good, {sir}. It works, then.' } : null;
}
function noticing() {
  if (!habits || busy || Date.now() - habitT < 6e4) return; habitT = Date.now(); try {
    const idle = require('electron').powerMonitor.getSystemIdleTime(), here = idle < 180, p = here || mayNotice('music') ? programsNow() : null; if (here && mayNotice('work')) habits.note('work', 'pc');
    if (p) { if (mayNotice('apps')) for (const x of new Set(p.all.map(HABITS.appName).filter(Boolean))) habits.note('apps', x); const f = here && HABITS.appName(p.front); if (f && mayNotice('work')) habits.note('work', 'in ' + f); const a = mayNotice('music') && HABITS.artist(p.song); if (a) habits.note('music', a); }
    if (habits.dirty && Date.now() - habitSave > 9e5) { habitSave = Date.now(); habits.save(); }
    const h = new Date().getHours(); if (!here || h < 9 || h > 21 || korean?.on || questions.open || asking || phase === 'on' || current || mouth?.on || chatOpen) return;
    const ev = calendar && mayNotice('calendar') ? calendar.between(new Date(Date.now() - 60 * 864e5), new Date(Date.now() + 14 * 864e5)).filter(e => !e.repeats) : [], n = habits.next(ev, t => memory.d.items.some(m => m.text.toLowerCase() === t.toLowerCase()), mayNotice, mayNotice('tasks') ? todo.d.items : []); if (!n) return;
    habits.asked(n); if (n.self) return keepHabit(n, true); const w = memory.remember(n.text, { source: 'noticed', kind: 'habit' }); if (w.ok && w.item.status === 'waiting') { w.item.habit = n.id; w.item.of = n.kind; memory.save(); }
    showMemories(); ask(S(`I noticed something, {sir}. ${n.text}. Shall I remember that?`), y => { habitAnswer(n, y); return y ? S('Noted, {sir}.') : S('As you wish, {sir}. I shall forget it.'); });
  } catch (e) { logErr('habits: ' + e.message); }
}
/** Reminders Alfred made for an event follow it: moved with it, or gone with it. Also when it was changed in Thunderbird. */
let followT = 0; const followEvents = (now = false) => { if (!calendar || !reminders || (!now && Date.now() - followT < 6e4)) return; followT = Date.now(); try { const all = calendar.all(); if (!all.length) return; const D = require('./core/decide'); let any = false; for (const x of D.follow(reminders.list(), uid => { const l = all.filter(e => e.uid === uid && !e.instead); return l.length ? l[0].start : null; }, new Date())) { const i = reminders.d.items.find(q => q.id === x.i.id); if (!i) continue; if (x.at) { i.event.miss = 0; if (x.gone || x.at <= Date.now()) reminders.remove(i.id); else Object.assign(i, { at: x.at, next: x.at, tries: 0, text: i.text.replace(/ at \d\d:\d\d$/, ` at ${D.words.clock(new Date(x.start))}`), event: { ...i.event, at: x.start } }); any = true; } else { i.event.miss = (i.event.miss || 0) + 1; any = true; if (i.event.miss > 1) reminders.remove(i.id); } } if (any) reminders.save(); } catch (e) { logErr('follow: ' + e.message); } };
function due(i) { const late = i.late > 12e4 ? ` It was due ${sayDate(new Date(i.at))}.` : '', t = S(i.kind === 'timer' ? 'Your time is up, {sir}.' : i.event ? `Pardon me, {sir}. ${i.text.replace(/ at (\d\d:\d\d)$/, ' is at $1')}.` : `Pardon me, {sir}. You asked me to remind you: ${i.text}.`) + late; current = i.kind === 'timer' ? null : i; setIcon('yellow'); appear(t, 9); light('yellow', 1); byVoice = false; if (mayStart()) mouth.on ? mouth.add(t, true) : speak(t); reply(t + (i.kind === 'timer' ? '' : ' Is it done, or shall I ask later?'), { mute: true, choices: i.kind === 'timer' ? null : ['Done', ...LATER()] }); if (set.hid && !chatOpen) spoken(0, true).then(() => leaveSoon(40)); }
let stood = false; // he stood in front before a full-screen game or a screenshot, so he comes back there
let ticking = 0, freeT = 0, hushT = 0;
// During a full-screen game he writes down once a minute what he takes himself, so a slower game can be traced.
let buildersPC = false, use = null, useT = 0; const isDev = () => set?.devMode !== undefined ? !!set.devMode : buildersPC; const uses = []; const meter = () => use ||= new USE.Usage({ metrics: () => app.getAppMetrics(), loaded: () => brain.onCard() });
async function noteUse(why) { useT = Date.now(); try { const u = await meter().read(); uses.push(`${new Date().toLocaleString('en-GB')} ${why}: ${USE.line(u)}`); if (uses.length > 300) uses.shift(); if (wishes) require('fs').writeFileSync(path.join(path.dirname(wishes.file), 'alfred-use.txt'), uses.join('\n') + '\n'); return u; } catch (e) { logErr('use: ' + e.message); return null; } } const screens = [];
// A short log of full-screen changes for his builders. It holds sizes and window types, no titles.
function logScreen(full) { try { const l = native.look(), f = l.front; screens.push(`${new Date().toLocaleString('en-GB')} ${full ? 'HIDES' : 'SHOWS'} windows says ${l.windows}, front window ${f ? `${f.name} ${f.rect.join(',')} on monitor ${f.monitor.join(',')} style ${f.style.toString(16)}` : 'unknown'}, fills it: ${l.covers}, ring: ${native.moved()}${l.error ? ', problem: ' + l.error : ''}`); if (screens.length > 40) screens.shift(); if (wishes) require('fs').writeFileSync(path.join(path.dirname(wishes.file), 'alfred-screen-log.txt'), `Alfred ${app.getVersion()}\n` + screens.join('\n') + '\n'); } catch (e) { logErr('screen log: ' + e.message); } }
// He must never stop because of one mistake: it is written down, and he goes on.
process.on('uncaughtException', e => logErr('mistake: ' + (e?.stack || e))); process.on('unhandledRejection', e => logErr('mistake: ' + (e?.stack || e)));
// A sign of life once a minute, so that a sudden stop can be found: the file says what he did last.
const bootAt = Date.now(); let aliveT = 0, lastEnd = ''; const aliveFile = () => path.join(app.getPath('userData'), 'alive.txt'), alive1 = what => { try { require('fs').writeFileSync(aliveFile(), `${new Date().toLocaleString('en-GB')} ${what}`); } catch { /* only a note */ } };
const lastRun = () => { try { lastEnd = require('fs').readFileSync(aliveFile(), 'utf8'); if (!/goodbye$/.test(lastEnd)) { logErr('stopped without a goodbye, last sign: ' + lastEnd); setTimeout(() => noteVoice(`the last run stopped without a goodbye, last sign: ${lastEnd}`), 9000); if (/looking at programs$/.test(lastEnd)) { set.noPrograms = true; saveSet(); } } } catch { /* the first run */ } alive1('started'); };
const programsNow = () => { if (set.noPrograms) return null; alive1('looking at programs'); const p = native.programs(); alive1('well'); return p; };
function tick() {
  clearTimeout(ticking); ticking = setTimeout(tick, 3000); try { tock(); } catch (e) { logErr('tick: ' + (e?.stack || e)); }
}
function tock() {
  if (Date.now() - aliveT > 6e4) { aliveT = Date.now(); alive1(`${busy ? 'in a game' : 'well'}${shown ? ', on the screen' : ''}`); }
  let st = native.screenState(); if (st === 2 && !busy) try { if (native.look().front?.name === '#32770') st = 5; } catch { /* no window in front */ } // a screenshot tool or a message, never a game
  const full = [1, 2, 3, 4].includes(st) ? st : 0;
  if (full !== busy) logScreen(full);
  if (full !== busy) { busy = full; clearTimeout(freeT); clearTimeout(hushT); // a screenshot tool covers the screen for a moment too, so he only goes quiet when it stays covered
    if (busy) { stood = overlay.stay; overlay.drop(); freeT = setTimeout(() => { brain.free(); ear.free(); mouth.end(); warmT = 0; }, 4000); hushT = setTimeout(() => { if (busy) mouth.hush(); }, 3000); hold = false; light(null, 0); push({ say: '' }); if (ring) ring.hide(); if (teamWin?.byItself && !teamWin.pinned) teamWin.close(); } else { push(); getReady(8000); if (stood && shown) overlay.remain(); stood = false; keepPinned(); setTimeout(keepPinned, 250); } }
  if (busy ? Date.now() - useT > 6e4 : !use) { if (busy) noteUse('in a game'); else meter(); }
  if (reminders.waiting(!!busy) || (busy && questions.queue.length)) { if (iconNow.colour !== 'yellow') setIcon('yellow'); }
  if (set.top && !set.hid && !busy && !flying && !hold && ringReady && set.step >= FIRST.length && !(overlay.stay && overlay.mode === 'front')) { if (!shown) { putRing(freeDisplay()); shown = true; } overlay.remain(); push(); }
  if (shown && !set.hid && !set.top && (set.away ?? 5) > 0 && overlay.mode === 'back' && !busy && !hold && !flying && !current && !questions.open && !chatOpen && set.step >= FIRST.length && !jobs.view().length && Date.now() - Math.max(quietAt, bootAt) > (set.away ?? 5) * 6e4) { shown = false; push(); }
  noticing(); updateTick(); selfTick(); walkTick(); followEvents(); for (const i of reminders.due(!!busy)) due(i);
  const q = questions.tick(!!busy || !!korean?.on); if (q) { if (q.end) { seen(); } else { const t = S(q.text); setIcon('yellow'); appear(t, 8); light('yellow', 1); if (set.hid && !chatOpen) spoken(0, true).then(() => leaveSoon(40)); reply(t, { card: q.card || null, choices: q.again ? ['Tonight', 'Tomorrow'] : (q.choices ?? ['Yes', 'No', "I don't know"]) }); } }
  orders(); push(); if (shown && !flying) layer(); showLaunch(); const n = reminders.nextAt(); clearTimeout(ticking); ticking = setTimeout(tick, Math.max(20, Math.min(1000, n ? Math.max(0, n - Date.now()) || 1000 : 1000)));
}

// ---------- the round button in the corner of the desktop ----------
// It stays above other windows, slides to the nearest left or right edge when he lets go, and leaves for full-screen games.
const MAGNET = require('./core/magnet');
let grab = null, glide = 0;
const stopGlide = () => { clearTimeout(glide); glide = 0; };
function makeLaunch() { launch = new BrowserWindow(opts({ width: 64, height: 64, focusable: false, alwaysOnTop: true, title: 'Alfred' })); launch.setAlwaysOnTop(true, 'floating'); launch.setMenu(null); launch.loadFile(page('launch.html')); launch.on('closed', () => { launch = null; }); }
/** The middle of the button. Its place is kept as a part of the screen, so it survives another resolution or a missing monitor. */
function spotAt() { const g = guest && screen.getAllDisplays().find(q => q.id === guest.id); if (g) { const a = g.workArea; return { a, x: a.x + a.width - 38, y: a.y + a.height - 38 }; } const p = set.spot || { x: 1, y: 1 }, d = screen.getAllDisplays().find(q => q.id === p.display) || screen.getPrimaryDisplay(), a = d.workArea; return { a, x: Math.round(a.x + 38 + (a.width - 76) * MAGNET.side(p.x)), y: Math.round(a.y + 38 + (a.height - 76) * p.y) }; }
function showLaunch() { if (!launch || !launch.ready || grab) return; if (glide) { if (busy || chat?.isVisible()) stopGlide(); else return; } const want = set.button !== false && !busy && !chat?.isVisible(); if (want) { const p = spotAt(), b = { x: p.x - 32, y: p.y - 32, width: 64, height: 64 }, n = launch.getBounds(); if (n.x !== b.x || n.y !== b.y || n.width !== 64) launch.setBounds(b); if (!launch.isVisible()) launch.showInactive(); } else if (launch.isVisible()) launch.hide(); }
function drag(step) {
  const c = screen.getCursorScreenPoint(), b = launch.getBounds(); if (step === 'start') { stopGlide(); grab = { x: c.x - b.x, y: c.y - b.y }; return; } if (!grab) return;
  if (step === 'move') { launch.setBounds({ x: c.x - grab.x, y: c.y - grab.y, width: 64, height: 64 }); return; }
  const d = screen.getDisplayNearestPoint(c); set.spot = { display: d.id, ...MAGNET.rest(b, d.workArea) }; grab = null; guest = null; saveSet();
  const p = spotAt(), way = MAGNET.slide(b, { x: p.x - 32, y: p.y - 32 }); if (require('electron').systemPreferences.getAnimationSettings().prefersReducedMotion) way.splice(0, way.length - 1);
  const next = () => { glide = 0; if (!launch || launch.isDestroyed() || grab) return; const q = way.shift(); if (!q) return showLaunch(); launch.setBounds({ ...q, width: 64, height: 64 }); glide = setTimeout(next, 14); }; next();
}
// ---------- the text chat ----------
let chatShut = 0, chatOpen = false, leaveT = 0; // when it was last closed; after a while it opens as a slim bar again
let quietChat = false, quietT = 0; // after a spoken question the chat appears without taking the keyboard, and leaves by itself
let chatBig = false; const leaveSoon = (s = 25) => { clearTimeout(quietT); if (chatBig) return; quietT = setTimeout(() => { if (!chatOpen || !chat || chat.isFocused()) return; if (asking || mouth.on) return leaveSoon(10); closeChat(); }, s * 1000); };
const focusChat = () => { warmUp(); clearTimeout(leaveT); chatOpen = true; if (quietChat) { quietChat = false; if (!chat.isVisible()) chat.showInactive(); leaveSoon(); } else { chat.show(); chat.focus(); } chat.webContents.send('focus', { sir: sir(), fresh: Date.now() - chatShut > 6e4 }); showLaunch(); };
/** Almost the whole screen. It stays until he closes it, and other windows may cover it */
function bigChat(on = true) { chatBig = on; clearTimeout(quietT); if (!chatOpen || !chat) { openChat(); return; } if (chat) chat.setAlwaysOnTop(!on, 'floating'); sizeChat(); if (on || !chat.isFocused()) { chat.show(); chat.focus(); } }
/** The buttons in the chat: the same things as the right click on his icon */
function chatMenu() { chat?.webContents.send('menu', { hid: !!set.hid, place: placeNow(), folders: (set.private || []).map(f => path.basename(f)), dev: isDev(), bugsNew: isDev() ? bugNewCount() : 0 }); }
const SHOWS = { thinking: () => { call(false); thinking(true); setTimeout(() => thinking(false), 9000); }, question: () => ask('Shall I show you the memories, {sir}?', y => { if (y) openMemories(); return y ? 'Here they are, {sir}.' : 'As you wish, {sir}.'; }), mail: () => newsIn('mail', S('This is how an email looks, {sir}.')), clock: () => newsIn('clock', S('This is how a calendar change looks, {sir}.')), finished: () => finished(S('This is how a finished job looks, {sir}.')), jobs: () => demoJobs(), fly: async () => { if (!shown) { call(false); await pause(1200); } const t = await move(); if (t) words(t); }, first: () => { openSetup(false); } };
function stopAll() { demo++; team.stop(); long?.abort(); brain.stop(); mouth.hush(); jobs.list = []; light(null, 0); push(); hide(); closeChat(); }
function chatButton(v) {
  const [k, x] = String(v).split(':'); if (k === 'bugs' && isDev()) return openBugs(); if (k === 'team') return openTeam(null); if (k === 'memories') openMemories(); if (k === 'day') openDay(); if (k === 'settings') openSettings(); if (k === 'teach') { wishes.write(); shell.openPath(wishes.file); } if (k === 'place' && ['top', 'flow', 'hidden'].includes(x)) setPlace(x);
  if (k === 'show' && Object.hasOwn(SHOWS, x)) { if (set.hid) call(false); SHOWS[x](); } if (k === 'keep') keepPrivate().then(() => { menu(); chatMenu(); }); if (k === 'search') { const f = (set.private || [])[+x]; if (f) { set.private = set.private.filter(y => y !== f); saveSet(); menu(); chatMenu(); } } if (k === 'big') bigChat(true); if (k === 'small') bigChat(false); if (k === 'stop') stopAll(); if (k === 'quit') app.quit();
}
/** Where the circle is: always on top, coming and going (he rises when he is needed), or hidden */
const placeNow = () => set.hid ? 'hidden' : set.top ? 'top' : 'flow';
function setPlace(p) { stood = false; if (out && p === 'hidden') { out = null; putRing(display); } if (p === 'hidden') { set.hid = true; set.top = false; saveSet(); overlay.drop(); hide(); } else { const was = set.hid; set.hid = false; set.top = p === 'top'; saveSet(); if (was || !shown) call(false); if (p === 'top') overlay.remain(); else { overlay.stay = false; overlay.settle(300); } awake(6); push(); } menu(); chatMenu(); }
/** Hidden or not, and the chat on command: core/stage.js */
function stageOp(r) {
  if (r.op === 'top' || r.op === 'flow') { const was = placeNow(); setPlace(r.op); talk.did('I am where I was', () => setPlace(was)); return answer(r.op === 'top' ? 'Very good, {sir}. I stay on top of everything.' : 'Very good, {sir}. I come to the front when you need me, and go back afterwards.'); }
  if (r.op === 'show') { call(false); chatMenu(); return answer('Here I am, {sir}.'); }
  if (r.op === 'hide') { stood = false; closePeek(); const was = !!set.hid; if (!r.quiet) reply(S(was ? 'I am hidden, {sir}.' : 'Very good, {sir}. I stay hidden, also when you press the key. Say: come back.')); overlay.stay = false; const go = () => { setPlace('hidden'); if (!r.quiet && !chatBig) closeChat(); }; if (overlay.mode === 'front') overlay.startFade(); return was ? go() : void setTimeout(go, r.quiet ? 50 : 1300); }
  if (r.op === 'after') { const was = set.away; set.away = r.minutes; saveSet(); showSettings(); talk.did('I disappear as before', () => { set.away = was; saveSet(); showSettings(); }); return answer(r.minutes ? `Very good, {sir}. The circle disappears after ${r.minutes === 1 ? 'one minute' : r.minutes + ' minutes'} without you.` : 'Very good, {sir}. I stay on your screen.'); }
  if (r.op === 'shut') { reply(S('Very good, {sir}.'), { noNote: true }); setTimeout(closeChat, 500); return; }
  if (r.op === 'small') { bigChat(false); return reply(S('Here it is, {sir}.'), { noNote: true }); }
  bigChat(true); reply(S(r.op === 'menu' ? 'The buttons are at the top of the chat, {sir}.' : 'Here it is, {sir}.'), { noNote: true });
}
function openChat(quiet = false) {
  if (!chatOpen) guest = quiet === true ? mainScreen() : null; // when he opens it himself it goes to the main monitor, a click on the round button opens it there
  quietChat = quiet === true;
  if (!chat) { chatReady = false; chat = new BrowserWindow(opts({ width: 400, height: 90, alwaysOnTop: true, title: 'Alfred, text chat' })); chat.setAlwaysOnTop(true, 'floating'); chat.setMenu(null); chat.loadFile(page('chat.html')); chat.on('blur', () => { if (chatOpen && !chatBig) closeChat(); }); chat.on('closed', () => { chat = null; chatReady = chatOpen = false; }); }
  else { sizeChat(); focusChat(); }
}
let chatH = 90, chatW = CHATSIZE.DEF.w, chatOpenH = CHATSIZE.DEF.h;
function sizeChat() {
  if (!chat) return; if (chatReady) chat.webContents.send('big', chatBig); if (chatBig) { const { a, x, y } = spotAt(), g = Math.round(Math.min(a.width, a.height) * .02); chat.setBounds({ x: a.x + g, y: a.y + g, width: a.width - 2 * g, height: a.height - 2 * g }); if (chatReady) chat.webContents.send('spot', { right: x > a.x + a.width / 2, bottom: true, corner: 'tl', x: Math.max(30, Math.min(a.width - 60, x > a.x + a.width / 2 ? a.x + a.width - g - x : x - a.x - g)), y: Math.max(30, a.y + a.height - g - y), w: a.width - 2 * g }); return; }
  const { a, x, y } = spotAt(), b = CHATSIZE.chatBounds({ a, x, y, w: chatW, h: chatH });
  chat.setBounds({ x: b.x, y: b.y, width: b.width, height: b.height });
  if (chatReady) chat.webContents.send('spot', { right: b.right, bottom: b.bottom, corner: b.corner, x: b.spotX, y: b.spotY, w: b.width, maxW: b.maxW, maxH: b.maxH });
}
let waitingChoices = null, lastUser = '';
let gather = null, gatherT = 0;
/** Several wishes in one sentence: the short answers are kept for a moment and said as one */
function flush() { const g = gather; gather = null; clearTimeout(gatherT); if (g?.l.length) { const x = { ...g.x }; delete x.noNote; reply(require('./core/watching').join(g.l, sir()), x); } }
function reply(t, x = {}) { if (!t) return; t = T(t); if (gather) { if (!x.choices && !talk.pending && !x.noteText && !x.aloud && t.length < 160 && !/\n/.test(t)) { gather.l.push(t); if (x.card) gather.x.card = { ...x.card, lead: undefined }; clearTimeout(gatherT); gatherT = setTimeout(flush, 5000); return; } flush(); } if (x.choices) x = { ...x, choices: x.choices.map(T) }; if (!x.mute && aloud()) speak(x.aloud || t); chatLog.push(/^\[(?:Email|File)/.test(x.noteText || '') ? [t, 0, 'mail'] : [t, 0]); keepLog(); if (!x.noNote) { if (lastUser) { brain?.note('user', lastUser); lastUser = ''; } brain?.note('assistant', x.noteText || t); } waitingChoices = x.choices || null; if (chat && chatReady) chat.webContents.send('reply', { t: x.card?.lead || t, ...x }); }
const alive = () => chat?.webContents.send('alive', { reminders: reminders.d.items.map(i => i.id), todo: todo.open.map(i => i.id) });
// What the chat shows beside the talk: what he is doing now, the next reminder and the jobs. Only sent when something changed.
let deskOld = '', reading = false;
function deskNow() {
  const j = jobs.view().find(x => x.state === 'busy'), now = new Date(), n = reminders.list().find(i => i.kind !== 'timer' && i.at > +now), t = n && n.text.replace(/ at \d\d:\d\d$/, '');
  const list = todoToday();
  const [mode, text] = held ? ['listen', 'Listening'] : phase === 'work' ? ['busy', 'One moment'] : asking || reading ? ['busy', reading ? (reading === true ? 'Reading your emails' : reading) : 'Thinking'] : j ? ['busy', j.name] : launchMood() === 'yellow' ? ['busy', 'Waiting for your answer'] : ['calm', mouth?.on ? 'Speaking' : ''];
  const off = set.deskOff || {};
  return { mode, text, mic: micOn, job: j ? { name: (k => k > 1 ? `${j.name}, and ${k - 1} more` : j.name)(jobs.view().filter(x => x.state === 'busy').length), pct: j.pct } : null, next: n && !off.next ? `${t[0].toUpperCase()}${t.slice(1)}, ${sayDate(new Date(n.at)).replace(/^on /, '')}` : null, list: off.todo ? [] : list };
}
function desk(force) { if (!chat || !chatReady || chat.isDestroyed()) return; const v = deskNow(), k = JSON.stringify(v); if (k === deskOld && force !== true) return; deskOld = k; chat.webContents.send('desk', v); }
// One colour for everything: the top line of the chat, the round button and the small icon near the clock always show the same.
let launchCol = '', newsNow = null;
function launchMood() {
  if (held) return 'red';
  if (phase === 'work' || asking || reading || teamBusy || current || jobs?.view().some(x => x.state === 'busy') || questions?.open || reminders?.waiting(!!busy) || (busy && questions?.queue.length)) return 'yellow';
  if (news && newsNow && !chatOpen) return newsNow.colour;
  if (chatOpen || mouth?.on || (shown && Date.now() <= quietAt)) return 'blue';
  return 'white';
}
function follow() { const c = launchMood(), shape = c === newsNow?.colour && !['red', 'yellow', 'blue', 'white'].includes(c) ? newsNow.shape : 'ring'; if (iconNow.colour !== c || iconNow.shape !== shape) setIcon(c, shape); }
function pushLaunch(force) { if (!launch || !launch.ready || launch.isDestroyed()) return; const c = launchMood(); if (c === launchCol && force !== true) return; launchCol = c; launch.webContents.send('state', { colour: c }); }
setInterval(() => { try { if (chatOpen) desk(); follow(); pushLaunch(); } catch (e) { logErr("desk: " + e.message); } }, 200);
const tonight = () => { const d = new Date(); return d.getHours() < 19 ? parseWhen('tonight at 8').at : new Date(+d + 36e5); }, LATER = () => ['In an hour', new Date().getHours() < 19 ? 'Tonight' : 'Tomorrow at 9:00'];
let logT = 0; const keepLog = () => { if (chatLog.length > 2000) chatLog = chatLog.slice(-2000); clearTimeout(logT); logT = setTimeout(() => { store.save('chat', chatLog); if (journal) { try { journal.take(chatLog); journal.flush(); } catch (e) { logErr('journal: ' + e.message); } } }, 800); };
let journal = null, summing = false, sumT = 0, slowT = 0; const lately = () => { const l = chatLog.slice(0, -1), i = l.map(x => x[1]).lastIndexOf(1); return i < 0 ? ['', ''] : [l[i][0], l.slice(i + 1).filter(x => x[2] !== 'mail').map(x => x[0]).join(' ')]; };
// ---------- the local AI ----------
const part = (t, x = {}) => { if (chat && chatReady) chat.webContents.send('part', { t, ...x }); };
let asking = false;
const NOT_SURE = /\b(?:i (?:do not|don't) (?:know|have)|i am (?:not sure|unsure)|i'm not sure|i cannot|i can't|i am (?:not able|unable)|may be wrong|cannot look)\b/i;
const LOCAL_CAP = /\b(?:past conversations?|previous sessions?|which programs|on your screen|taskbar|undo|(?:your|the|that|this|specific) reminders?|your (?:to-do )?list|(?:events?|entries) (?:directly )?(?:in|into) (?:your |the )?calendar)\b|\b(?:do not|don't) have a tool\b|\b(?:mark|delete|move|archive|send|format|change (?:colors?|colours?)|reading app|settings)\b/i;
let askNo = 0; async function think(t) {
  const mine = ++askNo, turn = sayNo; if (asking) { brain.stop(); for (let i = 0; i < 200 && asking; i++) { await pause(50); if (mine !== askNo) return; } } if (mine !== askNo) return; // only the newest question goes on
  asking = true; part(''); if (shown || overlay.onTop) thinking(true); else setIcon('yellow');
  lackNow = null; let last = '', sent = 0, told = 0; const loudly = aloud(), T0 = Date.now(), cold = !brain.awake; let firstAt = 0; if (loudly) { mouth.begin(); if (cold) mouth.add(S('One moment, {sir}.')); }
  // A sentence is spoken once the next one has begun, so the last one can still be corrected
  const tellMore = (x, end) => { if (!loudly) return; const l = pieces(x), n = end ? l.length : l.length - 1; if (n > told) { mouth.add(l.slice(told, n).join(' ')); told = n; } };
  const before = chatLog.filter(x => x[1] === 0).slice(-12).map(x => x[0]), say = x => { firstAt ||= Date.now(); x = fresh2(x, before, t); last = x; tellMore(x, false); const n = Date.now(); if (n - sent > 45) { sent = n; part(x); } };
  try {
    if (!await brain.ready(set.model)) { part('', { end: true }); asking = false; if (shown || overlay.onTop) thinking(false); else seen(); answer('I cannot answer that yet, {sir}. My local AI is not running on this PC. I can do these without it:', { choices: ["What's on my list?", 'My reminders', 'What time is it?', 'What can you do?'] }); overlay.settle(); return; }
    const facts = [...new Set([...LEARN.diet(t, memory.active), ...memory.find(t, 6)])], history = findHistory(chatLog, t, { skip: brain.talk.length }), r = await brain.ask(t, { name: sir(), facts: facts.filter(m => !['style', 'mood', 'tasks', 'rule', 'butler'].includes(m.of)).map(m => m.text), history, shape: [...LEARN.shape(memory.active), ...memory.active.filter(m => m.of === 'rule').slice(-8).map(m => m.text)], me: self?.about(t) || '', butler: require('./core/butler').own(memory.active, t), past: journal?.before(t) || '', say }), adv = offer(t, fresh2(r.did.length ? honest(r.text) : MANNER.trim(honest(r.text), t), before, t).replace(/^[\s\S]+$/, x => S(require('./core/can').noPromise(x, r.did.length > 0))).replace(NOTDONE, r.did.length ? '$&' : S('I have not done that, {sir}. Say for example: summarize my newest PDF.')) || S('I have no good answer to that, {sir}. Would you say it in other words?')), text = adv.text;
    facts.forEach(m => memory.use(m.id)); const kept = turn === sayNo ? keepAsk(t, { did: r.did.length, priv: secret(t) }) : null; if (turn === sayNo) lastAsk = kept; const lost0 = talk.team && !!kept && NOT_SURE.test(text) && !LOCAL_CAP.test(text); const notNo = r.did.length ? null : require('./core/can').wrongNo(t, text, talk), miss = notNo ? null : SKILL.cannot(t, text, r.did.length && !lackNow ? null : lackNow); const lost = lost0 && !notNo; let offered = lost && !miss && !adv.offer && !/\?\s*$/.test(text), build = miss && !adv.offer && !secret(t) ? skillWords(miss) : null, txt = offered ? `${text} ${T('Shall I ask the AI team?')}` : build ? `${text.replace(/\s*[^.!?]*\?\s*$/, '') || S(build.open)} ${S(build.ask)}` : notNo ? S(notNo.say) : text, w = null, got = turn === sayNo && !r.did.length && !offered && !build && !adv.offer && !/\?\s*$/.test(text) ? talk.learned(t) : null; if (w?.item) noted(w.item.id, w.item.text); if (got) { txt = `${txt} ${S(got.say)}`; if (got.id) { chat?.webContents.send('remembered', { id: got.id, text: got.text }); push(); } } tellMore(txt, true); noteVoice(`AI ${cold ? '(was not loaded) ' : ''}first word after ${firstAt ? firstAt - T0 : '?'} ms, whole answer after ${Date.now() - T0} ms`); if (notNo) { journal?.note('said no although he can', t, text); caught('He said that he cannot do it, but the skill is there: ' + notNo.id + '.', t, text); } else if (journal && (miss || lost || /\bI have (?:no good answer|not done that)|\bI (?:do not|don't) (?:understand|follow)/i.test(txt))) journal.note('not understood', t, txt); else if (journal && !cold && Date.now() - T0 > 15000) journal.note('slow', t, `after ${Math.round((Date.now() - T0) / 1000)} seconds`); part(txt, { end: true, card: r.did.map(d => d.card).find(Boolean), choices: r.did.map(d => d.choices).find(Boolean) || (offered || got?.wait ? ['Yes', 'No'] : build ? build.choices.map(T) : lost ? [T('Ask the AI team')] : null) }); chatLog.push([txt, 0]); keepLog(); alive(); showMemories(); talk.open = !offered && /\?\s*$/.test(txt); talk.offer = adv.offer; if (offered) talk.pending = x => yesTeam(x, t, yesNo); if (build) { talk.open = false; skillPending(miss, build.now); } if (got?.wait) { talk.open = false; talk.pending = got.wait; }
  } catch (e) { const stopped = e.name === 'AbortError'; part(last ? last + ' \u2026' : S(stopped ? 'Stopped, {sir}.' : 'My apologies, {sir}. I lost my train of thought. Would you ask me again?'), { end: true }); if (!stopped) logErr('local AI: ' + e.message); }
  asking = false; if (shown || overlay.onTop) thinking(false); else seen(); push(); overlay.settle();
}
function logErr(m) { try { const f = path.join(app.getPath('userData'), 'problems.txt'), fs = require('fs'); if (fs.existsSync(f) && fs.statSync(f).size > 200000) fs.renameSync(f, f + '.old'); fs.appendFileSync(f, `${new Date().toISOString()} ${m}\n`); } catch { /* nothing more to do */ } }
const noted = (id, text) => chat?.webContents.send('remembered', { id: 'w' + id, text, title: wishes.d.items.find(i => i.id === id)?.kind === 'idea' ? 'Your idea is written down' : 'I cannot do this yet, so I wrote it down' });
let lackNow = null; const ACT = makeAct({ lack: w => { lackNow = w; }, opens: n => opens(n, false), talk: () => talk, wishes: () => wishes, noted, remembered: r => chat?.webContents.send('remembered', { id: r.id, text: r.text }) });
// ---------- a skill he does not have: build it now, or put it on the list ----------
let building = null, skillN = 0; const buildHelper = () => { const f = path.join(path.dirname(app.getPath('exe')), 'builders', 'build.js'); return isDev() && set.online !== false && require('fs').existsSync(f) ? f : null; }, buildNote = () => path.join(app.getPath('userData'), 'build.json');
const skillWords = wish => { const now = !!buildHelper() && !building, again = wishes.open.some(i => alike(i.text, wish) >= .6); return { ...SKILL.words({ now, again, n: skillN++ }), now }; };
const toList = (wish, quiet = false) => { const r = wishes.add(wish, 'cannot'); if (r?.item && !quiet) talk.did('it is off the list', () => wishes.remove(r.item.id)); return r; };
/** Waits for his choice. When he speaks of something else, the wish still goes on the list, so it is never lost */
function skillPending(wish, now) { talk.pending = x => { const a = SKILL.answer(x, now); if (a === 'build') return { say: '', act: 'build', wish }; if (a === 'no') return { say: 'As you wish, {sir}.' }; const r = toList(wish, a !== 'list'); return a === 'list' ? { say: r?.secret ? `I must not write down ${r.secret}, {sir}.` : r?.again ? 'It is on the list already, {sir}. I have marked that you asked again.' : 'It is on the list for later, {sir}.' } : null; }; }
function askSkill(wish, order = false) { if (order && buildHelper() && !building) return buildSkill(wish); const w = skillWords(wish); answer(`${order ? '' : S(w.open) + ' '}${S(w.ask)}`, { choices: w.choices }); skillPending(wish, w.now); }
function buildSkill(wish, quiet = false, hooks = null) {
  const h = buildHelper(); if (building) { toList(wish, true); hooks?.onDone?.({ ok: false, busy: true }); return quiet ? null : answer('The team is still building another skill, {sir}, so this one is on the list.'); } if (!h) { toList(wish, true); hooks?.onDone?.({ ok: false, why: 'No builder helper available.' }); return quiet ? null : answer('I cannot reach the AI team from here, {sir}, so it is on the list.'); }
  if (secret(wish)) { hooks?.onDone?.({ ok: false, why: 'Contained private text.' }); return quiet ? null : answer('There is something private in that, {sir}, so I shall not send it.'); }
  const clean = hidePrivate(wish).text, id = jobs.start((quiet ? 'Learning: ' : 'Building: ') + clean.slice(0, 28), { kind: 'build', total: 4 }), loud = byVoice; building = { id, wish: clean, stop: false, step: 0, text: 'The AI team is thinking about it' }; jobs.update(id, 0, T('The AI team is writing it')); push(); showTeam(); if (!quiet) answer('Very good, {sir}. The AI team starts now. It takes some minutes, and you can go on meanwhile. I ask you before anything changes.', { noNote: true });
  const step = (n, text) => { if (!building) return; building.step = n; building.text = text; jobs.update(id, n, T(text)); push(); hooks?.onStep?.(n, text); if (n > 0 && n < 4 && chatOpen && !hooks) reply(S(`${n * 25}%. ${text}, {sir}.`), { mute: true, noNote: true }); };
  const done = r => { const was = building; building = null; byVoice = loud; showTeam(); if (was?.stop || r.stopped) { jobs.fail(id, 'Stopped'); hooks?.onDone?.({ ok: false, stopped: true }); return push(); } if (!r.ok) { jobs.fail(id, 'Not built'); if (quiet) jobs.dismiss(id); push(); hooks?.onDone?.(r); if (quiet) { if (!r.busy) self.note(`I tried to learn something new (${clean.slice(0, 60)}), but it did not work out.`); return logErr('own build: ' + (r.why || r.big || 'busy')); } toList(clean, true); logErr('build: ' + (r.why || '')); return reply(S(r.big ? `The AI team says this one is too big to build on its own, {sir}: ${r.big} It is on the list for my builders.` : r.busy ? 'My builders are working on me right now, {sir}, so I put it on the list.' : `The AI team could not finish it safely, {sir}, so nothing was changed. It is on the list for my builders.`)); }
    jobs.finish(id); push(); set.built = { dir: r.dir, plan: r.plan, tries: r.tries, wish: clean, looked: r.looked, own: quiet }; saveSet(); self?.note(`The AI team built a new skill for me: ${r.plan.replace(/[.\s]*$/, '.')}`); hooks?.onDone?.(r); if (quiet) { ownReady = true; return; } if (!chatOpen) finished(S('A new skill is ready, {sir}.')); offerBuilt(); };
  try { delete require.cache[require.resolve(h)]; require(h).build({ wish: clean, step, stopped: () => !!building?.stop, done, project: path.join(path.dirname(app.getPath('exe')), 'project'), modules: path.join(__dirname, 'node_modules') }); } catch (e) { done({ why: e.message }); }
}
const goesHot = b => { try { return HOT.plan(JSON.parse(require('fs').readFileSync(path.join(b.dir, 'ready.json'), 'utf8')).files.map(f => f.file), __dirname).ok === true; } catch { return false; } };
function offerBuilt() {
  const b = set.built; if (!b) return answer('There is no new skill waiting, {sir}.');
  const hot = goesHot(b);
  const ucard = require('./core/worked').card(`- ${b.plan.replace(/[.\s]*$/, '.')}\n- ${b.looked ? 'Tests passed and a second AI reviewed it.' : 'Tests passed on a safe copy.'}`, app.getVersion());
  if (hot) ucard.eta = 'instant';
  ask(S(b.own ? `I noticed that I could not do something you asked for, {sir}: ${b.wish.slice(0, 80)}.` : 'Changes are ready to go into my system, {sir}.'), y => { if (!y) return S('It stays ready, {sir}. Say: put the new skill in.'); setTimeout(putIn, 600); return S('One moment, {sir}.'); }, false, { card: ucard, choices: [] });
}
function putIn() {
  const b = set.built, h = buildHelper(); if (!b || !h) return answer('There is no new skill waiting, {sir}.'); const root = path.dirname(app.getPath('exe')); let r; try { delete require.cache[require.resolve(h)]; r = require(h).install({ dir: b.dir, roots: [path.join(root, 'project'), __dirname], backups: path.join(root, 'backups') }); } catch (e) { r = { why: e.message }; }
  if (!r.ok) { logErr('new skill: ' + r.why); if (!r.busy) { toList(b.wish, true); set.built = null; saveSet(); } return answer(r.busy ? 'My builders are working on me right now, {sir}. Please ask again in a while.' : 'I have changed since it was built, {sir}, so it does not fit any more. It is on the list.'); }
  try { require('fs').writeFileSync(buildNote(), JSON.stringify({ state: 'trying', tries: 0, plan: b.plan, try: b.tries, wish: b.wish, ...r.note })); } catch (e) { logErr('new skill: ' + e.message); } set.built = null; saveSet();
  const why = takeOver(r.note.files.map(f => f.file)); if (why && !/^broken/.test(why)) { noteVoice('the new skill needs a restart: ' + why); return politeRestart(0); } const file = buildNote(), fs = require('fs'), note = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (why) { logErr('new skill: ' + why); try { require(h).remove(note); } catch (e) { logErr('new skill: ' + e.message); } fs.writeFileSync(file, JSON.stringify({ ...note, state: 'old' })); toList(b.wish, true); return answer('The new skill did not work inside me, {sir}, so I took it out at once. Nothing is lost, and it is on the list.'); }
  fs.writeFileSync(file, JSON.stringify({ ...note, hot: true })); self?.note(`I got a new skill without a restart. ${b.plan.replace(/[.\s]*$/, '.')}`); for (const i of wishes.open) if (alike(i.text, b.wish) >= .6) wishes.finish(i.id); answer(`The new skill is in, {sir}, and no restart was needed. ${b.plan.replace(/[.\s]*$/, '.')}${b.tries?.length ? ` Try: ${b.tries[0]}` : ''}`, { choices: b.tries?.length ? b.tries.slice(0, 3) : null });
}
/** An empty Alfred, to try sentences on */
const emptyTalk = () => { const m = { load: (k, x) => x, save() {} }, k = new (require('./core/talk').Talk)({ now: () => new Date(), todo: new (require('./core/todo').Todo)(m), reminders: new (require('./core/reminders').Reminders)(m), memory: new Memory(m), jobs: new Jobs(m), questions: new Questions(), sir }); k.stage = true; k.self = null; return k; };
/** Loads the parts of a skill again while he runs -> null when it worked, or why not. Then nothing has changed in him */
let hotNow = null; function takeOver(files) {
  const p = HOT.plan(files, __dirname); if (!p.ok) return p.why; let s; try { s = HOT.swap(p.list, __dirname); const bad = HOT.check(emptyTalk); if (bad) { s.undo(); return 'broken: ' + bad; } const n = emptyTalk(); for (const k of Object.keys(n)) if (!(k in talk)) talk[k] = n[k]; } catch (e) { return 'broken: ' + e.message; }
  hotNow = { undo: s.undo, at: Date.now() }; if (p.ui.some(f => /chat/.test(f)) && chat) { const w = chat; closeChat(); setTimeout(() => w.isDestroyed() || w.destroy(), 1300); } for (const [n, w] of [['memory', mem], ['settings', cfg], ['day', dayWin], ['peek', peek], ['team', teamWin]]) if (w && p.ui.some(f => f.includes('/' + n))) w.close(); return null;
}
/** A new skill that makes mistakes goes out by itself */
function hotOff(why) { if (!hotNow) return false; const h = buildHelper(), fs = require('fs'); logErr('new skill taken out: ' + why); hotNow.undo(); hotNow = null; try { const b = JSON.parse(fs.readFileSync(buildNote(), 'utf8')); if (h) require(h).remove(b); fs.writeFileSync(buildNote(), JSON.stringify({ ...b, state: 'old', hot: false })); toList(b.wish, true); } catch (e) { logErr('new skill: ' + e.message); } talk.pending = null; return true; }
/** After a restart with a new skill: he says what is new, or that he took it out again */
function afterBuild() { const fs = require('fs'); let b; try { b = JSON.parse(fs.readFileSync(buildNote(), 'utf8')); } catch { return; } const put = x => { try { fs.writeFileSync(buildNote(), JSON.stringify(x)); } catch { /* only a note */ } }; if (b.state === 'undone') { put({ ...b, state: 'old' }); toList(b.wish, true); return reply(S('The new skill did not let me start, {sir}, so I took it out again. Nothing is lost, and it is on the list for my builders.')); } if (b.state !== 'trying') return; if (b.hot) { setTimeout(() => put({ ...b, state: 'in', hot: false }), 15000); return; }
  setTimeout(() => { put({ ...b, state: 'in' }); self?.note(`I got a new skill. ${b.plan.replace(/[.\s]*$/, '.')}`); for (const i of wishes.open) if (alike(i.text, b.wish) >= .6) wishes.finish(i.id); reply(S(`The new skill is in, {sir}. ${b.plan.replace(/[.\s]*$/, '.')}${b.try?.length ? ` Try: ${b.try[0]}` : ''}`), { choices: b.try?.length ? b.try.slice(0, 3) : null }); }, 15000); }
function takeOut() { const fs = require('fs'); let b; try { b = JSON.parse(fs.readFileSync(buildNote(), 'utf8')); } catch { /* none */ } if (b?.state !== 'in' && !b?.hot) return answer('There is no new skill to take out, {sir}.'); ask(S(`Shall I take the last new skill out again, {sir}? ${b.plan}`), y => { if (!y) return S('It stays, {sir}.'); const h = buildHelper(); setTimeout(() => { try { const r = require(h).remove(b); if (!r.ok) return answer('That did not work, {sir}. My builders must do it.'); fs.writeFileSync(buildNote(), JSON.stringify({ ...b, state: 'old', hot: false })); const why = takeOver(b.files.map(f => f.file)); if (why) noteVoice('taking it out needs a restart: ' + why); if (why === null) { hotNow = null; return answer('It is out again, {sir}. No restart was needed.'); } politeRestart(0); } catch (e) { logErr('new skill: ' + e.message); answer('That did not work, {sir}. My builders must do it.'); } }, 600); return S('One moment, {sir}.'); }); }
function skillOp(op) { if (op === 'install') return offerBuilt(); if (op === 'remove') return takeOut(); if (op === 'stop') { if (!building) return answer('Nothing is being built, {sir}.'); building.stop = true; return answer('I have told them to stop, {sir}.'); } return answer(building ? `${building.step * 25}%, {sir}. ${building.text}.` : set.built ? 'It is ready, {sir}. Say: put the new skill in.' : 'Nothing is being built, {sir}.'); }
// ---------- long jobs for the local AI: a smarter model, and the big test ----------
const SMART = 'qwen3.5:9b'; let long = null, block = 0, pullT = 0;
const stayAwake = on => { if (on && !block) block = powerSaveBlocker.start('prevent-app-suspension') + 1; if (!on && block) { powerSaveBlocker.stop(block - 1); block = 0; } };
async function smarter() {
  if (long) return answer('I am still busy with the last long job, {sir}.'); long = new AbortController(); stayAwake(true); let id = null, seen = 0; const me = demo;
  answer('I am fetching a smarter AI, {sir}. About 6.6 GB. You can keep working.'); if (!shown) call(false);
  try {
    if (await brain.look() && brain.list.includes(SMART)) { set.model = SMART; saveSet(); return answer('I have it already, {sir}. I am using it now.'); }
    await brain.pull(SMART, (a, b) => { if (me !== demo) return long?.abort(); if (b < 5e8) return; const mb = Math.floor(b / 1e6); if (Date.now() - pullT > 30000) { pullT = Date.now(); try { require('fs').writeFileSync(path.join(path.dirname(wishes.file), 'alfred-download.txt'), `${new Date().toLocaleString('en-GB')} ${mb ? Math.floor(a / b * 100) : 0}% of ${mb} MB\n`); } catch { /* only a note */ } } if (id === null) id = jobs.start('Smarter AI', { kind: 'pull', total: mb }); const j = jobs.get(id); if (j) j.total = Math.max(j.total, mb); if (Date.now() - seen > 900) { seen = Date.now(); jobs.update(id, Math.floor(a / 1e6)); push(); } }, long.signal);
    if (id !== null) jobs.finish(id); push(); await brain.free(); set.model = SMART; warmT = 0; saveSet(); try { require('fs').writeFileSync(path.join(path.dirname(wishes.file), 'alfred-download.txt'), 'finished ' + new Date().toLocaleString('en-GB') + '\n'); } catch { /* only a note */ } finished(S('My new brain is in, {sir}.')); reply(S('The smarter AI is ready, {sir}. I am using it now.'));
  } catch (e) { if (id !== null) jobs.fail(id, 'The download stopped'); push(); logErr('download: ' + e.message); reply(S(e.name === 'AbortError' ? 'Stopped, {sir}. What I have is kept, so it can go on later.' : 'The download stopped, {sir}. What I have is kept. Say \u201cget a smarter AI\u201d to go on.')); }
  finally { long = null; stayAwake(false); }
}
async function bigTest() {
  if (long) return answer('I am still busy with the last long job, {sir}.'); if (!await brain.ready(set.model)) return answer('There is no local AI to test, {sir}.'); long = new AbortController(); stayAwake(true); const me = demo, list = brain.list.filter(n => !/coder/i.test(n)), id = jobs.start('Big test', { kind: 'exam', total: list.length * CASES.length }), res = []; let n = 0; const file = path.join(path.dirname(wishes.file), 'alfred-test-results.md');
  answer(`I am testing ${list.length === 1 ? 'my local AI' : list.length + ' local AIs'} with ${CASES.length} questions, {sir}. Your own lists are not touched.`); if (!shown) call(false);
  try { for (const m of list) { if (me !== demo) break; await brain.free(); res.push(await runExam(m, { base: brain.base, step: () => { jobs.update(id, ++n); push(); }, stopped: () => me !== demo || !!busy })); require('fs').writeFileSync(file, examReport(res)); } jobs.finish(id); push(); const best = [...res].sort((a, b) => b.out.filter(r => r.ok).length - a.out.filter(r => r.ok).length)[0]; finished(S('The big test is finished, {sir}.')); reply(S(`Finished, {sir}. ${best.model} did best: ${best.out.filter(r => r.ok).length} of ${best.out.length} right.`)); }
  catch (e) { jobs.fail(id, 'The test stopped'); push(); logErr('test: ' + e.message); reply(S('The test stopped, {sir}. I have noted why.')); }
  finally { long = null; warmT = 0; stayAwake(false); }
}
async function stressTest() {
  if (long) return answer('I am still busy with the last long job, {sir}.'); if (!await brain.ready(set.model)) return answer('There is no local AI to test, {sir}.'); long = new AbortController(); stayAwake(true); const me = demo, model = brain.model, id = jobs.start('Stress test', { kind: 'stress', total: STRESS.PARTS }), file = path.join(path.dirname(wishes.file), 'alfred-stress-results.md'), put = o => { try { require('fs').writeFileSync(file, STRESS.report(model, o)); } catch (e) { logErr('stress: ' + e.message); } };
  reply(S('I am testing how much I can take, {sir}. It takes about half an hour, and your own lists are not touched.'));
  try { const x = await STRESS.run({ model, base: brain.base, step: n => { jobs.update(id, n); push(); }, note: put, stopped: () => me !== demo || !!busy }); put(x.out); if (x.out.length === STRESS.PARTS) jobs.finish(id); else jobs.fail(id, 'The stress test was stopped'); push(); const good = x.out.filter(q => q.ok).length; reply(S(`The stress test is over, {sir}. ${good} of ${x.out.length} parts passed.`)); if (x.out.length === STRESS.PARTS) finished(S('The stress test is finished, {sir}.')); }
  catch (e) { jobs.fail(id, 'The stress test stopped'); push(); logErr('stress: ' + (e.stack || e.message)); } finally { long = null; warmT = 0; stayAwake(false); }
}
// ---------- a new event in the calendar files on this PC, after a yes ----------
function editEvent(op, targets, { only = true, start, end, title } = {}) {
  const backupDir = path.join(app.getPath('userData'), 'calendar-backups'), back = [], undo = () => { for (const u of back.splice(0).reverse()) { let r; try { r = u(); } catch (x) { r = { ok: false, why: x.message }; } if (r && r.ok === false) { logErr('calendar undo: ' + r.why); setTimeout(() => answer('One thing could not be put back, {sir}, because the calendar changed meanwhile. A copy from before is kept.'), 400); } } dayAt = 0; push(); };
  for (const t of targets.flatMap(x => [x, ...(x.also || [])])) {
    let r; try { r = op === 'remove' ? CALE.remove(t.file, t, { only, backupDir }) : CALE.change(t.file, t, { start, end, title, only, backupDir }); } catch (x) { r = { ok: false, why: x.message }; }
    if (!r.ok) { logErr('calendar edit: ' + r.why); undo(); return { say: 'I could not change that safely, {sir}. Your calendar is as it was.' }; } back.push(r.undo);
  }
  followEvents(true); dayAt = 0; push(); showDay(); return { say: `${op === 'remove' ? targets.length > 1 ? 'They are deleted' : 'Deleted' : op === 'rename' ? `It is called \u201c${title}\u201d now` : 'Moved'}, {sir}. Say undo to bring ${targets.length > 1 ? 'them' : 'it'} back.`, undo };
}
function saveEvent(e) {
  const f = CALW.pick(calendar.files(), e.title), backupDir = path.join(app.getPath('userData'), 'calendar-backups'); if (!f) return { say: 'I found no calendar on this PC, {sir}.' };
  try { const r = CALW.write(f, e, { now: new Date(), backupDir }); calendar.seen.clear(); dayAt = 0; push(); showDay(); return { say: `Saved in your ${path.basename(f, '.ics') === 'calendar' ? '' : path.basename(f, '.ics') + ' '}calendar, {sir}. Say undo to take it out.`, uid: r.uid, undo: () => { try { CALW.undo(f, r.uid, { backupDir }); calendar.seen.clear(); dayAt = 0; push(); showDay(); } catch (x) { logErr('calendar undo: ' + x.message); } } }; }
  catch (x) { logErr('calendar: ' + x.message); return { say: 'I could not save that, {sir}. Your calendar is as it was.' }; }
}
// ---------- the evening email list: once a day, at a time the user chooses ----------
const evening = () => ({ on: true, at: '20:00', last: null, ...set.evening });
async function eveningList(asked) {
  const now = new Date(), since = new Date(now.getFullYear(), now.getMonth(), now.getDate()), l = await mail.latest({ max: 200 }), sorted = EVE.sort(l, { now, since }), key = m => `${m.at}|${m.mail}|${m.subject}`, bad = new Set([...sorted.suspicious, ...sorted.adverts].map(key)), good = sorted.today.filter(m => !bad.has(key(m)));
  const top = good.length && set.model !== 'off' && await brain.ready(set.model) ? (await brain.weigh(good.slice(0, 40))).slice(0, 5) : [], said = EVE.tell(sorted, top, { now, newestAt: l[0]?.at || 0, asked }), text = typeof said === 'string' ? said : said?.text;
  if (!text || (said.quiet && !asked)) return asked ? 'Nothing new came in today, {sir}.' : null; inbox = top.length ? top : good.slice(0, 5); talk.mailAt = Date.now(); return { text, top: inbox.length, big: top.length };
}
async function eveningAsked(r) {
  if (!mail.there) return answer('I found no Thunderbird inbox on this PC, {sir}.'); const e = evening();
  const back = () => { const was = set.evening; talk.did('the evening email list is as it was', () => { set.evening = was; saveSet(); }); };
  if (r.op === 'off' || r.op === 'on' || r.op === 'at') back();
  if (r.op === 'off') { set.evening = { ...e, on: false }; saveSet(); return answer('No more evening emails, {sir}. You can still ask: any important emails?'); }
  if (r.op === 'on' || r.op === 'at') { set.evening = { ...e, on: true, at: r.at || e.at }; saveSet(); return answer(`Certainly, {sir}. Every evening at ${set.evening.at} I shall tell you what came in. Thunderbird must be open for new emails.`); }
  reading = true; try { const x = await eveningList(true); if (typeof x === 'string') return answer(x); return reply(S(x.text), { choices: x.top ? ['Read the first one'] : null, noteText: '[Email list, info only] today' }); } catch (x) { logErr('evening: ' + x.message); return answer('I could not read your emails just now, {sir}.'); } finally { reading = false; }
}
let eveT = false;
async function eveningTick() {
  const e = evening(); if (eveT || !e.on || busy || asking || held || !mail?.there || !EVE.due({ last: e.last }, new Date(), e.at)) return; eveT = true;
  try { const x = await eveningList(false), d = new Date(); set.evening = { ...evening(), last: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }; saveSet(); if (x && x.text) { reply(S(x.text), { choices: x.top ? ['Read the first one'] : null, noteText: '[Email list, info only] today' }); const news = () => newsIn('mail', S('Your emails of today are in the chat, {sir}.')); if (x.big) important(x.big === 1 ? 'an email that looks important' : `${x.big} emails that look important`, () => { openDay(); news(); }); else news(); } } catch (x) { logErr('evening: ' + x.message); } finally { eveT = false; }
}
setInterval(() => { if (mail && talk) eveningTick(); }, 60000); setInterval(() => { if (shown) push(); }, 5000);
// ---------- finding files on this PC: names and dates only, nothing is opened to look inside ----------
let foundL = [];
const searchRoots = () => { const l = ['documents', 'desktop', 'downloads', 'pictures', 'videos', 'music'].map(k => { try { return app.getPath(k); } catch { return null; } }).concat(process.env.OneDrive || null).filter(Boolean).map(f => path.resolve(f)); return [...new Set(l)].filter(a => !l.some(b => b !== a && a.toLowerCase().startsWith(b.toLowerCase() + path.sep))); };
const driveRoot = l => { const r = `${l}:\\`; try { return require('fs').existsSync(r) ? r : null; } catch { return null; } };
/** Something on another drive: open it in the Explorer, or look for a file there */
async function onDrive(d) { const r = driveRoot(d.letter); if (!r) return answer(`I find no ${d.letter} drive on this PC, {sir}. Is it plugged in?`); if (d.op === 'space') { const x = require('fs').statfsSync(r), all = x.blocks * x.bsize / 2 ** 30, free = x.bavail * x.bsize / 2 ** 30; return answer(`${Math.round(free)} of ${Math.round(all)} GB are free on your ${d.letter} drive, {sir}.${free < all * .08 ? ' That is nearly full.' : ''}`); } if (d.op === 'open') { const openWin = WINS.list().find(w => w.app === 'explorer' && new RegExp(`\\(${d.letter}:\\)|^${d.letter}:\\\\`, 'i').test(w.title || '')); if (openWin) { if (openWin.state === 'min') WINS.show(openWin.h, 'back'); WINS.show(openWin.h, 'front'); return answer(`Your ${d.letter} drive is in front, {sir}.`); } const bad = await shell.openPath(r); return answer(bad ? `I could not open the ${d.letter} drive, {sir}.` : `Here is your ${d.letter} drive, {sir}.`); } return findFiles(d.ask, null, r); }
async function findFiles(q, where, drive = null) {
  const all = drive ? [drive] : searchRoots(), some = where && !(where.startsWith('document') && !q.words.length) ? all.filter(f => path.basename(f).toLowerCase().startsWith(where.replace(/s$/, ''))) : [];
  const id = jobs.start('Looking for your file', { kind: 'find' }); push(); let r; try { r = await new FIND.Finder({ roots: some.length ? some : all, now: () => new Date(), skip: set.private || [] }).search(q); jobs.finish(id); } catch (e) { jobs.fail(id, 'Went wrong'); logErr('find: ' + e.message); return answer('I could not look through your files just now, {sir}.'); } finally { push(); }
  foundL = r.hits; talk.foundAt = foundL.length ? new Date() : 0; jobs.dismiss(id); push(); const cut = r.cut ? ' I stopped early, so there may be more.' : '';
  if (!foundL.length) return answer(drive ? `I found nothing like that on the ${drive[0]} drive, {sir}.${cut}` : `I found nothing like that, {sir}. I look at the names of files in Documents, Desktop, Downloads, Pictures, Videos, Music and OneDrive.${cut}`, { noteText: '[File search] nothing found' });
  return reply(S(`${foundL.length === 1 ? 'I found one' : q.newest && !q.words.length ? 'These are the newest' : q.from && !q.words.length ? 'These are from then' : 'These fit best'}, {sir}:\n${foundL.map((h, i) => `${i + 1}. ${FIND.line(h, new Date())}`).join('\n')}${cut}`), { choices: foundL.length === 1 ? ['Open it', 'Show it in its folder'] : ['Open the first one', 'Show the first one in its folder'], noteText: '[File list, info only] ' + foundL.length + ' files found' });
}
async function openFound(n, folder) {
  const h = n === -1 ? foundL.at(-1) : foundL[n - 1]; if (!h) return answer('I do not have that one, {sir}.'); if (!require('fs').existsSync(h.path)) return answer('It is not there any more, {sir}.');
  if (h.isDir && !folder) { const bad = await shell.openPath(h.path); return answer(bad ? 'Windows could not open that folder, {sir}.' : 'Opening the folder, {sir}.'); }
  if (folder || !FIND.safe(h.path)) { shell.showItemInFolder(h.path); return answer(folder ? 'There it is, {sir}.' : 'I show you that one in its folder, {sir}. It can run something, so I leave opening it to you.'); }
  const bad = await shell.openPath(h.path); return answer(bad ? 'Windows could not open it, {sir}.' : 'Opening it, {sir}.');
}
// ---------- what is in a file: read here, summed up by the local AI on this PC ----------
let docNow = null;
/** What he asked to remember, in one short sentence. It is kept at once, so nothing is lost when the AI is slow */
async function noteDown(r) {
  let text = r.text; try { if (!NOTE.clean(r.raw || r.text) && set.model !== 'off' && await brain.ready(set.model)) { reading = 'Writing it down'; push(); const x = await NOTE.short((s, t) => brain.once(s, t, { most: 70, signal: AbortSignal.timeout(12000) }), r.raw || r.text); if (x && memory.get(r.id)) { memory.reword(r.id, x); text = memory.get(r.id).text; } } } catch (e) { logErr('memory: ' + e.message); } finally { reading = false; }
  const m = memory.get(r.id); if (m) { m.neat = 1; if (NOTE.rule(m.text)) m.of = 'rule'; memory.save(); } showMemories(); push(); chat?.webContents.send('remembered', { id: r.id, text }); answer(text === r.text ? r.say : `Noted, {sir}: ${text}.`);
}
/** Memories from before that were written down word for word: made short once, with an undo */
/** Our talks of before: core/journal.js */
async function journalOp(d) {
  const j = journal, once = (s, t) => brain.once(s, t, { most: 260 }), ai = async () => set.model !== 'off' && await brain.ready(set.model), list = l => l.map(x => `- ${x.text}`).join('\n'); j.take(chatLog);
  if (d.op === 'asked') return answer(require('./core/recap').from(j, d));
  if (d.op === 'issues') { const o = j.open(), f = j.d.issues.filter(x => x.done && Date.now() - x.done < 7 * 864e5); if (!o.length) return answer(f.length ? `Nothing is open, {sir}. ${f.length === 1 ? 'One report was' : f.length + ' reports were'} fixed this week.` : 'There is no open report, {sir}.'); return answer(`${o.length === 1 ? 'One report is' : o.length + ' reports are'} still open, {sir}:\n${o.slice(0, 5).map(x => `- ${x.urgent ? 'Urgent: ' : ''}${x.text || 'Your report of ' + x.id.slice(0, 10)}`).join('\n')}${o.length > 5 ? `\nAnd ${o.length - 5} more.` : ''}`); }
  if (d.op === 'urgent') { const o = j.urgent(); return answer(o ? 'It is marked as urgent for my builders, {sir}.' : 'There is no open report, {sir}. Say: bug report, and I send one.'); }
  if (d.op === 'wipe') return ask(S(d.day ? `Shall I delete our talks of ${d.day === j.today ? 'today' : 'yesterday'}, {sir}? That cannot be undone.` : 'Shall I delete all our talks and their summaries, {sir}? Your memories stay. That cannot be undone.'), y => { if (!y) return S('As you wish, {sir}. They stay.'); j.wipe(d.day); if (!d.day || d.day === j.today) { chatLog = []; brain.talk = []; store.save('chat', chatLog); } return S('They are deleted, {sir}.'); });
  const looking = async f => { reading = 'Looking back'; push(); if (shown) thinking(true); try { return await f(); } finally { reading = false; thinking(false); push(); } };
  if (d.op === 'last') { let l = j.recent(18); if (l.at(-1)?.me) l = l.slice(0, -1); if (l.filter(x => x.me).length < 1) return answer('We have not talked yet since I keep a diary, {sir}.'); if (!await ai()) return answer(`You asked me these last, {sir}:\n${list(l.filter(x => x.me).slice(-4))}`); return answer(await looking(() => once(JOUR.LAST, j.text(l, 7000))) || 'I cannot say, {sir}.'); }
  const T = new Date(d.from), days = []; for (let x = new Date(T.getFullYear(), T.getMonth(), T.getDate(), 12); +x < d.to && days.length < 31; x.setDate(x.getDate() + 1)) days.push(iso(x)); const have = days.filter(k => j.d.days[k]?.sum || j.lines(k).filter(x => x.me).length > (k === j.today ? 1 : 0)); if (!have.length) return answer(`I have nothing written down ${d.name}, {sir}.`);
  const out = await looking(async () => { const o = []; for (const k of have.slice(-7)) { const s = j.d.days[k]; if ((!s?.sum || k === j.today && j.lines(k).length > s.n + 4) && await ai()) await j.sum(k, once); const x = j.d.days[k]?.sum || list(j.lines(k).filter(x => x.me).slice(0, 5)); if (x) o.push(have.length > 1 ? `${longDate(new Date(k + 'T12:00'), new Date())}:\n${x}` : x); } return o.join('\n'); }); return answer(out ? `${have.length > 1 ? 'This is what we talked about' : 'We talked about this'} ${d.name}, {sir}:\n${out}` : 'I cannot say, {sir}.');
}
/** While nobody is at the PC he writes the summary of a day */
async function sumUp() { if (summing || !journal || Date.now() - sumT < 3e5) return; const k = journal.due(); if (!k) return; sumT = Date.now(); summing = true; try { if (set.model !== 'off' && await brain.ready(set.model)) { const x = await journal.sum(k, (s, t) => brain.once(s, t, { most: 260 })); if (x) self?.note(`I wrote a summary of our talks ${k === journal.today ? 'of today' : 'of ' + longDate(new Date(k + 'T12:00'), new Date())}.`); } } catch (e) { logErr('journal: ' + e.message); } finally { summing = false; } }
/** One thing a day that he may have learned from our talks: he asks before he keeps it */
function learnedOne() { if (set.asked1 === iso(new Date()) || !journal) return false; const t = journal.next(); if (!t || memory.active.some(m => alike(m.text, t) >= .5)) return false; set.asked1 = iso(new Date()); saveSet(); ask(S(`I looked back at our talks, {sir}, and I believe this is so: ${t}. Shall I remember that?`), y => { if (!y) return S('As you wish, {sir}.'); const r = memory.remember(t); if (r.item) { r.item.neat = 1; if (NOTE.rule(t)) r.item.of = 'rule'; memory.save(); } showMemories(); push(); return S('Noted, {sir}.'); }); return true; }
/** His builders say which reports are fixed */
let fixT = 0; function fixedNews() { if (!buildersPC || !journal || Date.now() - fixT < 2e4) return; fixT = Date.now(); const fs = require('fs'), f = path.join(path.dirname(wishes.file), 'alfred-fixed.txt'); try { if (!fs.existsSync(f)) return; const at = fs.statSync(f).mtimeMs, w = fs.readFileSync(f, 'utf8').slice(0, 4000).split(/\s+/).filter(Boolean); fs.unlinkSync(f); const n = journal.fixed(w[0] === 'all' ? 'all' : w, at); if (n) self?.did('fixed' + at, `My builders fixed ${n === 1 ? 'the problem you reported' : n + ' problems you reported'}.`, { soon: true }); } catch (e) { logErr('fixed: ' + e.message); } }
const NOTDONE = /^(?:yes|certainly|of course|done)?,?[^.!?]{0,30}\bi have (?:now |just |already )?(?:read|summari[sz]ed|opened|looked (?:at|into)|checked|scanned) (?:it|that|this|the|your|through)\b[\s\S]*$/i; let neatT = 0; async function neaten() { if (Date.now() - neatT < 6e5 || !brain.awake || asking || reading) return; neatT = Date.now(); const l = memory.active.filter(NOTE.messy).slice(0, 5), was = []; for (const m of l) { let x = null; try { x = await NOTE.short((s, t) => brain.once(s, t, { most: 70 }), m.text); } catch { return; } const old = { ...m }; if (x && x !== m.text) { memory.reword(m.id, x); was.push(old); } m.neat = 1; if (NOTE.rule(m.text)) m.of = 'rule'; memory.save(); } if (!was.length) return; showMemories(); self.did('neat', `I wrote ${was.length === 1 ? 'one memory' : was.length + ' memories'} shorter: ${was.map(o => '\u201c' + memory.get(o.id).text + '\u201d').join(', ')}.`, { soon: true, undo: () => { for (const o of was) { const m = memory.get(o.id); if (m) { m.text = o.text; m.of = o.of; } } memory.save(); showMemories(); } }); }
async function readDoc(d) {
  const ai = async () => set.model !== 'off' && await brain.ready(set.model), none = () => answer('I need my local AI for that, {sir}, and it is not running.');
  if (d.op === 'which') return answer('Which file, {sir}? Say for example: summarise my latest download.', { choices: ['Summarise my latest download'] });
  if (d.op === 'open') { const bad = docNow?.path && FIND.safe(docNow.path) ? await shell.openPath(docNow.path) : 'no'; return answer(bad ? 'I cannot open that one, {sir}.' : 'Opening it, {sir}.'); }
  if (d.op === 'ask') { if (!await ai()) return none(); talk.docAt = Date.now(); reading = 'Looking in the file'; push(); try { const x = await SUMM.answer((s, t, o) => brain.once(s, t, o), docNow.text, d.q, docNow.name); return answer(x || 'I could not find that in it, {sir}.', { noteText: `[File ${docNow.name}] ${x}` }); } finally { reading = false; push(); } }
  let f = null, long = d.long || d.op === 'more', many = '';
  if (d.can && d.op === 'again') return answer(docNow ? 'Yes, {sir}.' : 'Which file, {sir}?');
  if (d.op === 'more' || d.op === 'again') f = docNow;
  else if (d.op === 'clip') { const x = require('electron').clipboard.readText(); if (!x.trim()) return answer('There is no text copied, {sir}.'); if (secret(x) || x.trim().length < 24 && !/\s/.test(x.trim())) return answer('That looks private, {sir}, so I leave it alone.'); if (x.length < 200) return answer('That is short enough to read, {sir}.'); f = { name: 'the copied text', text: x }; }
  else {
    let hit = null; if (d.op === 'nth') hit = d.n === -1 ? foundL.at(-1) : foundL[d.n - 1];
    else { const root = d.drive ? driveRoot(d.drive) : null; if (d.drive && !root) return answer(`I find no ${d.drive} drive on this PC, {sir}. Is it plugged in?`); const all = root ? [root] : searchRoots(), w = root ? [] : d.where && !(d.where.startsWith('document') && !d.ask.words.length) ? all.filter(x => path.basename(x).toLowerCase().startsWith(d.where.replace(/s$/, ''))) : [], r = await new FIND.Finder({ roots: w.length ? w : all, now: () => new Date(), skip: set.private || [] }).search(SUMM.only(d.ask)); foundL = r.hits; talk.foundAt = foundL.length ? new Date() : 0; hit = foundL[0]; if (hit && !d.ask.newest && foundL.length > 1) many = ` I took the best of ${foundL.length}. Say: summarise the second one, for the next.`; }
    if (d.can && !hit) return answer('No, {sir}. I find no file like that.');
    if (!hit) return answer(d.op === 'nth' ? 'I do not have that one, {sir}.' : 'I found no file like that which I can read, {sir}.');
    f = { path: hit.path, name: path.basename(hit.path) }; reading = 'Reading the file'; push(); let r; try { r = await READF(hit.path); } finally { reading = false; push(); }
    if (d.can) { if (!r.why) { docNow = Object.assign(f, r); talk.docAt = Date.now(); } return answer(r.why ? `No, {sir}. ${SUMM.WHY[r.why] || SUMM.WHY.broken}` : `Yes, {sir}: ${f.name}.`, { noteText: '[A file was looked at]', aloud: r.why ? null : S('Yes, {sir}.') }); }
    if (r.why) return answer(`${f.name}: ${SUMM.WHY[r.why] || SUMM.WHY.broken}`, { choices: FIND.safe(hit.path) ? ['Open the first one'] : null }); Object.assign(f, r);
  }
  if (!await ai()) return none(); docNow = f; talk.docAt = Date.now(); reading = 'Reading the file'; push(); if (shown) thinking(true);
  try {
    const id = f.text.length > 60000 ? jobs.start(`Reading ${f.name}`.slice(0, 40), { kind: 'find' }) : null; let r; try { r = await SUMM.sum((s, t, o) => brain.once(s, t, o), f.text, f.name, { long, tell: (i, n) => { reading = `Reading part ${i} of ${n}`; push(); } }); } finally { if (id) jobs.dismiss(id); }
    const pct = Math.round(r.read / r.all * 100), part = r.read < r.all || f.cut ? ` It is very long, so I read only the first ${pct < 99 ? pct + '%' : 'part'}.` : ''; talk.docAt = Date.now(); const out = `${f.name}${f.pages > 1 ? ` (${f.pages} ${f.unit}s)` : ''}:\n${r.text}${part}${many}`;
    return answer(out, { choices: [...(long ? [] : ['More detail']), ...(f.path && FIND.safe(f.path) ? ['Open it'] : [])], noteText: `[File ${f.name}] ${r.text}`, aloud: `${r.text}${part}${many}` });
  } catch (e) { logErr('summary: ' + e.message); return answer('I could not sum it up just now, {sir}.'); } finally { reading = false; thinking(false); push(); }
}
async function keepPrivate() { const r = await dialog.showOpenDialog({ title: 'Choose a folder that Alfred must never search', properties: ['openDirectory'] }); if (r.canceled || !r.filePaths[0]) return; set.private = [...new Set([...(set.private || []), r.filePaths[0]])]; saveSet(); }
// ---------- a report about something that went wrong ----------
let reporting = false;
const facts = () => [`Alfred ${app.getVersion()}, ${new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`, `Local AI: ${set.model || 'none'}, ${brain?.awake ? 'loaded' : 'not loaded'}`, `Voice: ${set.aloud || 'asked'}, screens: ${screen.getAllDisplays().map(d => `${d.size.width}x${d.size.height}`).join(' and ')}`];
const draftOf = v => compose({ what: String(v?.what || '').slice(0, 3000), log: v?.chat ? chatLog.slice(-12) : null, facts: facts() });
function sendReport(text) {
  const fs = require('fs'), dir = path.join(buildersPC ? path.dirname(wishes.file) : app.getPath('userData'), 'bug-reports'), d = new Date(), p = n => String(n).padStart(2, '0'), file = path.join(dir, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.md`), clean = hidePrivate(String(text).slice(0, 12000)).text;
  try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, clean); } catch (e) { logErr('report: ' + e.message); return reply(S('I could not save the report, {sir}.')); }
  const h = path.join(path.dirname(app.getPath('exe')), 'builders', 'report.js');
  if (!buildersPC && set.online !== false && RELAY.ready()) {
    const id = jobs.start('Sending encrypted bug report', { kind: 'report' }); push();
    reply(S('Your report is encrypted and on its way, {sir}. Only plain text goes out — no files or screenshots.'), { noNote: true });
    RELAY.send(clean.slice(0, 4000), { version: app.getVersion(), testerCode: set.testerCode || '' }).then(res => {
      if (res.ok) { jobs.finish(id); push(); reply(S('Sent to the developer inbox, {sir}. Thank you.')); }
      else { jobs.fail(id, res.why || 'Not sent'); push(); logErr('relay: ' + (res.why || 'failed')); reply(S(res.why === 'rate-limited' ? 'Too many reports were sent just now, {sir}. Your report is saved locally and you can try again later.' : 'I could not reach the bug inbox just now, {sir}. Your report is saved safely on this PC.')); }
    }).catch(e => { jobs.fail(id, e.message); push(); logErr('relay: ' + e.message); });
    return;
  }
  if (!buildersPC || set.online === false || !fs.existsSync(h)) return reply(S('The report is saved, {sir}. Your builders will read it.'));
  const id = jobs.start(T('The AI team reads your report'), { kind: 'report' }), me = demo; push(); reply(S('Sent, {sir}. The AI team is looking at it now. You can go on meanwhile.'), { noNote: true });
  const lid = teamLog?.sent(clean, 'report'); showTeam(); const rid = path.basename(file, '.md'); journal?.issue(rid, (clean.match(/^What went wrong:\n(.+)/) || [])[1] || '');
  const done = r => { teamLog?.got(lid, r?.short ? { text: r.short } : { state: me !== demo ? 'stopped' : 'none' }); showTeam(); if (me !== demo) return; if (r?.short) { journal?.issue(rid, r.short.slice(0, 300)); jobs.finish(id); push(); reply(S('The AI team has read your report, {sir}: ') + r.short.slice(0, 400).replace(/\bGemini\b/g, 'the AI team')); teamCame(lid); } else { jobs.fail(id, 'No answer'); push(); if (r?.why) logErr('report: ' + r.why); reply(S('The AI team gave no answer, {sir}. Your report is safe, and your builders will read it.')); } };
  try { require(h)({ file, done }); } catch (e) { done({ why: e.message }); }
}
// The checker, for the time being: core/checker.js says when. The report has no names of files in it
let checkerNow = null; const checker = () => checkerNow ||= new (require('./core/checker').Checker)(set.checker || {});
function caught(kind, asked, said) {
  if (!buildersPC || secret(asked)) return; const x = checker().catch(kind, asked, said, `Alfred ${app.getVersion()}`); if (!x) return; set.checker = checker().d; saveSet();
  const fs = require('fs'), dir = path.join(path.dirname(wishes.file), 'bug-reports'), file = path.join(dir, `${new Date().toISOString().slice(0, 19).replace('T', '-').replace(/:/g, '')}-checker.md`), h = path.join(path.dirname(app.getPath('exe')), 'builders', 'report.js');
  try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, hidePrivate(x).text); } catch (e) { return logErr('checker: ' + e.message); }
  if (set.online === false || !fs.existsSync(h)) return; try { require(h)({ file, done: r => { if (r?.why) logErr('checker: ' + r.why); } }); } catch (e) { logErr('checker: ' + e.message); }
}
// His builders can start one of these few jobs by leaving a file with one word in the notes folder. Nothing else in that file is ever used.
// Helpers of his builders live beside the app, not in it, so the shared version never has them
const helper = (n, more = {}) => { const f = path.join(path.dirname(app.getPath('exe')), 'builders', n + '.js'); try { if (require('fs').existsSync(f)) { if (more.again) delete require.cache[require.resolve(f)]; require(f)({ notes: path.dirname(wishes.file), project: path.join(path.dirname(app.getPath('exe')), 'project'), ...more }); } } catch (e) { logErr('helper: ' + e.message); } };
const ORDERS = { screentest: async () => { noteVoice('monitors: ' + ['tv', 'main', 'middle', 'left', 'right'].map(n => { const d = monitorOf(n, screen.getPrimaryDisplay()); return `${n} = ${d ? SCREENS.row(screen.getAllDisplays()).findIndex(x => x.id === d.id) + 1 : 'not known'}`; }).join(', ')); }, musictest: async () => { try { const h = await ytGet(MUSIC.long('jazz')), l = MUSIC.videos(h), v = MUSIC.best(l); noteVoice(`music: page ${h.length} letters, ${l.length} videos, ${l.filter(x => x.secs >= 1800).length} long, best ${v ? `${v.secs} s, ${v.views} views, ${v.title.slice(0, 60)}` : 'none'}`); } catch (e) { noteVoice('music: ' + e.message); } }, meanttest: async () => { if (busy || asking || talk.pending) return noteVoice('meanttest: not now'); const n = chatLog.length; for (const q of ['Um, where on earth did I save that greenhouse plan?', 'Can you delete all of my old project folders?', 'Should I paint the whole room black?']) { const k = chatLog.length; await said(q); for (let i = 0; i < 60 && asking; i++) await pause(250); noteVoice(`meanttest: ${q} -> ${chatLog.slice(k).filter(x => x[1] === 0).map(x => String(x[0]).slice(0, 220)).join(' / ')}`); talk.pending = null; talk.open = false; } chatLog.length = Math.min(n, chatLog.length); keepLog(); }, arrangecheck: async () => { try { const l = WINS.list(), snd = await soundTool(['-List']); noteVoice(`arrange: ${l.length} windows, ${l.filter(w => w.app).length} with a program name, ${l.filter(w => w.state === 'max').length} full size, problem: ${WINS.error() || 'none'}; sound outputs ${snd.ok ? snd.list.length : 'not reached: ' + snd.error}, the one in use ${snd.ok && snd.list.some(x => x.id === snd.now) ? 'known' : 'unknown'}`); const w = new BrowserWindow({ width: 500, height: 400, show: false, title: 'Alfred tests moving', focusable: false }), h = Number(w.getNativeWindowHandle().readBigInt64LE()), out = []; try { w.showInactive(); for (const d of screen.getAllDisplays()) { for (const how of ['left', 'right']) { const r = ARR.side(d.workArea, how), ok = WINS.move(h, raw(r)); await pause(250); const g = dip(WINS.list().find(x => x.h === h)?.rect || { x: 0, y: 0, width: 0, height: 0 }); out.push(ok && Math.abs(g.x - r.x) < 4 && Math.abs(g.y - r.y) < 4 && Math.abs(g.width - r.width) < 6 ? 'good' : `off by ${g.x - r.x}, ${g.y - r.y}, ${g.width - r.width}`); } } noteVoice('moving a test window: ' + out.join(', ')); } finally { if (!w.isDestroyed()) w.destroy(); } } catch (e) { noteVoice('arrange: ' + e.message); } }, walktest: async () => { const t = Date.now(), ok = await stroll(new Set()); noteVoice(`walk: ${ok ? 'arrived' : 'did not go'} after ${Date.now() - t} ms, stands on screen ${screen.getAllDisplays().findIndex(d => d.id === out?.id) + 1}`); }, calltest: async () => { const t = Date.now(), c = comeBack(); while (flying) await pause(30); noteVoice(`called: ${c ? 'came back' : 'was there'} in ${Date.now() - t} ms, stands on screen ${screen.getAllDisplays().findIndex(d => d.id === display?.id) + 1}`); }, buildtest: () => { const h = buildHelper(), d = path.dirname(wishes.file), fs = require('fs'); if (!h || building) return noteVoice('buildtest: not possible'); try { delete require.cache[require.resolve(h)]; require(h).build({ wish: fs.readFileSync(path.join(d, 'build-try.txt'), 'utf8').slice(0, 1000), step: (n, x) => noteVoice(`buildtest ${n * 25}%: ${x}`), stopped: () => false, done: r => noteVoice('buildtest done, nothing was put in: ' + JSON.stringify(r)), project: path.join(path.dirname(app.getPath('exe')), 'project'), modules: path.join(__dirname, 'node_modules') }); } catch (e) { noteVoice('buildtest: ' + e.message); } }, problems: () => { try { noteVoice('problems: ' + require('fs').readFileSync(path.join(app.getPath('userData'), 'problems.txt'), 'utf8').slice(-5000)); } catch { noteVoice('problems: none'); } }, seen: () => { const t = Date.now(), p = native.programs(); noteVoice(p ? `programs seen: ${p.all.map(HABITS.appName).filter(Boolean).length} with a window, in front ${HABITS.appName(p.front) ? 'known' : 'part of Windows'}, music title ${p.song ? 'yes' : 'no'}, ${Date.now() - t} ms` : 'programs: not possible'); }, winvoices: async () => { try { makeEar(); await earUp; noteVoice('windows voices: ' + await earWin.webContents.executeJavaScript("new Promise(ok => { const f = () => ok(speechSynthesis.getVoices().map(v => v.lang + (v.localService ? '' : ' online')).join(', ')); if (speechSynthesis.getVoices().length) f(); else { speechSynthesis.onvoiceschanged = f; setTimeout(f, 3000); } })")); } catch (e) { noteVoice('voices: ' + e.message); } }, try: async () => { const fs = require('fs'), d = path.dirname(wishes.file), f = path.join(d, 'ai-try.json'), out = []; try { const l = JSON.parse(fs.readFileSync(f, 'utf8')).slice(0, 200); if (!await brain.ready(set.model)) return noteVoice('try: no AI'); for (const x of l) { if (busy) break; const t = Date.now(); let r; try { if (x.file) { const g = await READF(path.join(d, 'try', path.basename(x.file))); r = g.why ? { why: g.why } : x.q ? { text: await SUMM.answer((s, t, o) => brain.once(s, t, o), g.text, x.q, x.file) } : await SUMM.sum((s, t, o) => brain.once(s, t, o), g.text, x.file, { long: !!x.long }); } else r = { say: String(await brain.once(String(x.system), String(x.text), { most: x.most || 200 })) }; } catch (e) { r = { error: e.message }; } out.push({ ...x, ...r, ms: Date.now() - t }); fs.writeFileSync(path.join(d, 'ai-try-answer.json'), JSON.stringify(out, null, 1)); } noteVoice(`try: ${out.length} done`); } catch (e) { noteVoice('try: ' + e.message); } }, newvoice: () => humanTest(), mail: async () => { try { const t = Date.now(), l = await mail.latest({ max: 60 }), a = Date.now() - t, ok = await brain.ready(set.model), t2 = Date.now(), n = ok ? (await brain.weigh(fresh(l).slice(0, 40))).length : -1; noteVoice(`email check: ${mail.boxes().length} inboxes, ${l.length} emails in ${a} ms, newest ${l[0] ? Math.round((Date.now() - l[0].at) / 36e5) + ' h old' : 'none'}, with text ${l.filter(m => mail.text(m)).length}, important ${n} in ${Date.now() - t2} ms`); } catch (e) { noteVoice('email check: ' + e.message); } }, team: async () => { const t = Date.now(), r = await team.ask('What is the capital of Portugal?', { on: n => noteVoice('team check: ' + n) }); noteVoice(`team check: ${r.who || 'nobody'} in ${Date.now() - t} ms, found ${team.who().join(' ')}, ${r.tried.join(', ')}, right: ${/lisbon/i.test(r.text || '')}`); }, gemini: () => helper('gemini', { again: true }), tabs: async () => { const t = Date.now(), r = await tabsRun('list'), l = r.tabs || []; noteVoice(`tabs check: ${r.ok ? `${l.length} pages in ${new Set(l.map(x => x.window)).size} windows (${[...new Set(l.map(x => x.browser))].join(', ')}), ${l.filter(x => x.active).length} active, ${Date.now() - t} ms` : r.why + ' ' + (r.detail || '')}, screens ${JSON.stringify(Object.values(winNumbers(SCREENS.row(screen.getAllDisplays()))))}, ${native.error() || 'no errors'}`); }, voices: () => helper('voices', { again: true, brain, ear, model: set.model, playing: () => busy, rest: () => mouth?.end() }), look: () => logScreen(busy), hear: () => hearTest(), voice: () => voiceTest(), use: () => noteUse(busy ? 'in a game' : 'on the desktop'), restart: () => { updateNew = true; updateAsked = false; }, restartnow: () => politeRestart(), smarter: () => smarter(), test: () => bigTest(), stress: () => stressTest(), stop: () => { demo++; long?.abort(); brain.stop(); } }; let orderT = 0;
// An update waits until he is not needed, and says so first. Otherwise it looks as if he crashed.
let restartT = 0, updateNew = false, updateAsked = false, wasAway = null, tellT = 0;
/** An update is on the disk: at the PC he asks first. When nobody is there, he restarts quietly */
function updateTick() {
  if (Date.now() - tellT < 3000) return; tellT = Date.now(); const idle = require('electron').powerMonitor.getSystemIdleTime(); if (idle > 600) wasAway = true; wasAway ??= false;
  if (updateNew && idle > 300) { updateNew = false; return politeRestart(); } if (busy || idle > 60 || phase !== 'idle' && phase !== 'skip' || asking || mouth?.on || korean?.on) return;
  if (updateNew && !updateAsked && !questions.open) { updateAsked = true; const n = updateNews(), ucard = require('./core/worked').card(n, app.getVersion()); return ask(S('Something new is ready to go into my system, {sir}.'), y => { if (!y) return S('As you wish, {sir}. I shall do it when you are away.'); updateNew = false; setTimeout(() => politeRestart(0), 600); return S('One moment, {sir}.'); }, true, { card: ucard, choices: [] }); }
  if (wasAway && buildersPC) { wasAway = false; const fs = require('fs'), f = path.join(path.dirname(wishes.file), 'alfred-tell.txt'); try { if (!fs.existsSync(f)) return; const t = fs.readFileSync(f, 'utf8').replace(/\s+/g, ' ').trim().slice(0, 400); fs.unlinkSync(f); if (t) { finished(S('Welcome back, {sir}. I have a reminder for you.')); reply(S(t)); } } catch (e) { logErr('tell: ' + e.message); } }
}
let ownReady = false, selfT = 0, selfWork = 0, selfAway = false, selfStart = Date.now();
/** What he does by himself. The work and the words: core/self.js. He speaks up only when somebody is at the PC and nothing else goes on */
function selfTick() {
  if (!self || Date.now() - selfT < 15000 || set.step < FIRST.length) return; selfT = Date.now(); fixedNews();
  try {
    const idle = require('electron').powerMonitor.getSystemIdleTime(), rest = !busy && !building && !asking && !teamBusy && !reading && !mouth?.on && !korean?.on && (phase === 'idle' || phase === 'skip'); if (idle > 600) selfAway = true; if (!rest) return;
    if (idle > 300) sumUp();
    if (idle > 1200 && !set.built && set.online !== false && buildHelper()) { const w = self.lesson(wishes.open.filter(x => !SKILL.never(x.text) && !secret(x.text)), Date.now() - 30 * 864e5); if (w) { self.tried(w); return buildSkill(w.text, true); } }
    if (idle > 1800 && !updateNew) { const n = reminders.nextAt(); if (!n || n - Date.now() > 3e5) { const why = self.tired({ up: Date.now() - selfStart, mb: app.getAppMetrics().reduce((a, p) => a + (p.memory?.workingSetSize || 0), 0) / 1024 }); if (why) { noteVoice('own restart ' + why); return politeRestart(0, S('I took a short rest, {sir}.')); } } }
    if (idle > 60 || questions.open || questions.cur || current || talk.pending || chatOpen && idle < 20 || !chatOpen && Date.now() - chatShut < 6e4) return;
    const back = selfAway, h = new Date().getHours(); selfAway = false; if (h < 8 || h > 22) { if (back) selfAway = true; return; } if (Date.now() < self.d.still) return;
    if (set.built?.own && (ownReady || back && !set.built.told)) { ownReady = false; set.built.told = true; saveSet(); return offerBuilt(); }
    if (back || Date.now() - selfWork > 6e5) { selfWork = Date.now(); if (!self.tidy(todo)) self.prepare({ events: calendar ? calendar.between(new Date(), new Date(Date.now() + 3 * 864e5)) : [], reminders: reminders.list(), add: (e, early) => { const i = reminders.add(`${e.title} at ${hhmm(e.start)}`, +e.start - early * 6e4); i.event = { uid: e.uid, at: +e.start, early }; reminders.save(); return () => reminders.remove(i.id); } }); push(); }
    if (talk.manner.low < Date.now() && learnedOne()) return;
    neaten().catch(e => logErr('neaten: ' + e.message));
    if (journal && set.goalDay !== iso(new Date()) && self.on('character') && !talk.manner.d.off) { const g = require('./core/goal').tell(journal.d.trouble, new Date(), { used: (journal.l || []).some(x => x.me), first: !set.goalDay }); if (g) { set.goalDay = iso(new Date()); saveSet(); self.say('goal', g); } }
    self.remark(!talk.manner.d.off && Date.now() > talk.manner.low && !talk.manner.heavy?.(new Date()));
    const x = self.tell(back); if (!x) { if (back && self.d.queue.length) selfAway = true; return; } const t = S(x.text); if (x.undo.length) talk.did('that is as it was', () => { for (const f of x.undo) f(); self.note('You did not want that, so I put it back.'); push(); }); if (t.length > 110) appear(S('A word, {sir}, when you have a moment.'), 6); else appear(t, 7); reply(t);
  } catch (e) { logErr('self: ' + e.message); }
}
const mouthSpeaking = () => !!(mouth && (mouth.on || mouth.busy || mouth.queue?.length || mouth.sound?.length));
async function restartAfterSpeech(maxMs = 12000) {
  const deadline = Date.now() + maxMs;
  if (aloud()) {
    await pause(350);
    while (mouthSpeaking() && Date.now() < deadline) await pause(100);
    await pause(350);
  } else {
    await pause(900);
  }
  if (store) store.save('chat', chatLog);
  app.relaunch(); app.quit();
}
function politeRestart(since = Date.now(), why = '') {
  clearTimeout(restartT);
  const hardBusy = () => asking || held || !['idle', 'skip'].includes(phase) || reporting || mouthSpeaking() || reading || teamBusy || checking || flying || long || jobs.view().some(j => j.state === 'busy');
  if (busy) { restartT = setTimeout(() => politeRestart(Date.now(), why), 20000); return; }
  if (hardBusy()) { restartT = setTimeout(() => politeRestart(Date.now(), why), 3000); return; }
  const softWait = chatOpen || Date.now() - chatShut < 15000;
  if (softWait && Date.now() - since < 9e5) { restartT = setTimeout(() => politeRestart(since, why), 3000); return; }
  if (shown && !why) words(S('Updating myself, {sir}. Back in a few seconds.'), 4);
  restartT = setTimeout(() => {
    if (busy || hardBusy()) { politeRestart(Date.now(), why); return; }
    if (!why) self?.note('I restarted with something new in me.'); chatLog.push([why || S('I updated myself, {sir}. I am back.'), 0]);
    if (store) store.save('chat', chatLog);
    app.relaunch(); app.quit();
  }, shown ? 4500 : 500);
}
function announceWarn(msg) {
  const t = S(msg);
  reply(t, { mute: true, noNote: true });
  if (!busy) {
    appear(t, 8);
    if (mayStart()) mouth.on ? mouth.add(t, true) : speak(t);
  }
}
function orders() { if (Date.now() - orderT < 5000 || !wishes || set.orders === false || !isDev()) return; orderT = Date.now(); const f = path.join(path.dirname(wishes.file), 'alfred-do.txt'), fs = require('fs'); try { if (!fs.existsSync(f)) return; const raw = fs.readFileSync(f, 'utf8'); fs.unlinkSync(f); const p = require('./core/warnorder').parseOrder(raw, ORDERS); fs.appendFileSync(path.join(path.dirname(f), 'alfred-did.txt'), `${new Date().toLocaleString('en-GB')} ${p.kind === 'order' ? 'started: ' + p.name : p.kind === 'warn' ? 'started: warn' : 'refused an unknown word'}\n`); if (p.kind === 'order') ORDERS[p.name](); else if (p.kind === 'warn') announceWarn(p.text); } catch (e) { logErr('order: ' + e.message); } }
let warmT = 0, loading = false; const warmUp = () => { if (set.model === 'off' || busy || Date.now() - warmT < 6e4) return; warmT = Date.now(); const t0 = Date.now(), cold = !brain.awake; loading = cold; push(); brain.warm(set.model, sir()).then(ok => { loading = false; push(); if (cold && ok) noteVoice(`AI loaded in ${((Date.now() - t0) / 1000).toFixed(1)} s`); menu(); showSettings(); }); };
// Everything he needs for a quick answer is loaded before he is asked: a moment after the start, and after a game.
let getT = 0; const getReady = (ms = 6000) => { clearTimeout(getT); getT = setTimeout(() => { if (busy || process.env.ALFRED_TEST) return; shareCard(); warmUp(); if (set.talk !== false) { if (!humanActive()) ear.ready().catch(() => {}); makeEar(); } if (set.aloud !== 'never') { if (!humanActive()) mouth.ready(); makeEar(); } }, ms); };
// ---------- opening programs, websites and folders ----------
// Only what is in the Start menu, on his list of websites, or what the user has shown him. Never a command or a file from elsewhere.
let calendar = null, apps = []; const cp = require('child_process');
function findApps() { if (process.platform !== 'win32') return; cp.execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-StartApps | Select-Object Name, AppID | ConvertTo-Json -Compress'], { windowsHide: true, timeout: 30000, maxBuffer: 4e6 }, (e, o) => { try { const l = [].concat(JSON.parse(o)).filter(a => a.Name && a.AppID).map(a => ({ name: a.Name, id: a.AppID })); if (l.length) { apps = l; store.save('apps', apps); noteVoice(`${apps.length} programs known, calendar files ${calendar.files().length}`); } } catch (x) { logErr('programs: ' + (e?.message || x.message)); } }); }
const CODE = () => [path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Microsoft VS Code', 'Code.exe'), 'C:\\Program Files\\Microsoft VS Code\\Code.exe'].find(f => require('fs').existsSync(f));
/** Opens one known thing. Returns the words for it, or null when it is gone. */
function launchIt(x) {
  const fs = require('fs'), big = n => /^[a-z]/.test(n) ? n[0].toUpperCase() + n.slice(1) : n, fail = e => { if (e) { logErr('open: ' + e); answer(`That did not open, {sir}. Perhaps it has moved.`); } };
  if (x.url) { if (!/^https?:\/\//.test(x.url)) return null; if (!process.env.ALFRED_TEST) shell.openExternal(x.url).catch(e => fail(e.message)); return x.q ? `Looking for ${x.q}, {sir}.` : `Opening ${big(x.name || x.site)}, {sir}.`; }
  if (x.path) { if (!fs.existsSync(x.path)) return null; const dir = fs.statSync(x.path).isDirectory(), code = dir && ['composer.json', 'package.json', '.git', 'artisan', '.vscode'].some(f => fs.existsSync(path.join(x.path, f))) && CODE(); if (!process.env.ALFRED_TEST) { if (code) cp.spawn(code, [x.path], { detached: true, stdio: 'ignore' }).on('error', e => fail(e.message)).unref(); else shell.openPath(x.path).then(fail); } return `Opening ${x.name}${code ? ' in VS Code' : ''}, {sir}.`; }
  if (x.builtin) { goHome(x.name).catch(e => logErr('home: ' + e.message)); if (!process.env.ALFRED_TEST) cp.execFile(x.builtin, [], { windowsHide: false }, () => {}); return `Opening ${big(x.name)}, {sir}.`; }
  goHome(x.name).catch(e => logErr('home: ' + e.message)); if (x.id && !process.env.ALFRED_TEST) cp.execFile('explorer.exe', ['shell:AppsFolder\\' + x.id], { windowsHide: true }, () => {}); return `Opening ${big(x.name)}, {sir}.`;
}
/** Asks a program to close, as the X does, so it can still ask to save. Websites are pages in the browser and stay. */
// One page in the browser. A small script of Windows' own accessibility tools finds the tab by its name; nothing inside a page is read.
const tabsRun = (mode, more = []) => new Promise(ok => cp.execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'win', 'tabs.ps1'), '-Mode', mode, ...more], { windowsHide: true, timeout: 20000, encoding: 'utf8', maxBuffer: 4e6 }, (e, o) => { try { ok(JSON.parse(String(o).replace(/^\ufeff/, '').trim().split(/\r?\n/).at(-1))); } catch { ok({ ok: false, why: 'error', detail: String(e?.message || o).slice(0, 200) }); } }));
let tabTool = tabsRun;
async function closePage(q) {
  const quiet = { noteText: '[Browser page, info only]' }, name = q.name ? q.name[0].toUpperCase() + q.name.slice(1) : '', r = await tabTool('list'); if (!r.ok) { logErr('tabs: ' + r.why + ' ' + (r.detail || '')); return answer('I could not look at your browser just now, {sir}.'); }
  const tabs = r.tabs || []; if (!tabs.length) return answer('I do not see a browser page open, {sir}.');
  const hit = q.current && q.name ? (TABS.match(q.name, tabs.filter(t => t.active)) || TABS.match(q.name, tabs)) : q.current ? { one: tabs.find(t => t.active) } : TABS.match(q.name, tabs); if (!hit || !hit.one && !hit.many) return answer(q.current && !q.name ? 'I cannot tell which page is open, {sir}.' : `I do not see ${name} open in your browser, {sir}.`);
  if (hit.one) return shutTab(hit.one);
  const l = hit.many.slice(0, 5), names = l.map((t, i) => `${i + 1}. ${TABS.speak(t.title)}`); talk.pending = x => { const y = x.toLowerCase().replace(/[.!?]+$/, ''); if (cancels(y)) return { say: 'As you wish, {sir}.' }; const one = TABS.choose(x, l, names); if (!one) return null; shutTab(one); return { say: '', act: 'later' }; };
  return answer(`I see ${hit.many.length} of them, {sir}. Which one shall I close?`, { choices: names, ...quiet });
}
async function shutTab(t) {
  const r = await tabTool('close', ['-Id', t.id]); if (!r.ok) { logErr('tab: ' + r.why + ' ' + (r.detail || '')); return answer(r.why === 'last' ? 'That is the last page, {sir}. Closing it would close the whole browser, so I leave it open.' : r.why === 'gone' ? 'That page is not there any more, {sir}.' : 'I could not close that page safely, {sir}, so I left it alone.'); }
  talk.did('the page is open again', () => { tabTool('reopen', ['-Window', r.window]); }); return answer(`Closed, {sir}: ${TABS.speak(t.title)}.`, { noteText: '[A browser page was closed]' });
}
function closes(what) {
  const r = look(what, { apps, places: {} }), one = r?.one; if (!one) return r?.many ? { say: `Which one, {sir}: ${r.many.map(a => a.name).join(' or ')}?` } : null; if (one.url) { closePage({ name: one.name }); return { say: '', act: 'later' }; }
  const n = one.name.replace(/[^\p{L}\p{N} .+-]/gu, ''), ps = `$n = '${n}'; $k = $n -replace '[^\\p{L}\\p{N}]',''; $l = @(Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and (($_.ProcessName -replace '[^\\p{L}\\p{N}]','') -eq $k -or $_.Description -eq $n -or $_.MainWindowTitle -eq $n -or $_.MainWindowTitle.EndsWith('- ' + $n)) }); $l | ForEach-Object { [void]$_.CloseMainWindow() }; $l.Count`;
  if (!process.env.ALFRED_TEST) cp.execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 15000 }, (e, o) => { if (e || !parseInt(o, 10)) answer(`I do not see ${one.name} open, {sir}.`); }); return { say: `Closing ${one.name}, {sir}.` };
}
/** Names of the programs that have a window. Titles of windows are never read out: they can be private. */
const running = () => new Promise(ok => process.env.ALFRED_TEST ? ok(['Thunderbird', 'Firefox']) : cp.execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle } | ForEach-Object { if ($_.Description) { $_.Description } else { $_.ProcessName } }"], { windowsHide: true, timeout: 15000, encoding: 'utf8' }, (e, o) => ok(e ? null : [...new Set(o.split(/\r?\n/).map(x => x.trim()).filter(x => x && !/^(?:alfred|textinputhost|microsoft text input|windows (?:shell experience|input experience)|settings$)/i.test(x)))])));
async function whatRuns(name) {
  const l = await running(); if (!l) return answer('I could not look at the programs just now, {sir}.');
  if (!name) return answer(l.length ? `${l.length === 1 ? 'One program is' : `${l.length} programs are`} open, {sir}: ${l.slice(0, 12).join(', ')}.` : 'I see no open programs, {sir}.');
  const c = x => x.toLowerCase().replace(/[^a-z0-9]/g, ''), hit = l.find(x => c(x).includes(c(name)) || c(name).includes(c(x))), full = look(name, { apps, places: {} })?.one?.name || name; if (hit) return answer(`Yes, {sir}. ${full[0].toUpperCase() + full.slice(1)} is open.`);
  talk.pending = x => yesNo(x) === true ? opens(name) : yesNo(x) === false ? { say: 'As you wish, {sir}.' } : null; return answer(`No, {sir}. Shall I open ${full}?`, { choices: ['Yes', 'No'] });
}
function opens(what, sure = true, then = null) {
  if (typeof what === 'object') return { say: launchIt(what) }; const o = { apps, places: set.places || {} }, both = String(what).split(/\s+and\s+/i), many = both.length > 1 && !look(what, o)?.one ? both.map(b => look(b, o)?.one) : null; if (many?.length && many.every(Boolean)) { const l = many.map(launchIt); return { say: `Opening ${many.map(m => m.name[0].toUpperCase() + m.name.slice(1)).join(' and ')}, {sir}.` }; }
  const r = look(what, o); if (r?.many) { talk.pending = (x, y) => { const z = y.replace(/\b(?:the|one|please|number)\b/g, ' ').replace(/\s+/g, ' ').trim(), n = /\b(?:first|1)\b/.test(y) || /^(?:number )?one$/.test(y) ? 0 : /\b(?:second|2|two)\b/.test(z) ? 1 : /\b(?:third|3|three)\b/.test(z) ? 2 : /\blast\b/.test(z) ? r.many.length - 1 : -1, hit = z ? r.many.filter(a => z.split(' ').every(q => a.name.toLowerCase().includes(q))) : [], one = r.many.find(a => a.name.toLowerCase() === y) || (n >= 0 ? r.many[n] : hit.length === 1 ? hit[0] : null); return one ? { say: launchIt(one) } : null; }; return { say: 'Which one, {sir}?', choices: r.many.map(a => a.name) }; }
  if (r?.guess) { const x = r.one; talk.pending = y => { const z = yesNo(y); return z === null ? null : { say: z ? launchIt(x) || 'I cannot find it any more, {sir}.' : 'As you wish, {sir}.' }; }; return { say: `Did you mean ${x.name}, {sir}?`, choices: ['Yes', 'No'] }; }
  const said = r?.one && launchIt(r.one); if (said) { if (then === 'play') { setTimeout(() => native.press('play'), 6000); return { say: 'Some music, {sir}. One moment.' }; } return { say: said }; } if (!sure) return null; const name = require('./core/open').clean(what); if (!name || name.length > 40 || name.split(' ').length > 5) return null;
  return { say: r?.one ? `I cannot find ${name} any more, {sir}. What is it?` : `I do not know \u201c${name}\u201d yet, {sir}. What is it?`, choices: ['A folder or project', 'A program', 'A website', 'Never mind'], learn: name };
}
const keep = (name, x) => { set.places = { ...(set.places || {}), [name]: x }; saveSet(); const s = launchIt({ name, ...x }); answer(s ? `I shall remember that, {sir}. ${s}` : 'I could not open that, {sir}.'); };
async function pick(name, kind) { const r = await dialog.showOpenDialog({ title: `Show Alfred: ${name}`, properties: [kind === 'folder' ? 'openDirectory' : 'openFile'], ...(kind === 'program' ? { filters: [{ name: 'Programs', extensions: ['exe', 'lnk'] }] } : {}) }); if (r.canceled || !r.filePaths[0]) return answer('As you wish, {sir}.'); keep(name, { path: r.filePaths[0] }); }

// ---------- the online AI team ----------
// Only when the user asks for it. The question goes out and nothing else: no memories, reminders or emails.
const SHARE = require('./core/share'), team = new Team(); let lastAsk = null, sayNo = 0, teamBusy = false;
function syncTeamConfig() {
  if (!set) return;
  team.configure({ customPaths: AIS.cleanCustom(set.aiCustom), enabled: AIS.cleanEnabled(set.aiEnabled), preferred: AIS.cleanPreferred(set.aiFirst) });
}
async function connectAI() {
  const r = await dialog.showOpenDialog({ title: 'Connect an AI tool (Claude, Gemini, Codex, or Copilot)', properties: ['openFile'], filters: [{ name: 'AI CLI programs', extensions: ['exe', 'cmd', 'bat'] }] });
  if (r.canceled || !r.filePaths[0]) return;
  const picked = r.filePaths[0], kind = AIS.detectKind(picked);
  if (!kind) return answer('That does not look like a Claude, Gemini, Codex, or Copilot program, {sir}. Please pick one of those.');
  set.aiCustom = { ...AIS.cleanCustom(set.aiCustom), [kind]: picked };
  set.aiEnabled = { ...AIS.cleanEnabled(set.aiEnabled), [kind]: true };
  syncTeamConfig(); saveSet();
  answer(`Connected ${AIS.LABELS[kind]}, {sir}.`);
}
const clearAsk = () => { lastAsk = null; sayNo++; };
const teamProviderOf = name => ({ gemini: 'gemini', claude: 'claude', chatgpt: 'codex', codex: 'codex', copilot: 'copilot' })[String(name || '').toLowerCase().trim()] || null;
async function followUpTeam(lid, text) {
  if (!teamLog || !text) return;
  const item = teamLog.get(lid);
  if (!item || item.state === 'wait') return;
  if (set.online === false) { teamLog.followUp(lid, text); teamLog.got(lid, { state: 'none', why: 'The online team is switched off in Settings.' }); showTeam(lid); return; }
  if (secret(text)) { teamLog.followUp(lid, text); teamLog.got(lid, { state: 'none', why: 'That looked private, so Alfred did not send it.' }); showTeam(lid); return; }
  if (teamBusy) return;
  const whoPref = teamProviderOf(item.who);
  const avail = team.who(whoPref);
  if (!avail.length) { teamLog.followUp(lid, text); teamLog.got(lid, { state: 'none', why: 'No online AI is connected on this PC.' }); showTeam(lid); return; }
  if (!teamLog.followUp(lid, text)) return;
  teamBusy = true;
  const prompt = teamLog.contextPrompt(lid);
  const id = jobs.start(T(`Replying to ${item.who || 'the AI team'}`), { kind: 'team' }), me = demo;
  showTeam(lid); push();
  try {
    const r = await team.ask(prompt, { first: whoPref, on: n => { const j = jobs.get(id); if (j) j.name = 'Asking ' + n; teamLog?.asking(lid, n); showTeam(lid); push(); } });
    teamLog?.got(lid, r.text ? { text: r.text, who: r.who } : { state: me !== demo || r.stopped ? 'stopped' : 'none', why: (r.tried || []).join('\n') });
    showTeam(lid);
    if (me !== demo || r.stopped) { jobs.fail(id, 'Stopped'); push(); return; }
    if (!r.text) { jobs.fail(id, 'No answer'); push(); logErr('team follow-up: ' + (r.tried || []).join(', ')); return; }
    jobs.finish(id); push();
    if (!teamWin || teamWin.isDestroyed() || !teamWin.isVisible()) finished(S(`${r.who || 'The AI team'} replied in your thread, {sir}.`));
  } catch (e) {
    teamLog?.got(lid, { state: 'none', why: e.message || 'No answer' });
    showTeam(lid); jobs.fail(id, 'No answer'); push(); logErr('team follow-up: ' + e.message);
  } finally {
    teamBusy = false;
  }
}
function buildFromThread(lid) {
  if (!isDev() || !teamLog) return;
  const item = teamLog.get(lid);
  if (!item || item.state === 'wait') return;
  const spec = teamLog.buildSpec(lid);
  if (!spec) return;
  if (!teamLog.followUp(lid, 'Build & test this change safely on a copy first.')) return;
  showTeam(lid);
  const label = item.who || 'Builder';
  buildSkill(spec, false, {
    onDone: r => {
      if (r?.ok) {
        teamLog.got(lid, { text: `Changes ready! ${r.plan.replace(/[.\s]*$/, '.')} Click "Restart now" in Alfred's chat to apply.`, who: label, state: 'ok' });
      } else {
        const why = r?.big ? `Too big for one auto-build: ${r.big}` : r?.busy ? 'Another build is already running.' : r?.stopped ? 'Build was stopped.' : 'Could not finish safely — nothing was changed.';
        teamLog.got(lid, { state: r?.stopped ? 'stopped' : 'none', why, who: label });
      }
      showTeam(lid);
    }
  });
}
async function askTeam(who, q) {
  if (set.online === false) return answer('The online team is switched off in my settings, {sir}.');
  const prev = q ? null : reuseAsk(lastAsk); lastAsk = null; const ask = q || prev;
  if (!ask) return answer('What shall I ask them, {sir}?', { choices: ['Never mind'] }), (talk.pending = x => cancels(x) ? { say: 'As you wish, {sir}.' } : { say: '', act: 'team', who, q: x }), undefined;
  if (secret(ask)) return answer('There is something private in that, {sir}, so I shall not send it.'); if (teamBusy) return answer('They are still busy with your last question, {sir}.'); const l = team.who(who); if (!l.length) return answer('I found no online AI on this PC, {sir}.');
  if (!q && isPersonal(ask)) return answer(`I would send: \u201c${ask}\u201d. Shall I, {sir}?`, { choices: ['Yes', 'No'] }), (talk.pending = x => { const y = yesNo(x); return y === true ? { say: '', act: 'team', who, q: ask } : y === false || cancels(x) ? { say: 'As you wish, {sir}.' } : null; }), undefined;
  teamBusy = true; const loud = byVoice, id = jobs.start(T('Asking the AI team'), { kind: 'team' }), me = demo, lid = teamLog?.sent(ask); showTeam(); push(); answer(`I am asking the AI team, {sir}: \u201c${ask.length > 90 ? ask.slice(0, 88) + '\u2026' : ask}\u201d. You can go on meanwhile.`);
  try { const r = await team.ask(ask, { first: who, on: n => { const j = jobs.get(id); if (j) j.name = 'Asking ' + n; teamLog?.asking(lid, n); showTeam(); push(); } }); teamLog?.got(lid, r.text ? { text: r.text, who: r.who } : { state: me !== demo || r.stopped ? 'stopped' : 'none', why: (r.tried || []).join('\n') }); showTeam(); if (me !== demo || r.stopped) { jobs.fail(id, 'Stopped'); return push(); } if (!r.text) { jobs.fail(id, 'No answer'); push(); logErr('team: ' + r.tried.join(', ')); byVoice = loud; return reply(S(`None of them answered, {sir}. ${r.tried.join('. ')}.`)); }
    jobs.finish(id); push(); if (!chatOpen) finished(S(`The AI team has answered, {sir}.`)); byVoice = loud; if (!busy) await spoken(); reply(`The AI team says: ${r.text}`); leaveSoon(45); teamCame(lid); } catch (e) { teamLog?.got(lid, {}); showTeam(); jobs.fail(id, 'No answer'); push(); logErr('team: ' + e.message); reply(S('That went wrong, {sir}. Please try again.')); } finally { teamBusy = false; }
}
// A part of this chat for the team. He shows the exact text, and only a clear yes sends it.
async function shareChat(r) {
  if (set.online === false) return answer('The online team is switched off in my settings, {sir}.');
  const x = SHARE.pick(chatLog, r.about); if (!x.n) return answer(r.about ? `I find nothing about ${r.about} in our chat that I may send, {sir}.` : 'There is nothing in our chat that I may send, {sir}.');
  const loud = aloud(); lastUser = ''; talk.pending = t => { const y = yesNo(t); return y === true ? { say: '', act: 'team', who: r.who, q: SHARE.question(x.text) } : y === false || cancels(t) ? { say: 'As you wish, {sir}. Nothing was sent.' } : null; };
  await spoken(0, true); reply(S(SHARE.preview(x)), { choices: ['Yes', 'No'], mute: true, noNote: true }); if (loud) speak(S('The text is in the chat, {sir}. Shall I send it?'));
}
// The window with everything that was sent to the team and what came back: core/teamlog.js, ui/team.*
let teamT = 0, teamIn = false, teamSize = null, teamSetting = false; const teamName = () => set.teamName || 'online team';
const showTeam = (open = null) => { if (!teamWin || teamWin.isDestroyed() || !teamLog) return; try { teamWin.webContents.send('team', { ...teamLog.view(teamName(), open), pin: !!teamWin.pinned, canBuild: !!buildHelper() && !building }); } catch (e) { logErr('team window: ' + e.message); } };
/** self: it came by itself. Then it never takes the keyboard, and closes after two minutes when nobody touched it */
function openTeam(open = null, self = false, opt = null) {
  if (busy || !teamLog) return; clearTimeout(teamT); const wantBox = opt?.box || null, wantPin = opt?.pin === true;
  const wait = () => { clearTimeout(teamT); if (teamWin && !teamWin.pinned) teamWin.byItself = true; teamT = setTimeout(() => { if (teamWin && !teamWin.isDestroyed() && teamWin.byItself && !teamWin.pinned) teamIn || mouth?.on ? wait() : teamWin.close(); }, 12e4); }, front = w => { if (wantPin) { w.pinned = true; w.byItself = false; clearTimeout(teamT); w.setAlwaysOnTop(true, 'floating'); if (w.isMinimized()) w.restore(); w.showInactive(); w.moveTop(); return; } if (!self) { w.byItself = false; return toFront(w); } if (!w.isVisible()) { w.frontAt = Date.now(); w.setAlwaysOnTop(true, 'floating'); w.showInactive(); w.moveTop(); setTimeout(() => { if (!w.isDestroyed() && !w.pinned) w.setAlwaysOnTop(false); }, 1500); wait(); } else if (w.byItself && !w.pinned) wait(); };
  if (teamWin && !teamWin.isDestroyed()) { if (wantPin) { teamWin.pinned = true; teamWin.byItself = false; clearTimeout(teamT); } if (!teamWin.isReady) { self = teamWin.wantSelf = teamWin.wantSelf && self; const w = teamWin; w.readyFor = () => { w.isReady = true; if (wantBox) { teamSetting = true; placeWin(w, wantBox); teamSetting = false; } showTeam(open); front(w); }; return; } if (wantBox) { teamSetting = true; placeWin(teamWin, wantBox); teamSetting = false; } else if (!self && !teamWin.pinned) { teamSetting = true; placeWin(teamWin, boxAt(teamWin.getBounds().width, teamWin.getBounds().height)); teamSetting = false; } showTeam(open); return front(teamWin); }
  teamIn = false; const box = wantBox || boxAt(teamSize?.width || 880, teamSize?.height || 520), w = teamWin = new BrowserWindow(opts({ ...box, title: 'Online team', skipTaskbar: false, icon: img({ colour: 'white', back: true }), transparent: false, backgroundColor: '#111317', thickFrame: true, hasShadow: true, roundedCorners: true, resizable: true, minWidth: 420, minHeight: 240 })); teamSetting = true; placeWin(w, box); teamSetting = false; w.setMenu(null); w.wantSelf = self; w.pinned = wantPin; w.readyFor = () => { w.isReady = true; showTeam(open); front(w); }; const used = () => { if (!w.isDestroyed()) { w.byItself = false; clearTimeout(teamT); } }; w.on('focus', used); w.on('will-move', used); w.on('will-resize', used); w.on('blur', () => { if (!w.isDestroyed() && w.pinned && !busy) setTimeout(() => { if (!w.isDestroyed() && w.pinned && !busy) { w.setAlwaysOnTop(true, 'floating'); w.moveTop(); } }, 120); }); w.on('moved', () => applyDock(w, 'move')); w.on('resized', () => applyDock(w, 'resize')); w.on('resize', () => { if (!teamSetting && !dockBusy && !wantBox && w.isVisible() && !w.isDestroyed()) { const b = w.getBounds(); teamSize = { width: b.width, height: b.height }; } if (!teamSetting && !dockBusy) scheduleDock(w, 'resize'); }); w.loadFile(page('team.html')); w.on('closed', () => { if (teamWin === w) { teamWin = null; clearTimeout(teamT); } });
}
/** An answer came back: show it, unless he has switched the small pop-ups off */
const teamCame = id => { if (id && !LOOKS.state(set.look).popOff) openTeam(id, true); };
// ---------- emails: read on this PC, by his own AI only ----------
let mail = null, inbox = [], lastMail = null; const fresh = l => { const n = l[0]?.at || 0, w = l.filter(m => n - m.at < 7 * 864e5); return w.length ? w : l; }; const ago = t => { const d = new Date(t), n = new Date(), k = Math.round((new Date(n).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5), h = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; return k <= 0 ? `today at ${h}` : k === 1 ? `yesterday at ${h}` : longDate(d); };
let grouped = [], groupedAll = [], groupedDays = null; // the groups he showed last
async function mailGroups(r) {
  const list = (l, i) => `${i + 1}. ${l.from}: ${l.subject}, ${ago(l.at)}`, note = '[Email list, info only] ';
  if (r.op === 'group') { const g = grouped.find(x => x.name === r.name); if (!g) return answer(`Nothing is in \u201c${r.name}\u201d, {sir}.`); inbox = g.list; talk.mailAt = talk.groupsAt = Date.now(); const out = S(`${g.name}, {sir}:\n${g.list.slice(0, 8).map(list).join('\n')}${g.list.length > 8 ? `\nAnd ${g.list.length - 8} older.` : ''}${g.name === 'Suspicious' ? '\nPlease do not click anything in them.' : ''}`); return reply(out, { choices: ['Read the first one', 'Show the groups'], noteText: note + g.name }); }
  if (r.back && grouped.length) { inbox = groupedAll; talk.mailAt = talk.groupsAt = Date.now(); return reply(S(GROUPS.tell(grouped, groupedDays)), { choices: grouped.slice(0, 5).map(g => g.name), noteText: note + 'in groups' }); }
  const { all: l, days } = await pickMail(mail, { ...r, max: 200 }, set.mailDays); if (!l.length) { grouped = []; groupedAll = []; groupedDays = null; return answer(`No emails ${r.days === 1 ? 'today' : 'lately'}, {sir}. I only see what Thunderbird has fetched.`); }
  grouped = GROUPS.groups(l); groupedAll = l; groupedDays = days; inbox = l; talk.mailAt = talk.groupsAt = Date.now(); return reply(S(GROUPS.tell(grouped, days)), { choices: grouped.slice(0, 5).map(g => g.name), noteText: note + 'in groups' });
}
async function readMail(r) {
  if (!mail.there) return answer('I found no Thunderbird inbox on this PC, {sir}.'); const T0 = Date.now(), style = set.mailStyle || 'titles', row = (m, i) => require('./core/mailstyle').formatRow(m, i, style, ago), by = (m, w) => w.toLowerCase().split(/\s+/).every(x => (m.from + ' ' + m.mail).toLowerCase().includes(x));
  try {
    if (r.op === 'groups' || r.op === 'group') return await mailGroups(r);
    if (r.op === 'read') { let m = r.who ? null : r.n === 0 && lastMail ? lastMail : inbox[(r.n || 1) - 1]; if (!m) { const l = await mail.latest({ max: r.who ? 200 : 40 }); m = r.who ? l.find(x => by(x, r.who)) : l[(r.n || 1) - 1]; } if (!m) return answer(r.who ? `I see no recent email from ${r.who}, {sir}.` : 'I do not have that one, {sir}.'); lastMail = m; const text = mail.text(m); if (!text) return answer(`${m.from}, ${ago(m.at)}: ${m.subject}. There is no text in it that I can read, {sir}.`); if (set.model === 'off' || !await brain.ready(set.model)) return answer(`${m.from}, ${ago(m.at)}: ${m.subject}. ${text.slice(0, 400)}`); if (shown) thinking(true); const d = await brain.digest(m, text, { style: r.style || 'short' }); thinking(false); talk.mailAt = Date.now(); const out = `${m.from}, ${ago(m.at)}. ${d || m.subject}`; return reply(out, { ...(r.style === 'expand' ? {} : { choices: ['Expand it'] }), noteText: '[Email summary, info only] ' + out }); }
    const { all, newest } = await pickMail(mail, r, set.mailDays), l = r.who ? all.filter(m => by(m, r.who)) : all, old = newest && Date.now() - newest.at > 12 * 36e5 ? ` The newest one here is from ${ago(newest.at)}. Thunderbird must be open to fetch new ones.` : ''; if (!l.length) return answer(r.who ? `Nothing recent from ${r.who}, {sir}.` : `No emails ${r.days === 1 ? 'today' : 'lately'}, {sir}.${old || ' I only see what Thunderbird has fetched.'}`);
    if (r.op === 'important') { if (set.model === 'off' || !await brain.ready(set.model)) return answer('I need my local AI to sort them, {sir}, and it is not running.'); if (shown) thinking(true); const top = await brain.weigh(l.slice(0, 40)); thinking(false); inbox = top.length ? top : l; talk.mailAt = Date.now(); if (top.length) showPeek(PEEK.mails('Important emails', top, ago, new Date()), false, top); const seen = Math.min(fresh(l).length, 40); noteVoice(`emails: ${seen} sorted in ${Date.now() - T0} ms`); const out = S(top.length ? `${top.length === 1 ? 'One looks' : ['', '', 'Two', 'Three', 'Four', 'Five', 'Six'][top.length] + ' look'} important, {sir}.\n${top.map(row).join('\n')}\n${(k => k > 1 ? `The other ${k} can wait.` : k === 1 ? 'The other one can wait.' : '')(seen - top.length)}${old}` : `None of the last ${seen} looks important, {sir}.${old}`); return reply(out, { ...(top.length ? { choices: ['Read the first one'] } : {}), noteText: '[Email list, info only] ' + out }); }
    const show = Math.min(20, Math.max(1, r.count || 5)), peekN = Math.max(12, show);
    inbox = l.slice(0, show); talk.mailAt = Date.now(); showPeek(PEEK.mails(r.who ? `From ${l[0].from}` : 'Newest emails', l.slice(0, peekN), ago, new Date()), false, l.slice(0, peekN)); const out = S(`${r.who ? `From ${l[0].from}` : 'The newest'}, {sir}:\n${inbox.map(row).join('\n')}${old}`); return reply(out, { choices: r.who ? ['Read the first one'] : ['Any important ones?', 'Read the first one'], noteText: '[Email list, info only] ' + out });
  } catch (e) { thinking(false); logErr('emails: ' + e.message); return answer('I could not read your emails just now, {sir}.'); }
}

// The second half of "add milk to my list and open YouTube": waits until the first half is done and said.
async function afterThat(t) { const l = [].concat(t); while (l.length) { await pause(gather ? 250 : 900); for (let i = 0; i < 300 && (mouth?.on || asking || reading || flying || talk.pending || questions.cur); i++) await pause(400); if (busy || talk.pending || questions.cur) { if (!busy) logErr('several: ' + l.length + ' left out'); return; } const x = l.shift(); talk.multi = true; try { await said(x); } finally { talk.multi = false; } } }
/** Free space, memory and how hard the processor works, in one or two sentences. */
async function pcHealth() {
  const os = require('os'), gb = n => n / 2 ** 30, sum = () => os.cpus().reduce((a, c) => { const v = Object.values(c.times).reduce((x, y) => x + y, 0); return [a[0] + v - c.times.idle, a[1] + v]; }, [0, 0]), a = sum(); await pause(700); const b = sum(), cpu = b[1] > a[1] ? Math.round((b[0] - a[0]) / (b[1] - a[1]) * 100) : 0, mem = Math.round((1 - os.freemem() / os.totalmem()) * 100);
  let free = null, all = null; try { const s = require('fs').statfsSync(process.env.SystemDrive ? process.env.SystemDrive + '\\' : '/'); free = gb(s.bavail * s.bsize); all = gb(s.blocks * s.bsize); } catch (e) { logErr('health: ' + e.message); }
  const bad = [free !== null && free < Math.max(20, all * .08) ? 'the drive is nearly full' : '', mem > 90 ? 'the memory is nearly full' : '', cpu > 90 ? 'the processor is working very hard' : ''].filter(Boolean);
  return `${bad.length ? `Look out, {sir}: ${bad.join(' and ')}.` : 'All is well, {sir}.'} ${free !== null ? `${Math.round(free)} of ${Math.round(all)} GB are free on your main drive. ` : ''}The memory is ${mem}% full and the processor is at ${cpu}%.`;
}
// A request that no skill understood: the small AI on this PC puts it in plain words. What only shows something happens at once, the rest after a yes
let meantNow = false, guess = null; async function meant(t) {
  const M = require('./core/meant'); if (meantNow || asking || !M.worth(t) || talk.pending || talk.open || questions.cur || secret(t)) return null;
  try {
    if (!await brain.ready(set.model)) return null; let c; asking = true; if (shown || overlay.onTop) thinking(true); try { const g = require('./core/gist').find(t), q = g?.text || t; c = M.read(await brain.once(M.TELL, q, { most: 40, signal: AbortSignal.timeout(6000) }), t); } finally { asking = false; if (shown || overlay.onTop) thinking(false); } noteVoice(`put in other words: ${c ? c.split(' ')[0] + ' ...' : 'nothing fits'}`); if (!c || c.toLowerCase() === t.toLowerCase().replace(/[.!?]+$/, '')) return null;
    journal?.note('put in other words', t, c); if (M.shows(c)) return c; { const s = talk.trust?.step(c) || 1; if (s > 1) { guess = { c, at: Date.now() }; if (s === 2) reply(S(`I take that as: \u201c${c}\u201d, {sir}.`), { noNote: true }); return c; } } // he has been right often enough with this kind, see trust.js
    answer(`Do you mean: \u201c${c}\u201d, {sir}?`, { choices: ['Yes', 'No'] }); overlay.settle(); talk.pending = x => { const y = yesNo(x); if (y === true) talk.trust?.yes(c); if (y === false) talk.trust?.no(c); return y === true ? { say: '', act: 'meant', cmd: c, was: t } : y === false ? { say: 'My mistake, {sir}. Would you say it another way?' } : null; }; return 'done';
  } catch (e) { logErr('meant: ' + e.message); return null; }
}
async function said(t) {
  if (checking && questions.cur && /^(no|yes)/i.test(t)) awake(20);
  chatLog.push([t, 1]); keepLog(); lastUser = t; if (journal && JOUR.wrong(t)) journal.note('he said it was wrong', ...lately()); else if (journal && /^undo\b/i.test(t)) journal.note('taken back', ...lately());
  if (set.step >= FIRST.length && !korean?.on && !talk.pending && !questions.open && again.heard(t)) { journal?.note('asked again and again', t, lately()[1]); let n = 0; const later = () => { if (asking || mouth?.on || busy) return n++ < 60 ? setTimeout(later, 1000) : 0; if (talk.pending || questions.open) return; reply(S('You have asked me that three times now, {sir}, so I think I am getting it wrong. You could say it in other words, or send a bug report.'), { choices: ['Bug report'] }); }; setTimeout(later, 2500); }
  if (set.step < FIRST.length) { clearAsk(); first(t); overlay.settle(); return; }
  if (korean?.on && !(current && /^(?:done|i did (?:it|that)|finished|later)\b/i.test(t))) { const r = korean.hear(t); if (r) { clearAsk(); overlay.rise(); return koreanSay(r); } }
  if (current) { const i = current, w = parseWhen(t); if (/\blater\b/i.test(t) && !w) { clearAsk(); overlay.rise(); answer('Certainly, {sir}. When?', { choices: LATER() }); overlay.settle(); return; } if (/^(in an hour|tonight)\b/i.test(t.trim()) || (w && /\b(later|again|at|in|tomorrow|tonight)\b/i.test(t) && t.split(' ').length < 7 && !/^(remind|set|add)/i.test(t))) { clearAsk(); overlay.rise(); const at = /^tonight[\s.!]*$/i.test(t.trim()) ? tonight() : w.at; reminders.later(i.id, at); current = null; seen(); answer(`Certainly, {sir}. I shall ask again ${sayDate(at)}.`); overlay.settle(); return; } const y = /^(it is |it's |i(?:'ve| have)? )?(done|did it|did that|finished)\b/i.test(t) ? true : yesNo(t); if (y === true) { clearAsk(); overlay.rise(); reminders.answer(i.id); current = null; seen(); answer('Well done, {sir}.'); overlay.settle(); return; } if (y === false) { clearAsk(); overlay.rise(); answer('Certainly, {sir}. When?', { choices: LATER() }); overlay.settle(); return; } }
  let m = t.match(/^call me (.{1,30})$/i); if (m) { clearAsk(); overlay.rise(); const n = m[1].replace(/[.!]$/, ''); set.sir = /^nothing$/i.test(n) ? '' : n; saveSet(); answer(set.sir ? 'Very good, {sir}.' : 'Very good.'); overlay.settle(); return; }
  if (/^(?:(?:okay|ok|yes|yeah|please|alfred|hey|now|just|can you|could you|will you|you can|you may|go ahead and|go and|i want you to)[ ,]+)*(?:restart|re-start|reboot|relaunch|reload|update)(?: (?:your ?self|alfred|the app|now|please|again|for me|then|quickly))*[.!?]*$/i.test(t.trim()) && !/^(?:reload|update)[.!?]*$/i.test(t.trim())) { updateNew = false; clearAsk(); reply(S('One moment, {sir}.')); restartAfterSpeech(); return; }
  if (mayNotice('asks')) { const n = HABITS.askName(t); if (n) habits?.note('asks', n); }
  { const md = mayNotice('mood') && LEARN.moodOf(t), st = mayNotice('style') && LEARN.styleOf(t); if (md) habits?.note('mood', md); if (st) habits?.note('style', st); } // a word, a day and a time, never the sentence
  if (peek && !talk.pending && !questions.cur) { const d = PEEK.talk(t, peekV); if (d && (d.op !== 'step' || !(talk.lookAt && Date.now() - talk.lookAt.t < 24e4))) { if (d.op === 'shut') closePeek(); if (d.op === 'keep') peekWait(18e4); if (d.op === 'step') { peek.webContents.send('peek', { op: 'step', by: d.by }); peekWait(2e4); return; } answer(S(d.op === 'keep' ? 'It stays, {sir}.' : 'Very good, {sir}.'), { noNote: true }); overlay.settle(); return; } }
  { const z = study?.find(t); if (z) t = z; }
  if (guess && !meantNow) { const g = guess; guess = null; const lw = talk.lost?.wrong(t); if (Date.now() - g.at < 18e4 && (/^undo\b/i.test(t) || JOUR.wrong(t) || lw)) { if (!lw) talk.trust?.no(g.c); } else talk.trust?.yes(g.c); } // he did it without asking: no complaint counts as right
  let r; try { r = talk.hear(t); } catch (e) { logErr('sentence: ' + (e?.stack || e)); journal?.note('mistake', t, String(e?.message || e)); talk.pending = null; if (hotOff(e?.message)) return answer('My new skill made a mistake, {sir}, so I took it out again. Please say that once more.'); return answer('That one confused me, {sir}. Would you say it in another way?'); } // one odd sentence never leaves him without an answer
  if (r.peek) showPeek(PEEK.calendar(r.peek.name, r.peek.list, new Date(), r.peek.many), false, null, { calItems: r.peek.list.slice(0, 24).map(x => x._ev || null) }); if (r.secret) { lastUser = ''; const e = chatLog.at(-1); if (e?.[1] === 1) e[0] = '(something private, not kept)'; keepLog(); }
  if (r.after) { if (!gather) gather = { l: [], x: {} }; clearTimeout(gatherT); gatherT = setTimeout(flush, 5000); afterThat(r.after).catch(e => logErr('several: ' + e.message)).finally(flush); }
  if (r.act !== 'team') clearAsk();
  if (r.act === 'move') { overlay.drop(); const x = await move(r.to); if (x) return answer(x); reply(varied(r.say)); return; } // he flies behind open windows; the chat has the words
  if (r.act === 'look') { if (r.play && r.kind) showLook(r.kind); else { if (r.kind === 'pop' && set.look?.popOff) closePeek(); overlay.rise(); push(); } reply(r.say, { choices: r.choices, noNote: true }); if ((shown || overlay.mode === 'front') && !hold) words(S(r.say).split('. ')[0] + '.', 3); overlay.settle(6500); return; }
  if (r.act === 'front') { set.top = true; saveSet(); chatMenu(); if (!shown) call(false); overlay.remain(); awake(8); return answer(r.say); }
  // he stood in front because he was asked to: he fades out and is behind the windows again, as always. A second "go away" hides him
  if (r.act === 'hide' && /\b(?:hid(?:e|den)|away|disappear|vanish|don't need|do not need|out of)\b/i.test(t.replace(/\u2019/g, "'"))) return stageOp({ op: 'hide' });
  if (r.act === 'hide') { stood = false; closePeek(); }
  if (r.act === 'hide' && overlay.stay) { overlay.stay = false; set.top = false; saveSet(); chatMenu(); answer(r.say); overlay.settle(300); setTimeout(closeChat, 1300); return; }
  if (r.act === 'hide') { reply(varied(r.say)); if (overlay.mode === 'front') overlay.startFade(); setTimeout(() => { closeChat(); hide(); }, 1300); return; }
  overlay.rise();
  if (r.act === 'meant') { study?.learn(r.was, r.cmd); return said(r.cmd); }
  if (r.unknown && set.model !== 'off' && !meantNow) { const c = await meant(t); if (c) return c === 'done' ? undefined : (meantNow = true, said(c).finally(() => { meantNow = false; })); }
  if (r.unknown && !meantNow) { const w = talk.why(t, true); if (w) { r = w; if (r.act !== 'steps') { answer(r.say, { choices: r.choices }); overlay.settle(); return; } } }
  if (r.act === 'steps') { answer(r.say, { choices: r.choices }); push(); overlay.settle(); return; }
  if (r.unknown && set.model !== 'off') { lastUser = ''; return think(t); }
  if (r.unknown) { answer('I cannot answer that yet, {sir}. I can do these until my local AI is in:', { choices: ["What's on my list?", 'My reminders', 'What time is it?', 'What can you do?'] }); overlay.settle(); return; }
  if (r.act === 'repeat') { lastUser = ''; answer(r.say, { noNote: true }); overlay.settle(); return; }
  if (r.act === 'mute' || r.act === 'unmute' || r.act === 'always') { set.aloud = { mute: 'never', unmute: 'asked', always: 'always' }[r.act]; saveSet(); answer(r.say); overlay.settle(); return; }
  if (r.act === 'stop') { mouth.hush(); team.stop(); brain.stop(); long?.abort(); demo++; jobs.list = []; light(null, 0); push(); }
  if (r.desk) { const o = set.deskOff = { ...set.deskOff }; for (const k of r.desk.what === 'all' ? ['todo', 'next'] : [r.desk.what]) o[k] = !r.desk.on; saveSet(); desk(true); if (r.desk.on) chat?.webContents.send('unfold'); if (r.act === 'desk') { answer(r.say); overlay.settle(); return; } }
  if (r.act === 'report') { reply(r.say, { noNote: true }); lastUser = ''; await spoken(0, true); chat?.webContents.send('report', { text: r.text }); overlay.settle(); return; }
  if (r.act === 'lacks') { askSkill(r.wish, r.order); overlay.settle(); return; }
  if (r.act === 'build') { buildSkill(r.wish); overlay.settle(); return; }
  if (r.act === 'skill') { skillOp(r.op); overlay.settle(); return; }
  if (r.act === 'korean') { koreanAct(r.d); overlay.settle(); return; }
  if (r.act === 'sum') return readDoc(r.d).catch(e => { logErr('file: ' + e.message); answer('Something went wrong with that file, {sir}.'); }).finally(() => overlay.settle());
  if (r.act === 'drive') return onDrive(r.d).catch(e => { logErr('drive: ' + e.message); answer('Something went wrong with that drive, {sir}.'); }).finally(() => overlay.settle());
  if (r.act === 'watching') { let w = []; try { w = WINS.list().filter(x => !x.mine); } catch (e) { logErr('watching: ' + e.message); } answer(require('./core/watching').say(w), { noteText: '[Browser page, info only]' }); overlay.settle(); return; }
  if (r.act === 'checker') { checker().d.on = r.on; set.checker = checker().d; saveSet(); return answer(r.on ? 'The checker is on, {sir}. When I fail at something, I report it to my builders.' : 'The checker is off, {sir}.'); }
  if (r.act === 'find') return findFiles(r.ask, r.where).finally(() => overlay.settle());
  if (r.act === 'found') return openFound(r.n, r.folder).finally(() => overlay.settle());
  if (r.act === 'reword') { const last = talk.lastSay(); lastUser = ''; if (!last) { answer('I have not said anything yet, {sir}.'); overlay.settle(); return; } if (set.model === 'off' || !await brain.ready(set.model)) { answer('I need my local AI for that, {sir}, and it is not running.'); overlay.settle(); return; } reading = 'Finding other words'; try { const x = String(await brain.reword(last, r.how) || '').trim(); if (x) reply(x); else answer('I could not put it differently, {sir}.'); } catch (e) { logErr('reword: ' + e.message); answer('I could not put it differently just now, {sir}.'); } finally { reading = false; overlay.settle(); } return; }
  if (r.act === 'later') { overlay.settle(); return; }
  if (r.act === 'human') { const x = useHuman(r.on); reply(x, { mute: true }); if (set.aloud !== 'never' && !busy) speak(x); overlay.settle(); return; }
  if (r.act === 'health') { answer(await pcHealth()); overlay.settle(); return; }
  if (r.act === 'lock') { answer(r.say); overlay.settle(); if (!process.env.ALFRED_TEST) setTimeout(() => cp.execFile('rundll32.exe', ['user32.dll,LockWorkStation'], { windowsHide: true }, () => {}), 1200); return; }
  if (r.act === 'page') return Promise.resolve(closePage(r)).finally(() => overlay.settle());
  if (r.act === 'desk') { deskOp(r.what); overlay.settle(); return; }
  if (r.act === 'screens') { screensAsked(r); overlay.settle(); return; }
  if (r.act === 'sink') return sinkAsked(r).finally(() => overlay.settle());
  if (r.act === 'rail') return openRail(r).finally(() => overlay.settle());
  if (r.act === 'daypop') { if (!r.on) { dayWin?.close(); answer(r.say); } else { const was = overlay.stay; overlay.drop(); openDay(); if (was) dayWin?.once('closed', () => { if (shown && !busy) overlay.remain(); }); answer(CARD.sayDay(cardNow()), { noteText: '[His day is on the screen]' }); return; } overlay.settle(); return; }
  if (r.act === 'teamlog') { if (r.on) openTeam(null); else if (r.on === false) teamWin?.close(); else showTeam(); answer(r.say, { choices: r.choices, noNote: true }); overlay.settle(); return; }
  if (r.act === 'day') { set.day = r.on; dayAt = 0; saveSet(); push(); answer(r.say); overlay.settle(); return; }
  if (r.act === 'running') return whatRuns(r.name).finally(() => overlay.settle());
  if (r.act === 'evening') return eveningAsked(r).finally(() => overlay.settle());
  if (r.act === 'share') return shareChat(r).finally(() => overlay.settle());
  if (r.act === 'team') return askTeam(r.who, r.q).finally(() => overlay.settle());
  if (r.act === 'mail') { reading = true; return readMail(r).finally(() => { reading = false; overlay.settle(); }); }
  if (r.act === 'pick') { answer(r.say); return pick(r.name, r.kind).finally(() => overlay.settle()); }
  if (r.act === 'learnt') { keep(r.name, { url: r.url }); overlay.settle(); return; }
  if (r.act === 'check') return checkPC().finally(() => overlay.settle());
  if (r.act === 'usage') { const u = await noteUse('asked'); answer(u ? USE.say(u) : 'I could not measure that, {sir}.'); overlay.settle(); return; }
  if (r.act === 'smarter') { smarter(); overlay.settle(); return; } if (r.act === 'exam') { bigTest(); overlay.settle(); return; }
  if (r.act === 'memories') openMemories();
  if (r.act === 'settings') openSettings();
  if (r.act === 'checkupdate') return checkGithubUpdate(true).finally(() => overlay.settle());
  if (r.act === 'triage') { triageReports(); overlay.settle(); return; }
  if (r.act === 'shutmine') for (const n of r.which) if (n === 'chat') setTimeout(closeChat, 1200); else ({ day: dayWin, memories: mem, settings: cfg, team: teamWin })[n]?.close();
  if (r.act === 'layout') { layoutOp(r.what).catch(e => { logErr('layout: ' + e.message); answer('That did not work, {sir}.'); }).finally(() => overlay.settle()); return; }
  if (r.act === 'arrange') { arrange(r.steps).catch(e => { logErr('arrange: ' + e.message); answer('That did not work, {sir}.'); }).finally(() => overlay.settle()); return; }
  if (r.act === 'walk') { walkOp(r); overlay.settle(); return; }
  if (r.act === 'stage') { stageOp(r); if (r.op !== 'hide') overlay.settle(); return; }
  if (r.act === 'journal') return journalOp(r.d).catch(e => { logErr('journal: ' + e.message); answer('I could not look that up just now, {sir}.'); }).finally(() => overlay.settle());
  if (r.act === 'remembered') return noteDown(r).finally(() => overlay.settle());
  if (r.act === 'wished') noted(r.id, r.text);
  if (r.act === 'answered') { if (r.again) { const q = r.question; let at = parseWhen('tomorrow at 9').at; if (r.again === 'tonight') at = tonight(); alive(); reminders.add(q.text, at); } seen(); }
  showMemories(); if (shown) awake(); push(); answer(r.say, { card: r.card, choices: r.choices }); alive(); overlay.settle();
}
// Short answers in several ways, see core/variety.js. A repeated answer (noNote) stays word for word.
const variety = new (require('./core/variety').Variety)({ sir: () => sir() }), varied = t => variety.vary(S(t));
const answer = (t, x) => { t = x?.noNote ? S(t) : varied(t); reply(t, x); if ((shown || overlay.mode === 'front') && !hold) words(t, 3); };
const goneChat = () => { clearTimeout(leaveT); if (chat && !chatOpen && chatBig) { chatBig = false; chat.setAlwaysOnTop(true, 'floating'); chat.webContents.send('big', false); } if (chat && !chatOpen) { chat.hide(); guest = null; } showLaunch(); };
const closeChat = () => { if (!chat || !chatOpen) return; chatOpen = false; chatShut = Date.now(); chat.webContents.send('leave'); leaveT = setTimeout(goneChat, 1000); };

// ---------- his ears: hold right Ctrl, talk, let go ----------
let micOn = false; // started with the button: a second press stops it, not the key
let ear = null, earWin = null, earUp = null, earOk = null, phase = 'idle', downAt = 0, earT = 0;
const earReady = () => earOk?.();
/** The hidden window that opens the microphone. It is made at the first use and does nothing until the key is held. */
function makeEar() { if (earWin) return earUp; earUp = new Promise(ok => { earOk = ok; }); earWin = new BrowserWindow(opts({ width: 200, height: 100, focusable: false, title: 'Alfred listens', webPreferences: { ...opts().webPreferences, autoplayPolicy: 'no-user-gesture-required' } })); earWin.webContents.setBackgroundThrottling(false); earWin.loadFile(page('ear.html')); const w = earWin; const gone = () => { if (earWin === w) earWin = null; }; w.on('closed', gone); w.webContents.on('render-process-gone', () => { gone(); if (!w.isDestroyed()) w.destroy(); mouth.hush(); earEnd(); }); return earUp; }
const tell = x => { if (earWin && !earWin.isDestroyed()) earWin.webContents.send('ear', x); };
function earLook(on) { held = on; if (on) { awake(90); push({ label: 'Listening', say: '' }); light('red', 2); setIcon('red'); } else { light(null, 0); quietAt = 0; awake(4); push({ label: '' }); seen(); } }
function earEnd(quiet = false) { clearTimeout(earT); micOn = false; if (held) earLook(false); phase = native.rightCtrl() ? 'skip' : 'idle'; if (quiet) overlay.settle(800); }
async function earStart() { phase = 'on'; if (!comeBack()) overlay.rise(); mouth.hush(); mouth.ready(); const maxRec = reporting && chatOpen ? 3e5 : 6e4; earT = setTimeout(() => { if (phase === 'on') earStop(); }, maxRec); ear.ready().catch(() => {}); warmUp(); await makeEar(); if (phase === 'on') tell('start'); else if (phase === 'work') earEnd(true); }
/** The key is up. The last word gets a moment to finish. */
function earStop() { phase = 'work'; clearTimeout(earT); setTimeout(() => tell('stop'), 220); earT = setTimeout(earEnd, reporting && chatOpen ? 18e4 : 70000); }
function keyWatch() {
  const k = set.talk !== false && !busy && native.rightCtrl();
  if (phase === 'idle') { if (k) { phase = native.otherKey() ? 'skip' : 'wait'; downAt = Date.now(); } }
  else if (phase === 'skip') { if (!k) phase = 'idle'; }
  else if (phase === 'wait') { if (!k) phase = 'idle'; else if (native.otherKey()) phase = 'skip'; else if (Date.now() - downAt > 130) earStart(); }
  else if (phase === 'on' && micOn) { if (busy) { tell('cancel'); earEnd(); } }
  else if (phase === 'on') { if (busy || native.otherKey()) { tell('cancel'); earEnd(); } else if (!k) earStop(); }
}
const spoken = async (t, must = false) => { if (busy || set.hid && !must && !chatOpen && set.aloud !== 'never') return; if (!chatOpen) openChat(true); for (let i = 0; i < 60 && !chatReady; i++) await pause(50); };
const earSorry = async t => { if (busy) return; byVoice = true; await spoken(); reply(S(t)); if (shown) words(S(t), 3); leaveSoon(12); };
/** Words he is likely to hear, so "choir" does not become "gem". They stay on this PC. */
const hearHint = () => ['Alfred, open YouTube, Spotify, Discord, Steam and VS Code. Show the monitor numbers. Remind me about the choir at 18:15. Any emails? Ask the AI team. Pause the music. Move to the other screen.', ...Object.keys(set.places || {}).slice(0, 8), ...new Set(reminders.list().slice(0, 6).map(i => i.text.slice(0, 40)))].join(' ').slice(0, 500);
async function earSays(m) {
  if (m.state === 'sinks') { if (m.why) logErr('sound outputs: ' + m.why); sinksGot(m.list); return; }
  if (m.state === 'sink-error') { logErr('sound output: ' + m.why); return; }
  if (m.state === 'plays') { const p = mouth.playing(m.id); if (p && (shown || overlay.mode === 'front') && !busy) ring.webContents.send('voice', { env: p.env, at: m.at }); return; }
  if (m.state === 'played') { if (m.why) logErr('sound: ' + m.why); mouth.played(m.id); return; }
  if (m.state === 'on') { if (phase === 'on' || phase === 'work') { overlay.rise(); earLook(true); } return; }
  if (phase !== 'work' && phase !== 'on') return;
  if (m.state === 'short') return earEnd(true);
  if (m.state === 'error') { earEnd(true); logErr('microphone: ' + m.why); return earSorry(m.why === 'none' ? 'I cannot find a microphone, {sir}.' : m.why === 'blocked' ? 'Windows does not let me use the microphone, {sir}. Look at Settings, Privacy, Microphone.' : 'The microphone did not work, {sir}. Shall we try again?'); }
  if (m.state !== 'sound') return; if (!m.wav) { earEnd(true); return m.seconds > .8 ? earSorry('I did not hear you, {sir}.') : undefined; }
  let t = ''; const t0 = Date.now(); push({ label: 'One moment' });
  try { t = await ear.text(m.wav, m.voice, hearHint()); } catch (e) { earEnd(true); logErr('hearing: ' + e.message); return earSorry(e.message === 'no ears' ? 'I have no speech recogniser on this PC yet, {sir}.' : 'I heard you, {sir}, but could not turn it into words. Please try again.'); }
  if (busy) return earEnd(true); noteHear(m.seconds, Date.now() - t0); earEnd(); if (humanActive()) ear.free(); if (!t) { overlay.settle(800); return earSorry('I did not hear you, {sir}.'); } const isRep = reporting && chatOpen; t = t.slice(0, isRep ? 4000 : 500);
  if (isRep) { overlay.settle(800); chat.webContents.send('dictate', t); return; }
  await spoken(); chat?.webContents.send('mine', t); byVoice = true; await said(t); if (humanActive() && !mouth.on && !mouth.busy && !mouth.queue.length) mouth.rest(); leaveSoon();
}
// ---------- his voice ----------
let mouth = null, byVoice = false; const voiceDir = () => [path.join(path.dirname(app.getPath('exe')), 'voice'), process.env.ALFRED_VOICE].find(d => d && require('fs').existsSync(path.join(d, 'model', 'voice.bin')));
const aloud = () => !busy && (set.aloud === 'always' || set.aloud !== 'never' && byVoice);
/** May he speak without being asked? Not in quiet hours, a full-screen game or when his voice is off. */
const mayStart = () => { const h = new Date().getHours(); return !busy && set.aloud !== 'never' && h >= 8 && h < 23; };
const speak = t => mouth.say(t);
// The new voice is a test. The graphics card is nearly full, so with this voice his ears only load while the key is held, and the voice leaves one quiet minute after the last word.
const HUMAN = require('./core/human'); const humanDir = () => HUMAN.find([path.join(path.dirname(app.getPath('exe')), '..', 'voice-test'), process.env.ALFRED_HUMAN]);
const humanOn = () => set?.newVoice === true && !!humanDir();
const oldVoice = () => { const d = voiceDir(); if (!d) return null; return utilityProcess.fork(path.join(__dirname, 'voice', 'worker.js'), [d], { serviceName: "Alfred's voice", stdio: 'ignore' }); };
/** Free graphics memory for his voice, in MB: what is free now, less what the AI and his ears still have to load */
async function voiceRoom() {
  const free = await new Promise(ok => cp.execFile('nvidia-smi', ['--query-gpu=memory.free', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 2500 }, (e, o) => ok(e ? null : parseInt(String(o), 10)))); if (!Number.isFinite(free)) return null;
  let ai = 0; if (set.model !== 'off') try { ai = 5200 - (await brain.onCard() || 0); } catch { ai = 0; } return free - ai - (ear?.child ? 0 : 1100); // 5200: the AI when it shares the card with the voice
}
let voiceMaxFit = 'big';
const humanActive = () => humanOn() && voiceMaxFit !== 'none';
function makeVoice() {
  if (!humanActive() || busy) return oldVoice();
  return new HUMAN.Human({ dir: humanDir(), backup: oldVoice, log: t => noteVoice(t), gone: () => {}, room: voiceRoom, maxFit: voiceMaxFit, onStepDown: next => { voiceMaxFit = next; noteVoice(`auto voice step-down to: ${next}`); shareCard(); } });
}
function shareCard() { const on = humanActive(); if (!!brain.share !== on) { brain.share = on; warmT = 0; } }
function useHuman(on) {
  if (on && !humanDir()) return S('The new voice is not on this PC, {sir}.');
  if (on) voiceMaxFit = 'big';
  set.newVoice = !!on; saveSet(); mouth.end(); showSettings(); noteVoice(on ? 'the new voice is switched on' : 'the normal voice is back'); if (on) ear.free(); shareCard(); getReady(on ? 200 : 1500); return S(on ? 'This is my new voice, {sir}. I hope it is to your liking.' : 'My usual voice is back, {sir}.');
}
function makeMouth() {
  mouth = new Mouth({
    make: makeVoice, stay: () => humanOn() ? mouth.w instanceof HUMAN.Human ? 6e4 : 500 : 6e5,
    play: async p => { await makeEar(); if (mouth.playing(p.id) === p) earWin?.webContents.send('mouth', { id: p.id, samples: p.samples, rate: p.rate, joined: !!p.joined }); },
    quiet: () => { if (earWin && !earWin.isDestroyed()) earWin.webContents.send('hush'); if (ringReady) ring.webContents.send('voice', null); },
    talking: on => { if (on) { awake(120); overlay.hold(); } else { quietAt = 0; awake(5); overlay.settle(); } push(); }, log: t => noteVoice(t)
  });
}
let sinks = [], sinkNow = null, sinkWaits = [];
function applySink() {
  if (!set) return;
  const hit = pickSink(set.sink, sinks);
  sinkNow = hit;
  if (hit && set.sink && (hit.id !== set.sink.id || (hit.label && hit.label !== set.sink.label))) {
    set.sink = { id: hit.id, label: hit.label || set.sink.label || '' };
    store.save('settings', set);
  }
  if (earWin && !earWin.isDestroyed()) earWin.webContents.send('sink', { id: hit?.id || '' });
  menu();
}
function sinksGot(list) {
  sinks = cleanSinks(list);
  applySink();
  const q = sinkWaits; sinkWaits = [];
  for (const f of q) f(sinks);
}
async function freshSinks() {
  await makeEar();
  return new Promise(ok => {
    const done = l => { clearTimeout(t); ok(l); };
    const t = setTimeout(() => { sinkWaits = sinkWaits.filter(f => f !== done); ok(sinks); }, 1500);
    sinkWaits.push(done);
    if (earWin && !earWin.isDestroyed()) earWin.webContents.send('sink', 'list');
    else { sinkWaits = sinkWaits.filter(f => f !== done); done(sinks); }
  });
}
function setSinkChoice(next) {
  const was = set.sink ? { ...set.sink } : null;
  set.sink = next ? { id: next.id, label: next.label } : null;
  applySink();
  saveSet();
  talk.did('your sound output is as it was', () => { set.sink = was; applySink(); saveSet(); });
}
async function sinkAsked(r) {
  const list = await freshSinks();
  if (r.op === 'default') {
    if (!set.sink) return answer('I am using the normal Windows output already, {sir}.');
    setSinkChoice(null);
    return answer('Certainly, {sir}. I shall use the normal Windows output.');
  }
  if (r.op === 'which') {
    if (set.sink) return answer(sinkNow ? `I am talking through ${sinkNow.label || set.sink.label || 'your chosen output'}, {sir}.` : `You chose ${set.sink.label || 'another output'}, {sir}, but it is not connected right now, so I am using the normal Windows output until it is back.`);
    return answer('I am using the normal Windows output, {sir}.');
  }
  if (r.op === 'list') {
    const named = list.filter(d => d.label);
    if (!list.length) return answer('I see no separate sound outputs right now, {sir}.');
    if (!named.length) return answer('I cannot read the names of your sound outputs yet, {sir}. Try talking to me once with right Ctrl, or pick one from Settings.');
    const cur = sinkNow ? ` I am using ${sinkNow.label}.` : ' I am using the normal Windows output.';
    return answer(`I see ${named.map(d => d.label).join(', ')}, {sir}.${cur}`);
  }
  const hit = matchSink(r.want, list);
  if (hit?.one) {
    setSinkChoice(hit.one);
    return answer(`Certainly, {sir}. I shall talk through ${hit.one.label}.`);
  }
  if (hit?.many) {
    talk.pending = (_x, y) => {
      if (cancels(y)) return { say: 'As you wish, {sir}.' };
      const z = y.replace(/\b(?:the|one|please|number)\b/g, ' ').replace(/\s+/g, ' ').trim();
      const n = /\b(?:first|1)\b/.test(y) || /^(?:number )?one$/.test(y) ? 0 : /\b(?:second|2|two)\b/.test(z) ? 1 : /\b(?:third|3|three)\b/.test(z) ? 2 : /\blast\b/.test(z) ? hit.many.length - 1 : -1;
      const one = hit.many.find(d => d.label.toLowerCase() === y) || (n >= 0 ? hit.many[n] : matchSink(z, hit.many)?.one || null);
      if (!one) return null;
      setSinkChoice(one);
      return { say: `Certainly, {sir}. I shall talk through ${one.label}.` };
    };
    return answer('Which one, {sir}?', { choices: hit.many.slice(0, 6).map(d => d.label) });
  }
  if (list.length && !list.some(d => d.label)) return answer('I cannot read the names of your sound outputs yet, {sir}. Talk to me once with right Ctrl so Windows lets me see their names, then ask again.');
  if (list.some(d => d.label)) return answer(`I do not see an output matching \u201c${r.want}\u201d, {sir}. I see: ${list.filter(d => d.label).map(d => d.label).join(', ')}.`);
  return answer('I see no separate sound outputs on this PC right now, {sir}.');
}
const voices = []; function noteVoice(t) { voices.push(`${new Date().toLocaleString('en-GB')} ${t}`); if (voices.length > 100) voices.shift(); try { require('fs').writeFileSync(path.join(path.dirname(wishes.file), 'alfred-voice.txt'), voices.join('\n') + '\n'); } catch { /* only a note */ } }
/** Times his voice without making a sound. */
async function voiceTest() {
  const L = [`Voice test, ${new Date().toLocaleString('en-GB')}`], m = mouth, was = { play: m.play, talking: m.talking }; let t = Date.now(); L.push('Ready: ' + await m.ready() + ` after ${Date.now() - t} ms`); m.play = p => { L.push(`${p.took} ms for ${(p.samples.length / p.rate).toFixed(1)} s of speech, ${Date.now() - t} ms after the start`); setImmediate(() => m.played(p.id)); }; m.talking = () => {};
  for (const q of ['It is ten past three, sir.', 'Certainly, sir. I shall remind you in twenty minutes. Is there anything on your mind this morning? The kettle is quite ready.']) { t = Date.now(); L.push('---'); m.say(q); await pause(9000); }
  t = Date.now(); const a = await brain.ready(set.model); if (a) for (const q of ['What is the capital of Portugal?', 'Tell me one short fact about bees.']) { let f = 0; t = Date.now(); const r = await Brain2(q, () => { f ||= Date.now() - t; }); L.push('---', `AI: first word ${f} ms, all ${Date.now() - t} ms, ${r.length} letters`); }
  Object.assign(m, was); try { require('fs').writeFileSync(path.join(path.dirname(wishes.file), 'alfred-voice-test.txt'), L.join('\n') + '\n'); } catch { /* only a note */ }
}
/** The whole way with the new voice, as after a spoken question, without making a sound: ears, then AI and voice together. */
async function humanTest() {
  const L = [`New voice test, ${new Date().toLocaleString('en-GB')}`], file = path.join(path.dirname(wishes.file), 'alfred-new-voice-test.txt'), put = t => { L.push(t); try { require('fs').writeFileSync(file, L.join('\n') + '\n'); } catch { /* only a note */ } };
  const d = humanDir(); if (!d) return put('not here'); const m = mouth, was = { play: m.play, talking: m.talking }, old = set.newVoice, card = () => new Promise(ok => cp.execFile('nvidia-smi', ['--query-gpu=memory.used,memory.free', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 8000 }, (e, o) => ok(e ? '?' : String(o).trim().replace(', ', ' used, ') + ' free')));
  try {
    m.end(); set.newVoice = true; shareCard(); m.talking = () => {}; const wav = require('fs').readFileSync(path.join(d, 'butler.wav')); await brain.ready(set.model); await Brain2('Say hello.', () => {}); await pause(2000);
    for (const q of ['What is the capital of Portugal?', 'Why is the sky blue? Two sentences.', 'Tell me one short fact about bees.', 'How do I keep basil alive? Three sentences.', 'What should I do on a rainy evening? Three sentences.']) {
      if (busy) return put('stopped, a game is open'); const t = Date.now(); m.ready(); await ear.ready(); const up = Date.now() - t; await pause(Math.max(0, 2500 - up)); const t1 = Date.now(); await ear.text(wav, 9); const words = Date.now() - t1, T = Date.now(), now = await card(); ear.free(); let first = 0, ai = 0, sec = 0, told = 0, until = 0; const holes = []; put(`--- ${q} ears loaded in ${up} ms, words in ${words} ms, card with both ${now}`);
      m.play = p => { first ||= Date.now() - T; const s = p.samples.length / p.rate, at = Math.max(Date.now(), until); if (until && at > until + 60) holes.push(at - until); until = at + s * 1000; sec += s; setTimeout(() => m.played(p.id), until - Date.now()); }; m.begin(); const tell = (x, end) => { const l = pieces(x), n = end ? l.length : l.length - 1; if (n > told) { m.add(l.slice(told, n).join(' ')); told = n; } };
      const r = await Brain2(q, x => { ai ||= Date.now() - T; tell(x, false); }); tell(r, true); const done = Date.now() - T; put(`AI first word ${ai} ms, all ${done} ms, ${r.length} letters, card ${await card()}`); for (let i = 0; i < 400 && (m.on || m.busy || m.queue.length || m.sound.length); i++) await pause(100);
      put(`first sound ${first} ms after his words were clear, ${sec.toFixed(1)} s of speech over ${((Date.now() - T - first) / 1000).toFixed(1)} s, voice: ${m.w?.old ? 'the normal one had to help' : 'only the new one'}, waits in between: ${holes.join(', ') || 'none'} ms`); await pause(1500);
    }
    put('FINISHED');
  } catch (e) { put('ENDED EARLY ' + e.message); } finally { m.end(); Object.assign(m, was); set.newVoice = old; shareCard(); getReady(1500); }
}
/** One question to a copy of the AI, so the real conversation stays clean */
function Brain2(q, on) { const b = new Brain({ act: {}, start: false }); Object.assign(b, { base: brain.base, model: brain.model, list: brain.list, share: brain.share }); return b.ask(q, { name: sir(), say: on }).then(r => r.text); }
// How long he needed, for his builders. Never what was said.
const hears = []; function noteHear(sec, ms) { hears.push(`${new Date().toLocaleString('en-GB')} ${sec.toFixed(1)} s of speech, words after ${(ms / 1000).toFixed(2)} s`); if (hears.length > 100) hears.shift(); try { require('fs').writeFileSync(path.join(path.dirname(wishes.file), 'alfred-hearing.txt'), hears.join('\n') + '\n'); } catch { /* only a note */ } }
/** Tests his ears without a microphone: Windows reads made-up sentences into a file and he writes down what he hears. */
async function hearTest() {
  const fs = require('fs'), L = [`Hearing test, ${new Date().toLocaleString('en-GB')}`], out = path.join(path.dirname(wishes.file), 'alfred-hearing-test.txt'), T = ['What time is it?', 'Remind me to water the plants in twenty minutes.', 'Go to the other monitor.', 'Set a reminder every Tuesday and Friday at quarter past six in the evening for the choir.', 'What is fifteen percent of eighty?']; const save = () => fs.writeFileSync(out, L.join('\n') + '\n');
  try { const f = ear.find(); L.push(f ? 'Uses ' + path.basename(f.model) + (f.exe.includes('gpu') ? ' on the graphics card' : ' on the processor') : 'No speech recogniser found'); const t0 = Date.now(); L.push('Ready: ' + await ear.ready() + ', after ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s'); save();
    for (const [i, t] of T.entries()) { const w = path.join(app.getPath('temp'), `alfred-ear-${i}.wav`); await new Promise((ok, no) => require('child_process').execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SetOutputToWaveFile('${w.replace(/'/g, "''")}', (New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono))); $s.Speak('${t}'); $s.Dispose()`], { windowsHide: true, timeout: 20000 }, e => e ? no(e) : ok())); const b = fs.readFileSync(w); fs.unlinkSync(w); const s = Date.now(), x = await ear.text(b, 2); L.push(`${((Date.now() - s) / 1000).toFixed(2)} s | said: ${t} | heard: ${x}`); save(); }
    const u = await meter().read(); L.push(USE.line(u));
  } catch (e) { L.push('Stopped: ' + e.message); } save();
}

// ---------- the simple first start ----------
const FIRST = [
  { ask: () => 'What may I call you? You can also write a name.', choices: ['Sir', 'Madam', 'Nothing', 'Skip'], got: t => { const n = t.trim().replace(/^(call me|i am|i'm|my name is)\s+/i, '').replace(/[.!]$/, '').slice(0, 30); set.sir = /^(nothing|none)$/i.test(n) ? '' : /^(sir|madam)$/i.test(n) ? n.toLowerCase() : n; return true; } },
  { ask: () => 'How large shall I be?', choices: ['Small', 'Normal', 'Large', 'Skip'], got: t => { const m = t.toLowerCase().match(/small|normal|large|big|medium/); if (!m) return false; setSize({ big: 'large', medium: 'normal' }[m[0]] || m[0]); return true; } },
  { ask: () => 'Shall I start quietly with Windows?', choices: ['Yes', 'No'], got: t => { const y = yesNo(t); if (y === null) return false; setLogin(y); return true; } }
];
function first(t) { const f = FIRST[set.step]; if (!/^skip\b/i.test(t) && !f.got(t)) return reply(S(`I did not follow, {sir}. ${f.ask()} You can also write skip.`), { choices: f.choices }); set.step++; saveSet(); push(); if (set.step < FIRST.length) reply(S(`Very good, {sir}. ${FIRST[set.step].ask()}`), { choices: FIRST[set.step].choices }); else { reply(S('All ready, {sir}. Try: remind me in 5 minutes to stretch.')); words(S('At your service, {sir}.')); } }
const greet = () => { const h = new Date().getHours(); return `Good ${h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}`; };

// ---------- the small window for calendar and emails, in the middle of the main screen ----------
let peek = null, peekV = null, peekT = 0, peekMails = [], peekIn = false, peekLast = '', peekPinned = false, peekUserSize = {}, peekSetting = false, dockBusy = false, dockT = 0;
const pinnedPeeks = new Set();
function dockWindows() {
  return [...new Set([peek, ...pinnedPeeks, teamWin, bugsWin])].filter(w => w && !w.isDestroyed() && w.isVisible() && w.peekV?.kind !== 'quiz');
}
function applyDock(src, mode) {
  if (dockBusy || peekSetting || teamSetting || !src || src.isDestroyed() || !src.isVisible() || src.peekV?.kind === 'quiz') return;
  clearTimeout(dockT); dockT = 0;
  dockBusy = true;
  try {
    let cur = src.getBounds();
    const scr = screen.getDisplayMatching(cur), area = scr.workArea;
    const all = dockWindows().filter(w => w !== src && screen.getDisplayMatching(w.getBounds()).id === scr.id);
    const others = all.map(w => ({ id: w.id, win: w, rect: w.getBounds(), minW: w === teamWin ? 420 : 340, minH: w === teamWin ? 240 : 200 }));
    if (mode === 'move') {
      const sn = DOCK.snap(cur, area, others.map(o => o.rect));
      if (sn.snapped && (sn.x !== cur.x || sn.y !== cur.y || sn.width !== cur.width || sn.height !== cur.height)) {
        placeWin(src, sn);
        cur = src.getBounds();
      }
    }
    if (others.length) {
      const pushed = DOCK.pushAway({ id: src.id, rect: cur }, others, area);
      for (const p of pushed) {
        const hit = others.find(o => o.id === p.id);
        if (hit?.win && !hit.win.isDestroyed()) placeWin(hit.win, p.rect);
      }
    }
  } finally {
    setTimeout(() => { dockBusy = false; }, 40);
  }
}
function scheduleDock(src, mode) {
  if (dockBusy || peekSetting || teamSetting || dockT) return;
  dockT = setTimeout(() => { dockT = 0; applyDock(src, mode); }, 32);
}
function keepPinned() {
  for (const w of [peek, ...pinnedPeeks, teamWin, bugsWin]) {
    if (!w || w.isDestroyed() || !w.pinned) continue;
    if (w.isMinimized()) w.restore();
    w.setAlwaysOnTop(true, 'floating');
    if (!w.isVisible()) w.showInactive();
    w.moveTop();
  }
}
const peekWait = ms => { clearTimeout(peekT); if (peekPinned) return; peekT = setTimeout(() => { if (peekPinned) return; if (peekIn || mouth?.on) return peekWait(4000); closePeek(); }, ms); };
const closePeek = (force = false) => { if (peekPinned && !force) return; clearTimeout(peekT); if (peek && !peek.isDestroyed()) peek.webContents.send('peek', { op: 'shut' }); };
/** It never takes the keyboard away from what he is doing, and closes by itself unless pinned. */
function showPeek(v, sample = false, list = null, opt = null) {
  const L = LOOKS.state(set.look); if (busy || (!v?.items.length && !opt?.allowEmpty) || L.popOff && !sample && !opt?.box) return; const quiz = v.kind === 'quiz'; if (quiz) sample = true;
  const wantBox = opt?.box || null, wantPin = opt?.pin === true;
  if (!quiz && wantBox) {
    const existing = [...pinnedPeeks].find(pw => !pw.isDestroyed() && pw.peekV?.kind === v.kind);
    if (existing) {
      if (peek && !peek.isDestroyed() && peekPinned && peek !== existing) { peek.peekV = peekV; peek.peekMails = peekMails; pinnedPeeks.add(peek); }
      pinnedPeeks.delete(existing); peek = existing; peekPinned = !!existing.pinned;
    }
  }
  if (peek && !peek.isDestroyed() && peekPinned && v.kind !== peekV?.kind) {
    peek.peekV = peekV; peek.peekMails = peekMails; pinnedPeeks.add(peek); peek = null; peekPinned = false; clearTimeout(peekT);
  }
  if (!quiz && (!sample || !peekV)) { if (!sample) peekV = v; if (list) peekMails = list; }
  const pool = LOOKS.forRing(set.look).pool.pop, look = L.pop === 'mix' ? pool.filter(x => x !== peekLast)[0 | Math.random() * Math.max(1, pool.length - 1)] || 'cards' : L.pop; peekLast = look; v = { ...v, now: Date.now() };
  const saved = !quiz && peekUserSize[v.kind], s = saved || PEEK.size(look, v), scr = boxScreen(), m = display && display.id === scr.id && (shown || overlay.mode === 'front') ? mid(display) : null, box = wantBox || PEEK.place(s, scr.workArea, m && { ...m, R: R() * 1.25 }), send = () => { if (!peek || peek.isDestroyed()) return; peek.peekV = v; peek.peekLook = look; if (list) peek.peekMails = list; if (opt?.calItems) peek.peekCalItems = opt.calItems; else if (v.kind === 'cal') peek.peekCalItems = []; if (wantPin) { peek.pinned = true; peekPinned = true; clearTimeout(peekT); } peekSetting = true; if (wantBox || !peekPinned || !peek.isVisible()) placeWin(peek, box); peekSetting = false; peek.webContents.send('peek', { op: 'show', view: v, look, per: PEEK.PER[look], pin: peekPinned }); peek.setAlwaysOnTop(true, 'floating'); peek.showInactive(); peek.moveTop(); peekWait(quiz ? 25e4 : PEEK.stay(v)); };
  peekIn = false; if (peek && !peek.isDestroyed()) return send(); peekPinned = wantPin; const w = peek = new BrowserWindow(opts({ ...box, title: 'Alfred shows', alwaysOnTop: true, transparent: false, backgroundColor: '#111419', thickFrame: true, hasShadow: true, roundedCorners: true, resizable: true, minWidth: 340, minHeight: 200 })); w.setMenu(null); w.pinned = wantPin; w.readyFor = send; w.on('will-resize', () => { if (w === peek && !peekPinned) peekWait(3e4); }); w.on('will-move', () => { if (w === peek && !peekPinned) peekWait(3e4); }); w.on('blur', () => { if (!w.isDestroyed() && w.pinned && !busy) setTimeout(() => { if (!w.isDestroyed() && w.pinned && !busy) { w.setAlwaysOnTop(true, 'floating'); w.moveTop(); } }, 120); }); w.on('moved', () => applyDock(w, 'move')); w.on('resized', () => applyDock(w, 'resize')); w.on('resize', () => { const k = w.peekV?.kind || peekV?.kind; if (!peekSetting && !dockBusy && !wantBox && w.isVisible() && !w.isDestroyed() && k && k !== 'quiz') { const b = w.getBounds(); peekUserSize[k] = { width: b.width, height: b.height }; } if (!peekSetting && !dockBusy) scheduleDock(w, 'resize'); }); w.loadFile(page('peek.html')); w.on('closed', () => { pinnedPeeks.delete(w); if (peek === w) { peek = null; peekPinned = false; clearTimeout(peekT); } });
}
/** Builds the calendar items for a quick range ('today' | '7d' | '30d') for Calendar pop-up & right-edge rail. */
function calRangeData(range = '7d') {
  const now = new Date(), at0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()), add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n), T = at0(now);
  const from = range === 'today' ? T : now, to = range === 'today' ? add(T, 1) : add(T, range === '30d' ? 31 : 8);
  const name = range === 'today' ? 'Today' : range === '30d' ? 'In the next 30 days' : 'In the next 7 days';
  const many = range !== 'today';
  const calEvs = calendar ? calendar.between(from, to) : [];
  const L = calEvs.map(e => ({ at: +e.start, end: e.day ? +e.end - 1 : (e.end ? +e.end : null), day: e.day, cal: true, text: e.title + (e.where ? ` in ${e.where}` : ''), _ev: e }));
  for (const i of (reminders?.list() || [])) {
    if (i.kind === 'timer' || (i.event && calendar?.there)) continue;
    const title = i.repeat?.early ? i.text.replace(/ at \d\d:\d\d$/, '') : i.text;
    if (i.repeat) {
      const REP = require('./core/repeat');
      for (let d = at0(from), k = 0; d < to && k < 62; d = add(d, 1), k++) {
        const s = +new Date(d.getFullYear(), d.getMonth(), d.getDate(), i.repeat.h, i.repeat.m);
        if (REP.on(i.repeat, d) && !i.repeat.skip?.includes(s) && s >= +from && s < +to && s >= +now) L.push({ at: s, text: title });
      }
    } else if (i.at >= +from && i.at < +to) L.push({ at: i.at, text: title });
  }
  const key = x => x.text.toLowerCase().split(' ')[0] + x.at, seen = new Set(L.filter(x => x.cal).map(key));
  const list = L.sort((a, b) => a.at - b.at || (b.day ? 1 : 0) - (a.day ? 1 : 0)).filter(x => x.cal || !seen.has(key(x)));
  return { name, list, many, range };
}
/** Opens 2 or 3 Alfred boxes neatly pinned along the right edge of the chosen monitor (Layout 2). */
async function openRail({ kinds = [], screen: scrWant = null } = {}) {
  if (busy) return;
  const all = screen.getAllDisplays();
  let dst = null;
  if (scrWant === 'other') {
    const r = SCREENS.row(all), cur = display || boxScreen(), idx = r.findIndex(d => d.id === cur?.id);
    dst = r.length > 1 ? r[(idx + 1) % r.length] : r[0];
  } else if (scrWant !== null && scrWant !== undefined) {
    dst = SCREENS.pick(scrWant, screenSet(display || boxScreen()));
    if (!dst) return answer(`I cannot find that screen, {sir}. I see ${all.length}. Say: show the screen numbers.`);
  } else dst = boxScreen();
  const rects = RAIL.layout(dst.workArea, kinds), opened = [], skipped = [];
  if (kinds.includes('cal') && rects.cal) {
    const d = calRangeData('7d');
    const v = PEEK.calendar(d.name, d.list, new Date(), d.many, { range: d.range });
    showPeek(v, false, null, { box: rects.cal, pin: true, allowEmpty: true, calItems: d.list.slice(0, 24).map(x => x._ev || null) });
    opened.push('calendar');
  }
  if (kinds.includes('mail') && rects.mail) {
    if (!mail?.there) skipped.push('emails (no Thunderbird inbox found)');
    else {
      try {
        reading = true;
        const { all: l } = await pickMail(mail, { anyAge: true }, set.mailDays);
        if (l.length) {
          inbox = l.slice(0, 12); talk.mailAt = Date.now();
          showPeek(PEEK.mails('Newest emails', l.slice(0, 12), ago, new Date()), false, l.slice(0, 12), { box: rects.mail, pin: true });
          opened.push('emails');
        } else skipped.push('emails (none fetched)');
      } catch (e) { logErr('rail mail: ' + e.message); skipped.push('emails'); }
      finally { reading = false; }
    }
  }
  if (kinds.includes('team') && rects.team) {
    openTeam(null, false, { box: rects.team, pin: true });
    opened.push(teamName());
  }
  const scrLabel = all.length === 1 ? 'your monitor' : dst.id === boxScreen().id ? 'your main monitor' : SCREENS.say(dst, all);
  const join = l => l.length < 2 ? l[0] || '' : l.slice(0, -1).join(', ') + ' and ' + l.at(-1);
  if (!opened.length) return answer('I could not open any of those boxes right now, {sir}.');
  answer(`Pinned ${join(opened)} along the right edge of ${scrLabel}, {sir}.${skipped.length ? ` Skipped ${join(skipped)}.` : ''}`);
}
/** Updates a specific Calendar pop-up window in-place for a chosen range ('today' | '7d' | '30d'), preserving pin/position/size. */
function refreshCalPeek(w, range = '7d') {
  if (!w || w.isDestroyed()) return;
  const r = ['today', '7d', '30d'].includes(range) ? range : '7d';
  const d = calRangeData(r);
  const v = { ...PEEK.calendar(d.name, d.list, new Date(), d.many, { range: r }), now: Date.now() };
  w.peekV = v;
  w.peekCalItems = d.list.slice(0, 24).map(x => x._ev || null);
  if (w === peek) peekV = v;
  const look = w.peekLook || LOOKS.state(set.look).pop || 'combo';
  w.webContents.send('peek', { op: 'show', view: v, look: look === 'mix' ? 'combo' : look, per: PEEK.PER[look === 'mix' ? 'combo' : look] || 4, pin: !!w.pinned });
  if (w === peek && !w.pinned) peekWait(25000);
}
/** Safely removes one calendar event from a peek window after inline Yes confirmation, with backup and undo. */
function removeCalPeek(w, id) {
  if (!w || w.isDestroyed()) return;
  const ev = w.peekCalItems?.[id];
  if (!ev || !ev.file || !ev.uid) return;
  const z = editEvent('remove', [ev], { only: true });
  if (z.undo) talk.did('your calendar is as it was', () => { z.undo(); refreshCalPeek(w, w.peekV?.range || '7d'); });
  refreshCalPeek(w, w.peekV?.range || '7d');
}
// ---------- Korean practice ----------
let korean = null;
function koreanSay(r) {
  if (r.done) closePeek(); else showPeek({ ...r.view, back: S(r.view.back), ko: r.ko, items: [1] }, true);
  reply(S(r.say), { choices: r.choices, mute: true, noNote: true }); const ko = r.ko, me = korean.s; if (aloud()) speak(S(r.speak)); if (ko) (async () => { await pause(400); for (let i = 0; i < 250 && mouth?.on; i++) await pause(100); if (korean.s && korean.s === me && korean.s.i.ko === ko) peek?.webContents.send('peek', { op: 'say', text: ko }); })();
  if (shown) awake(8); overlay.settle(6500);
}
function koreanAct(d) {
  if (d.op === 'how') { const n = korean.streak(), k = Object.values(korean.d.box).filter(b => b[0] >= 3).length; return answer(`${n ? `${n} ${n === 1 ? 'day' : 'days'} in a row, {sir}.` : 'No streak yet, {sir}.'} You are at level ${korean.d.level} of ${KOR.MAX}, ${KOR.LEVELS[korean.d.level - 1].toLowerCase()}, and ${k} sentences sit well.`, { choices: ['5 minutes of Korean'] }); }
  if (d.op !== 'go') { korean.level(d.op === 'first' ? 1 : korean.d.level + (d.op === 'up' ? 1 : -1)); return answer(`Level ${korean.d.level} of ${KOR.MAX} from now on, {sir}: ${KOR.LEVELS[korean.d.level - 1]}.`, { choices: ['5 minutes of Korean'] }); }
  korean.loud = byVoice; koreanSay(korean.start(d.min));
}
async function peekRead(id, target = peek) {
  const src = target?.peekMails || peekMails, m = src[id], put = text => { if (target && !target.isDestroyed()) target.webContents.send('peek', { op: 'text', id, text }); }; if (!m) return put('I do not have that one any more.'); lastMail = m; talk.mailAt = Date.now(); if (target === peek) peekWait(6e4);
  try { const text = mail.text(m); if (!text) return put(`${m.subject}\n\nThere is no text in it that I can read.`); if (set.model === 'off' || !await brain.ready(set.model)) return put(`${m.subject}\n\n${text.slice(0, 900)}`); put(`${m.subject}\n\n${await brain.digest(m, text, { style: 'short' }) || text.slice(0, 900)}`); } catch (e) { logErr('pop-up email: ' + e.message); put('I could not read that one just now.'); }
}
// ---------- memories ----------
// ---------- the pop-up "Your day": calendar and important emails together ----------
const cardNow = () => { const now = new Date(), a = new Date(now.getFullYear(), now.getMonth(), now.getDate()), b = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), c = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2); return CARD.dayCard({ now, events: calendar.between(a, b), later: [...calendar.between(b, c), ...reminders.list().filter(r => r.kind !== 'timer' && r.at >= +b && r.at < +c).map(r => ({ title: r.text.replace(/ at \d\d:\d\d$/, ''), start: new Date(r.at), end: new Date(r.at), day: false }))], reminders: reminders.list() }); };
// Everything he shows goes to the main monitor. Windows keeps a window behind the others when a program opens it by itself, so it stays on top until the user has clicked something else.
const boxScreen = () => mainScreen() || screen.getPrimaryDisplay();
const boxAt = (width, height) => { const a = boxScreen().workArea, w = Math.min(width, a.width - 20), h = Math.min(height, a.height - 20); return { x: Math.round(a.x + (a.width - w) / 2), y: Math.round(a.y + (a.height - h) / 2), width: w, height: h }; };
function toFront(w) { if (!w || w.isDestroyed()) return; w.frontAt = Date.now(); w.setAlwaysOnTop(true, 'floating'); if (w.isMinimized()) w.restore(); w.show(); w.moveTop(); w.focus(); if (!w.frontRule) { w.frontRule = true; w.on('blur', () => { if (!w.isDestroyed() && !w.pinned) w.setAlwaysOnTop(false); }); } }
function openDay() {
  if (busy) return; if (dayWin) { placeWin(dayWin, boxAt(dayWin.getBounds().width, dayWin.getBounds().height)); toFront(dayWin); showDay(); dayMail(); return; }
  const box = boxAt(960, 510), { width, height } = box;
  const w = dayWin = new BrowserWindow(opts({ width, height, title: 'Your day', skipTaskbar: false, icon: img({ colour: 'white', back: true }), transparent: false, backgroundColor: '#111317', thickFrame: true, hasShadow: true, roundedCorners: true })); placeWin(w, box); w.setMenu(null); w.loadFile(page('day.html')); w.on('closed', () => { if (dayWin === w) dayWin = null; });
}
const showDay = () => { if (!dayWin || dayWin.isDestroyed()) return; try { dayWin.webContents.send('state', cardNow()); } catch (e) { logErr('day: ' + e.message); } }; setInterval(() => { if (dayWin) showDay(); }, 20000);
let dayMails = [], dayMailT = 0, dayMailV = null, dayMailBusy = false;
/** The two that matter most of the last days. The AI only gives back numbers, so an email can not make him do anything. */
async function dayMail() {
  const put = v => { if (dayWin && !dayWin.isDestroyed()) dayWin.webContents.send('mails', v); }; if (!mail?.there) return put({ list: [], none: 'No Thunderbird inbox on this PC' }); if (dayMailV && Date.now() - dayMailT < 3e5) return put(dayMailV); if (dayMailBusy) return put({ wait: true }); put({ wait: true }); dayMailBusy = true;
  try {
    const days = set.mailDays || 7, l = await mail.latest({ max: 60, since: new Date().setHours(0, 0, 0, 0) - (days - 1) * 864e5 }), newest = (await mail.latest({ max: 1 }))[0], old = newest && Date.now() - newest.at > 12 * 36e5 ? `The newest one here is from ${ago(newest.at)}. Open Thunderbird to fetch new ones.` : '', ai = l.length && set.model !== 'off' && await brain.ready(set.model), top = ai ? (await brain.weigh(l.slice(0, 40))).slice(0, 2) : [];
    dayMails = top; dayMailV = { list: top.map((m, id) => ({ id, from: m.from, subject: m.subject })), others: Math.max(0, l.length - top.length), hint: top.length ? old : '', none: !l.length ? 'No new emails' : ai ? 'No important emails' : 'My local AI is not running, so I cannot sort them', more: old || (l.length ? 'The others can wait.' : '') }; dayMailT = ai || !l.length ? Date.now() : 0; put(dayMailV);
  } catch (e) { logErr('day emails: ' + e.message); put({ list: [], none: 'I could not read your emails just now' }); } finally { dayMailBusy = false; }
}
async function dayRead(id) {
  const m = dayMails[id], put = text => { if (dayWin && !dayWin.isDestroyed()) dayWin.webContents.send('mailtext', { id, text }); }; if (!m) return; lastMail = m;
  try { const text = mail.text(m); if (!text) return put(`${m.subject}\n\nThere is no text in it that I can read.`); if (set.model === 'off' || !await brain.ready(set.model)) return put(`${m.subject}\n\n${text.slice(0, 600)}`); put(`${m.subject}, ${ago(m.at)}\n\n${await brain.digest(m, text, { style: 'short' }) || text.slice(0, 600)}`); } catch (e) { logErr('day email: ' + e.message); put('I could not read that one just now.'); }
}
function openMemories() { if (mem) { placeWin(mem, boxAt(mem.getBounds().width, mem.getBounds().height)); toFront(mem); return; } const box = boxAt(940, 600); mem = new BrowserWindow(opts({ ...box, minWidth: 460, minHeight: 420, resizable: true, skipTaskbar: false, transparent: false, backgroundColor: '#111317', thickFrame: true, hasShadow: true, roundedCorners: true, title: "Alfred's memories", icon: img({ colour: 'white', back: true }) })); placeWin(mem, box); mem.setMenu(null); mem.loadFile(page('memory.html')); mem.once('ready-to-show', () => toFront(mem)); mem.on('closed', () => { mem = null; }); }
const memCat = m => (m.of === 'butler' || /^butler'?s rule:/i.test(m.text)) ? 'Rules' : m.habit ? 'Habits' : 'Preferences';
function showMemories() { if (mem) mem.webContents.send('maybe', memory.waiting().filter(m => m.habit).map(m => ({ id: m.id, text: m.text }))); if (mem) mem.webContents.send('memories', memory.active.map(m => ({ id: m.id, text: m.text, cat: memCat(m), uses: m.uses || 0, dot: m.dot, strength: memory.strength(m), when: `${longDate(new Date(m.made))}${m.uses ? `, mentioned ${m.uses === 1 ? 'once' : m.uses + ' times'}` : ''}` })).reverse()); }

// ---------- settings and menu ----------
function settingsState() {
  const models = brain?.list || [];
  const model = set.model === 'off' ? 'off' : (set.model && models.includes(set.model) ? set.model : brain?.model || null);
  const ai = { found: team.detected(), custom: AIS.cleanCustom(set.aiCustom), enabled: AIS.cleanEnabled(set.aiEnabled), preferred: AIS.cleanPreferred(set.aiFirst) };
  return { musicAt: youtube() ? 'youtube' : 'spotify', size: set.size, look: set.look, decide: set.decide, notice: Object.fromEntries(Object.keys(HABITS.KINDS).map(k => [k, mayNotice(k)])), self: Object.fromEntries(['tidy', 'prepare', 'care', 'learn', 'character'].map(k => [k, !!self?.on(k)])), day: set.day, button: set.button, login: !!set.login, autoUpdate: !!set.autoUpdate, model, models, online: set.online, ai, aloud: set.aloud, talk: set.talk, orders: set.orders, walk: walk ? (walk.d.on ? String(walk.d.every) : 'off') : 'off', float: walk?.d.style || 'deep', study: set.study, away: set.away, journal: set.journal, learning: set.learning, sink: set.sink || null, sinkNow, sinks, buildersPC, devMode: isDev(), smart: models.includes(SMART), hasHuman: !!humanDir(), human: set.newVoice === true };
}
function openSettings() { if (cfg) { placeWin(cfg, boxAt(cfg.getBounds().width, cfg.getBounds().height)); toFront(cfg); return; } const box = boxAt(760, 620); cfg = new BrowserWindow(opts({ ...box, minWidth: 460, minHeight: 420, resizable: true, skipTaskbar: false, transparent: false, backgroundColor: '#111317', thickFrame: true, hasShadow: true, roundedCorners: true, title: "Alfred's settings", icon: img({ colour: 'white', back: true }) })); placeWin(cfg, box); cfg.setMenu(null); cfg.loadFile(page('settings.html')); cfg.once('ready-to-show', () => toFront(cfg)); cfg.on('closed', () => { cfg = null; }); freshSinks().then(showSettings).catch(() => {}); }
function showSettings() { if (cfg && !cfg.isDestroyed()) cfg.webContents.send('settings', SETTINGS.rows(settingsState())); }
function applySetting(id, v) {
  if (id === 'size') setSize(v);
  else if (id === 'lookIn' || id === 'lookOut') { const k = id === 'lookIn' ? 'in' : 'out'; set.look = { ...LOOKS.state(set.look), [k]: v }; saveSet(); showLook(k); }
  else if (id === 'day') { set.day = v; dayAt = 0; saveSet(); push(); }
  else if (id === 'button') { set.button = v; saveSet(); showLaunch(); }
  else if (id === 'spot') { set.spot = null; saveSet(); showLaunch(); }
  else if (id === 'login') setLogin(v);
  else if (id === 'autoUpdate') { set.autoUpdate = !!v; saveSet(); if (set.autoUpdate && set.online !== false) checkGithubUpdate(false); }
  else if (id === 'checkUpdate') { checkGithubUpdate(true); }
  else if (id === 'setupWizard') { openSetup(false); }
  else if (id === 'model') { if (v === 'off') { brain.free(); set.model = 'off'; saveSet(); } else if (v === 'on') { set.model = null; saveSet(); warmT = 0; warmUp(); } else { brain.free(); set.model = v; warmT = 0; saveSet(); } }
  else if (id === 'orders') { set.orders = v; saveSet(); }
  else if (id === 'devMode') { set.devMode = !!v; saveSet(); }
  else if (id === 'aiFirst') { set.aiFirst = AIS.cleanPreferred(v); syncTeamConfig(); saveSet(); }
  else if (id.startsWith('ai-') && AIS.PROVIDERS.includes(id.slice(3))) { set.aiEnabled = { ...AIS.cleanEnabled(set.aiEnabled), [id.slice(3)]: !!v }; syncTeamConfig(); saveSet(); }
  else if (id === 'aiConnect') { connectAI().catch(e => logErr('connectAI: ' + e.message)); }
  else if (id === 'aiReset') { set.aiCustom = {}; syncTeamConfig(); saveSet(); }
  else if (id === 'walk') { walk?.set(v === 'off' ? { on: false } : { on: true, every: +v }); if (v === 'off' && out) comeBack(); }
  else if (id === 'float') { walk?.set({ style: v }); if (!busy && !set.hid) stroll(); }
  else if (id === 'study') { set.study = v; saveSet(); }
  else if (id === 'away') { set.away = +v; saveSet(); }
  else if (id === 'journal' || id === 'learning') { set[id] = v; saveSet(); }
  else if (id === 'smarter') smarter();
  else if (id === 'bigTest') bigTest();
  else if (id === 'stressTest') stressTest();
  else if (id === 'checkPC') checkPC();
  else if (id.startsWith('notice-')) setNotice(id.slice(7), v);
  else if (id.startsWith('self-')) self.set(id.slice(5), !!v);
  else if (id === 'lookPop') { set.look = { ...LOOKS.state(set.look), popOff: v === 'off', ...(v === 'off' ? {} : { pop: v }) }; saveSet(); if (v !== 'off') showLook('pop'); else closePeek(); }
  else if (id === 'decide') talk.setDecide(v);
  else if (id === 'online') { set.online = v; talk.team = set.online !== false; saveSet(); }
  else if (id === 'human') { const x = useHuman(v); if (set.aloud !== 'never' && !busy) speak(x); }
  else if (id === 'musicAt') { set.musicAt = v; saveSet(); }
  else if (id === 'aloud') { set.aloud = v; if (v === 'never') mouth.hush(); saveSet(); }
  else if (id === 'sink') { const d = sinks.find(x => x.id === v); if (v === 'normal' || d) { setSinkChoice(d || null); if (set.aloud !== 'never') speak(S(d ? 'I shall talk from here, {sir}.' : 'Back to the normal sound, {sir}.')); } }
  else if (id === 'talk') { set.talk = v; saveSet(); }
}
/** Shows a version of how he comes or goes, in front of the windows */
function showLook(kind) { if (busy || flying) return; if (kind === 'pop') { showPeek(peekV || PEEK.example(new Date()), true); return; } if (!shown) call(false); overlay.rise(); push(); overlay.hold(); ring.webContents.send('try', { kind, look: LOOKS.forRing(set.look) }); awake(8); overlay.settle(kind === 'out' ? 6500 : 4500); }
const saveSet = () => { store.save('settings', set); menu(); chatMenu(); showSettings(); };
function setSize(s) { set.size = s; saveSet(); if (shown) putRing(display); push(); }
function setLogin(on) { set.login = on; if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: on }); saveSet(); }
let updateChecking = false;
async function checkGithubUpdate(manual = true) {
  if (updateChecking) return;
  if (set.online === false) { if (manual) { openChat(); answer('Online checks are switched off in Settings, {sir}.'); } return; }
  const cfg = RELAY.loadConfig();
  if (!UPDATER.validRepo(cfg.githubRepo)) {
    if (manual) { openChat(); answer('GitHub Releases is not linked to a repository yet, {sir}.'); }
    return;
  }
  updateChecking = true;
  try {
    if (manual) { openChat(); reply(S('Checking GitHub Releases for updates, {sir}.'), { noNote: true }); }
    const res = await UPDATER.check({ repo: cfg.githubRepo, current: app.getVersion() });
    if (!res.ok) {
      if (manual) answer('I could not reach GitHub Releases just now, {sir}.');
      return;
    }
    if (res.upToDate) {
      if (manual) answer(`You are already on the newest version of Alfred (v${res.current}), {sir}.`);
      return;
    }
    openChat();
    const msg = S(`Alfred v${res.latest} is available on GitHub, {sir} (you have v${res.current}):\n${res.bullets}\n\nShall I open the release page so you can download it?`);
    ask(msg, y => {
      if (!y) return S('Very good, {sir}. Not now.');
      shell.openExternal(res.htmlUrl);
      return S('Opening the GitHub release page, {sir}.');
    }, false);
  } catch (e) {
    logErr('updater: ' + e.message);
    if (manual) answer('I could not check for updates just now, {sir}.');
  } finally {
    updateChecking = false;
  }
}
function triageReports() {
  openChat();
  if (!isDev()) return answer('Bug report triage is only available in Developer mode, {sir}.');
  openBugs();
  const st = BUGINBOX.loadState(app.getPath('userData'), set.bugStates || {});
  if (!st.hasKey) return answer('Opened your Creator Bug Inbox, {sir}. Click "Set up Creator Key" to generate your PC A private key.');
  if (!st.valid) return answer('Opened your Creator Bug Inbox, {sir}. No encrypted bug reports are waiting yet.');
  const head = `${st.valid} report${st.valid === 1 ? '' : 's'} (${st.counts.all} unique, ${st.counts.new} new):`;
  const bullets = st.items.slice(0, 6).map(g => `- ${g.title}${g.count > 1 ? ` (${g.count}x)` : ''}${g.version ? ` [v${g.version}]` : ''}`);
  answer(`${head}\n${bullets.join('\n')}`, { noNote: true });
}
let bugsOwner = { verified: false, login: '' };
function bugNewCount() {
  try {
    if (!BUGINBOX.hasKey(app.getPath('userData'))) return 0;
    return BUGINBOX.loadState(app.getPath('userData'), set.bugStates || {}).counts.new;
  } catch { return 0; }
}
function showBugs(statusMsg) {
  if (!bugsWin || bugsWin.isDestroyed() || !isDev()) return;
  const ud = app.getPath('userData');
  const pr = BUGINBOX.pruneExpiredFixed(ud, set.bugStates || {});
  if (pr.pruned > 0) {
    set.bugStates = pr.statusMap;
    store.save('settings', set);
    chatMenu();
  }
  const msg = statusMsg || (pr.pruned > 0 ? `Auto-deleted ${pr.pruned} fixed report${pr.pruned === 1 ? '' : 's'} older than 30 days.` : undefined);
  const st = BUGINBOX.loadState(ud, set.bugStates || {}, { ownerVerified: bugsOwner.verified, ownerLogin: bugsOwner.login, statusMsg: msg });
  bugsWin.webContents.send('bugs', { ...st, pinned: !!bugsWin.pinned });
}
function openBugs() {
  if (!isDev()) return;
  if (bugsWin && !bugsWin.isDestroyed()) { toFront(bugsWin); showBugs(); return; }
  const box = boxAt(660, 540);
  const w = bugsWin = new BrowserWindow(opts({ ...box, minWidth: 380, minHeight: 300, resizable: true, title: 'Creator Bug Inbox', skipTaskbar: false, icon: img({ colour: 'white', back: true }), transparent: false, backgroundColor: '#111317', thickFrame: true, hasShadow: true, roundedCorners: true }));
  placeWin(w, box); w.setMenu(null); w.loadFile(page('bugs.html'));
  w.readyFor = () => { if (!w.isDestroyed()) { toFront(w); showBugs(); } };
  w.on('moved', () => applyDock(w, 'move'));
  w.on('resize', () => scheduleDock(w, 'resize'));
  w.on('resized', () => applyDock(w, 'resize'));
  w.on('closed', () => { if (bugsWin === w) bugsWin = null; });
}
function bugsAction(v) {
  if (!isDev() || !bugsWin || bugsWin.isDestroyed() || !v || typeof v !== 'object') return;
  const ud = app.getPath('userData');
  if (v.op === 'pin') {
    bugsWin.pinned = !!v.on;
    bugsWin.setAlwaysOnTop(bugsWin.pinned, 'floating');
    if (bugsWin.pinned) bugsWin.moveTop();
    return;
  }
  if (v.op === 'setupKey') {
    try {
      const pubJson = path.join(path.dirname(app.getPath('exe')), 'project', 'core', 'public-keys.json');
      const r = BUGINBOX.ensureKey(ud, { publicKeysJson: pubJson });
      showBugs(r.created ? 'PC A Creator Key created outside the project folder.' : 'PC A Creator Key is already ready.');
      chatMenu();
    } catch (e) { logErr('bugkey: ' + e.message); showBugs('Could not create key: ' + e.message); }
    return;
  }
  if (v.op === 'testReport') {
    try {
      const r = BUGINBOX.createTestReport(ud, app.getVersion());
      showBugs(r.ok ? `Sealed and decrypted test report (#${r.id.slice(0, 8)}).` : 'Set up your Creator Key first.');
      chatMenu();
    } catch (e) { logErr('bugtest: ' + e.message); showBugs('Could not create test report.'); }
    return;
  }
  if (v.op === 'sync') {
    if (set.online === false) return showBugs('Online checks are switched off in Settings.');
    const cfg = RELAY.loadConfig();
    const targetRepo = cfg.reportsRepo || cfg.githubRepo;
    if (!targetRepo) return showBugs('No private GitHub reports repo linked yet in core/public-keys.json.');
    const r = BUGINBOX.syncGitHub(ud, targetRepo);
    if (!r.ok) {
      if (r.why === 'not-owner') return showBugs(`Blocked: GitHub user "${r.login || 'none'}" is not the owner "${r.expected}".`);
      if (r.why === 'repo-not-found') return showBugs(`Private repo ${r.repo} does not exist on GitHub yet — create it as a Private repo on GitHub.`);
      if (r.why === 'auth-failed') return showBugs(`GitHub sign-in failed for ${r.repo}. Sign in as the repo owner on PC A.`);
      if (r.why === 'gh-unavailable') return showBugs('Install git or GitHub CLI on PC A to sync reports.');
      return showBugs('Could not sync from GitHub just now.');
    }
    bugsOwner = { verified: true, login: r.login };
    showBugs(`Owner verified (${r.login}) via ${r.method || 'git'} — synced ${r.added} new report${r.added === 1 ? '' : 's'} from ${targetRepo}.`);
    chatMenu();
    return;
  }
  if (v.op === 'status' && typeof v.fp === 'string' && BUGINBOX.VALID_STATUS.has(v.status)) {
    set.bugStates = BUGINBOX.setStatusEntry(set.bugStates, v.fp, v.status);
    saveSet();
    showBugs(v.status === 'fixed' ? 'Marked Fixed (auto-deletes after 30 days, or click Delete anytime).' : `Updated status to ${v.status === 'reviewing' ? 'In Progress' : 'New'}.`);
    return;
  }
  if (v.op === 'delete' && typeof v.fp === 'string') {
    const clean = BUGINBOX.cleanStatuses(set.bugStates);
    if (clean[v.fp]?.status !== 'fixed') return showBugs('Mark a report as Fixed before deleting it.');
    const st = BUGINBOX.loadState(ud, clean);
    const item = st.items.find(x => x.fp === v.fp);
    const ids = item ? item.ids : (Array.isArray(v.ids) ? v.ids : []);
    BUGINBOX.deleteReport(ud, ids);
    delete clean[v.fp];
    set.bugStates = clean;
    saveSet();
    showBugs('Deleted fixed bug report.');
    return;
  }
  if (v.op === 'copy' && typeof v.fp === 'string') {
    const st = BUGINBOX.loadState(ud, set.bugStates || {});
    const item = st.items.find(x => x.fp === v.fp);
    if (item) {
      clipboard.writeText(BUGINBOX.formatForAI(item));
      showBugs(`Copied "${item.title.slice(0, 48)}" for Claude / Gemini.`);
    }
  }
}
let demo = 0;
async function demoJobs() { const me = ++demo, go = async (name, total, ms, est) => { const id = jobs.start(name, { kind: 'demo-' + name, total, estimate: est }); for (let i = 1; i <= total; i++) { await pause(ms); if (me !== demo) return; jobs.update(id, i); push(); } jobs.finish(id); push(); if (total === 90) finished(S('The big one is finished, {sir}. This was only a demonstration.')); }; call(false); go('Demo: 12 emails', 12, 250, null); go('Demo: 20 pages', 20, 450, null); go('Demo: 90 files', 90, 220, 6e4); }
// ---------- a look at this PC: reads only, installs nothing ----------
let checking = false;
async function checkPC() {
  if (checking) return; checking = true; const me = ++demo, fs = require('fs'); openChat(); reply(S('I am looking at your PC, {sir}. Nothing will be changed.'));
  const s = await pc.specs(), screens = screen.getAllDisplays().map(d => ({ w: Math.round(d.size.width * d.scaleFactor), h: Math.round(d.size.height * d.scaleFactor), scale: d.scaleFactor, hz: Math.round(d.displayFrequency || 0) })), list = (await brain.ready(set.model), await pc.models()), g = s.gpus[0];
  const done = tests => { const f = path.join(app.getPath('userData'), 'PC check.txt'); fs.writeFileSync(f, pc.report(s, screens, list, tests)); checking = false; const best = tests.filter(t => !t.error && t.asked).sort((a, b) => b.right - a.right)[0]; finished(S('The PC check is ready, {sir}.')); reply(S(best && best.right < 8 ? `None is good enough yet, {sir}. ${best.model} came closest: ${best.right} of ${best.asked} right. The full list is in the file I opened.` : best ? `${best.model} did best, {sir}: ${best.right} of ${best.asked} right. The full list is in the file I opened.` : 'The full list is in the file I opened, {sir}.')); if (!process.env.ALFRED_TEST) shell.openPath(f); return f; };
  reply(g ? `${g.name}${g.gb ? `, ${g.gb} GB` : ''}. ${s.ram ? `Normal memory: ${s.ram} GB.` : ''}` : S('I could not read the graphics card, {sir}.'));
  if (!list?.length) return done([]);
  ask(`I found ${list.length} local AI${list.length > 1 ? 's' : ''}, {sir}. Shall I time ${list.length > 1 ? 'them' : 'it'}? It uses the graphics card for a few minutes.`, y => { if (!y) { done([]); return 'As you wish, {sir}.'; } (async () => { const id = jobs.start('Timing the local AI', { kind: 'pc-check', total: list.length * (pc.ASK.length + 1) }), out = []; let n = 0; for (const m of list) { if (me !== demo) break; out.push(await pc.time(m.name, { base: m.base, step: () => { jobs.update(id, ++n); push(); }, stopped: () => me !== demo })); n = out.length * (pc.ASK.length + 1); jobs.update(id, n); } if (me === demo) jobs.finish(id); push(); done(out); })(); return 'Very good, {sir}. You can keep working.'; });
}
function menu() {
  if (!tray) return; const M = (label, click, x = {}) => ({ label, click, ...x });
  tray.setContextMenu(Menu.buildFromTemplate([
    M('Open chat', openChat),
    M(set.hid ? 'Bring Alfred back' : 'Call or hide Alfred', () => shown && !set.hid ? hide() : call()),
    M('Settings', openSettings),
    { type: 'separator' },
    M('Stop everything', stopAll),
    M('Quit Alfred', () => app.quit())
  ]));
}
async function openSetup(isFirstRun = false) {
  if (setupWin && !setupWin.isDestroyed()) { toFront(setupWin); return; }
  const box = boxAt(840, 640);
  const w = setupWin = new BrowserWindow(opts({ ...box, minWidth: 520, minHeight: 460, resizable: true, title: 'Alfred Setup', skipTaskbar: false, icon: img({ colour: 'white', back: true }), transparent: false, backgroundColor: '#111317', thickFrame: true, hasShadow: true, roundedCorners: true }));
  w.isFirstRun = !!isFirstRun;
  placeWin(w, box); w.setMenu(null); w.loadFile(page('setup.html'));
  w.readyFor = async () => {
    if (w.isDestroyed()) return;
    toFront(w);
    let specs = {};
    try { specs = await pc.specs(); } catch {}
    const env = SETUP.detectEnvironment({
      pcSpecs: specs,
      mailThere: !!mail?.there,
      models: brain?.list || [],
      detectedAIs: team?.detected?.() || [],
      set
    });
    if (!w.isDestroyed()) w.webContents.send('setup', { env });
  };
  w.on('closed', () => { if (setupWin === w) setupWin = null; });
}
async function setupAction(v) {
  if (!setupWin || setupWin.isDestroyed() || !v || typeof v !== 'object') return;
  if (v.op === 'getTb') { shell.openExternal(SETUP.THUNDERBIRD_URL); return; }
  if (v.op === 'recheckTb') {
    mail = new Mail([path.join(app.getPath('appData'), 'Thunderbird', 'Profiles')]);
    if (!setupWin.isDestroyed()) setupWin.webContents.send('setup', { tbFound: !!mail?.there });
    return;
  }
  if (v.op === 'pickCal') {
    const r = await dialog.showOpenDialog(setupWin, { title: 'Choose a folder with .ics calendar files', properties: ['openDirectory'] });
    if (!r.canceled && r.filePaths[0] && !setupWin.isDestroyed()) setupWin.webContents.send('setup', { calDir: r.filePaths[0] });
    return;
  }
  if (v.op === 'pickPrivate') {
    const r = await dialog.showOpenDialog(setupWin, { title: 'Choose a folder Alfred must never search', properties: ['openDirectory'] });
    if (!r.canceled && r.filePaths[0] && !setupWin.isDestroyed()) setupWin.webContents.send('setup', { addPrivate: r.filePaths[0] });
    return;
  }
  if (v.op === 'connectAI') {
    await connectAI().catch(e => logErr('setup connectAI: ' + e.message));
    if (setupWin && !setupWin.isDestroyed()) setupWin.webContents.send('setup', { detectedAIs: team?.detected?.() || [] });
    return;
  }
  if (v.op === 'finish') {
    const models = brain?.list || [];
    const { nextSet, wantSmartDownload } = SETUP.applyChoices(set, v.choices || {}, { hasSmart: models.includes(SMART) });
    Object.assign(set, nextSet);
    set.step = Math.max(set.step || 0, FIRST.length);
    if (set.calDir) {
      const home = path.dirname(app.getPath('exe'));
      calendar = new Calendar([set.calDir, path.join(home, 'calendar'), path.join(home, '..', 'calendar')]);
    }
    talk.team = set.online !== false;
    setLogin(!!set.login);
    if (set.model === 'off') brain?.free();
    else warmUp();
    saveSet();
    push();
    const w = setupWin;
    if (w && !w.isDestroyed()) w.close();
    if (wantSmartDownload) smarter();
    openChat();
    reply(S('All ready, {sir}. Try: remind me in 10 minutes to stretch.'));
    words(S('At your service, {sir}.'));
  }
}
function begin() {
  shown = true; putRing(screen.getPrimaryDisplay()); push(); ring.webContents.send('gather'); awake(30);
  if (process.env.ALFRED_TEST) {
    setTimeout(() => words(S(`${greet()}. I am Alfred.`), 6), 2600);
    setTimeout(() => { openChat(); reply(FIRST[set.step].ask(), { choices: FIRST[set.step].choices }); }, 5200);
    return;
  }
  setTimeout(() => words(S(`${greet()}. I am Alfred.`), 6), 1800);
  setTimeout(() => openSetup(true), 2400);
}

ipcMain.on('ui', (e, what, v) => {
  const w = BrowserWindow.fromWebContents(e.sender); if (!w) return;
  if (w === launch) { if (what === 'ready') { launch.ready = true; showLaunch(); pushLaunch(true); } if (what === 'open') { grab = null; openChat(); } if (what === 'drag') drag(v); return; }
  if (w === ring) { if (what === 'drag' && typeof v === 'string') { dragRing(v); return; } if (what === 'ready') { ringReady = true; lastState = ''; push(); if (set.step < FIRST.length && !shown) begin(); else if (!shown && set.shown !== false) { putRing(freeDisplay()); shown = true; quietAt = 0; push(); } } if (what === 'faded') { overlay.faded(); return; } if (what === 'spots' && Array.isArray(v)) { spots = v.filter(s => Array.isArray(s) && s.length === 4 && s.every(Number.isFinite)).slice(0, 4); return; } if (what === 'tick' || what === 'untick') { const i = todo.d.items.find(q => q.id === +v); if (i) { if (what === 'tick') { if (todo.finish(i.id)) talk.did(`${i.text} is back on the list`, () => todo.reopen(i.id)); } else todo.reopen(i.id); const odd = what === 'tick' && again.tick(i.id) === 'odd'; dayAt = 0; awake(); push(); desk(true); alive(); if (odd) oddTick(i); } return; } if (what === 'asleep' && !shown && !jobs.view().length && !overlay.onTop) ring.hide(); return; }
  if (w === chat) { if (what === 'menu' && typeof v === 'string') return chatButton(v); if (chatBig && (what === 'height' || what === 'chatsize')) return; if (what === 'reporting') { reporting = v === true; return; } if (what === 'mic') { if (phase === 'on') { if (micOn) earStop(); } else if (phase === 'idle' || phase === 'skip') { micOn = true; earStart(); } return; } if (what === 'draft') { chat.webContents.send('draft', draftOf(v)); return; } if (what === 'report' && typeof v === 'string' && v.trim()) { reporting = false; sendReport(v); return; } if (what === 'ready') { chatReady = true; const c = CHATSIZE.clampSize(set.chatSize, spotAt().a); chatW = c.w; chatOpenH = c.h; chat.webContents.send('chatsize', { w: chatW, h: chatOpenH, maxW: c.maxW, maxH: c.maxH }); chat.webContents.send('old', { log: chatLog.slice(-40), choices: waitingChoices, sir: sir() }); desk(true); sizeChat(); chatMenu(); focusChat(); if (chatBig) chat.setAlwaysOnTop(false); } if (what === 'said' && typeof v === 'string') { byVoice = false; mouth.hush(); said(v.slice(0, 500)); } if (what === 'close') { mouth.hush(); closeChat(); } if (what === 'left') goneChat(); if (what === 'height' && Number.isFinite(v)) { chatH = v; sizeChat(); } if (what === 'chatsize' && v && typeof v === 'object') { const a = spotAt().a, c = CHATSIZE.clampSize({ w: v.w ?? chatW, h: v.openH ?? chatOpenH }, a); chatW = c.w; chatOpenH = c.h; if (Number.isFinite(v.h)) chatH = v.h; sizeChat(); if (v.save) { set.chatSize = { w: chatW, h: chatOpenH }; store.save('settings', set); } return; } if (what === 'tick') { const i = todo.open.find(x => x.id === +v); if (i) { const how = again.tick(i.id); todo.finish(i.id); talk.did(`${i.text} is back on the list`, () => todo.reopen(i.id)); if (how !== 'first') { alive(); if (how === 'odd') oddTick(i); return; } const nx = todo.today()[0]; answer(`Well done, {sir}.${nx ? ` ${nx.text} is next.` : ' The list is empty.'}`); alive(); } return; } if (what === 'untick') { todo.reopen(+v); alive(); return; } if (what === 'unremind') { reminders.remove(+v); reply(S('Undone, {sir}.')); return; } if (what === 'unremember' && /^w\d+$/.test(v)) { wishes.remove(+v.slice(1)); reply(S('Off the list, {sir}.')); return; } if (what === 'unremember') { memory.forget(+v); showMemories(); push(); reply(S('Forgotten, {sir}.')); } return; }
  if (w === earWin) { if (what === 'ready') earReady(); if (what === 'ear') earSays(v || {}); return; }
  if (w === peek || pinnedPeeks.has(w)) { if (what === 'ready') w.readyFor?.(); if (w === peek && what === 'peek' && v?.op === 'answer' && korean?.on) { byVoice = !!korean.loud; return void said(String(v.t).slice(0, 200)); } if (w === peek && what === 'peek' && v?.op === 'gone' && korean?.on) koreanSay(korean.finish()); if (what === 'peek' && v) { if (v.op === 'gone') w.close(); if (v.op === 'pin') { w.pinned = !!v.on; if (w === peek) peekPinned = w.pinned; if (w.pinned) { if (w === peek) clearTimeout(peekT); w.setAlwaysOnTop(true, 'floating'); w.moveTop(); } else { w.setAlwaysOnTop(false); if (w === peek) peekWait(12000); } } if (w === peek && v.op === 'in') peekIn = true; if (w === peek && v.op === 'out') { peekIn = false; peekWait(9000); } if (w === peek && v.op === 'use') peekWait(2e4); if (v.op === 'read' && Number.isInteger(v.id)) peekRead(v.id, w); if (v.op === 'range' && ['today', '7d', '30d'].includes(v.range)) refreshCalPeek(w, v.range); if (v.op === 'remove' && Number.isInteger(v.id)) removeCalPeek(w, v.id); } return; }
  if (w === mem) { if (what === 'ready') showMemories(); if (what === 'close') mem.close(); if (what === 'maybe' && v && Number.isInteger(v.id)) { const m = memory.get(v.id); if (m?.status === 'waiting' && m.habit) { if (questions.cur && questions.cur.text.includes(m.text)) questions.cur = null; habitAnswer({ id: m.habit, kind: m.of, text: m.text }, v.yes === true); seen(); } } if (what === 'forget') { memory.forget(+v); showMemories(); push(); } if (what === 'toai') { const m = memory.get(+v); if (m && wishes.add(m.text, 'idea')?.item) { memory.forget(m.id); showMemories(); push(); } } return; }
  if (w === dayWin) { if (what === 'ready') { showDay(); if (!dayWin.isVisible()) toFront(dayWin); dayMail(); } if (what === 'height' && Number.isFinite(v)) { const b = dayWin.getBounds(), a = screen.getDisplayMatching(b).workArea, h = Math.round(Math.max(300, Math.min(v, a.height - 20))); if (h !== b.height) { const y = dayWin.isVisible() ? b.y : a.y + (a.height - h) / 2; placeWin(dayWin, { ...b, height: h, y: Math.round(Math.max(a.y, Math.min(y, a.y + a.height - h))) }); } } if (what === 'close') dayWin.close(); if (what === 'mail' && Number.isInteger(v)) dayRead(v); return; }
  if (w === teamWin) { if (what === 'ready') w.readyFor?.(); if (what === 'close') w.close(); if (what === 'team' && v) { if (v.op === 'pin') { w.pinned = !!v.on; w.byItself = false; clearTimeout(teamT); w.setAlwaysOnTop(w.pinned, 'floating'); } if (v.op === 'use') { w.byItself = false; clearTimeout(teamT); } if (v.op === 'in') teamIn = true; if (v.op === 'out') teamIn = false; if (v.op === 'reply' && Number.isInteger(v.id) && typeof v.text === 'string') { w.byItself = false; clearTimeout(teamT); followUpTeam(v.id, v.text.trim()); } if (v.op === 'severity' && Number.isInteger(v.id) && typeof v.sev === 'string') { if (teamLog?.setSeverity(v.id, v.sev)) showTeam(v.id); } if (v.op === 'build' && Number.isInteger(v.id)) { w.byItself = false; clearTimeout(teamT); buildFromThread(v.id); } if (v.op === 'delete' && Number.isInteger(v.id)) { if (teamLog?.remove(v.id)) showTeam(); } } return; }
  if (w === bugsWin) { if (what === 'ready') w.readyFor?.(); if (what === 'close') w.close(); if (what === 'bugs') bugsAction(v); return; }
  if (w === setupWin) { if (what === 'ready') w.readyFor?.(); if (what === 'close') w.close(); if (what === 'setup') setupAction(v).catch(e => logErr('setup: ' + e.message)); return; }
  if (w === cfg) { if (what === 'ready') showSettings(); if (what === 'close') cfg.close(); if (what === 'set' && v && typeof v === 'object' && SETTINGS.check(v.id, v.value, settingsState())) applySetting(v.id, v.value); return; }
  if (what === 'ready' && w.readyFor) w.readyFor();
});
app.on('web-contents-created', (_e, c) => { c.setWindowOpenHandler(() => ({ action: 'deny' })); c.on('will-navigate', e => e.preventDefault()); });
app.on('second-instance', () => call()); app.on('window-all-closed', () => {}); app.on('before-quit', () => { stopFling(); app.quitting = true; alive1('goodbye'); if (habits?.dirty) habits.save(); team.stop(); brain?.quit(); ear?.free(); mouth?.end(); if (store) store.save('chat', chatLog); try { journal?.take(chatLog); journal?.flush(); } catch { /* the chat itself is safe */ } clearTimeout(ticking); clearTimeout(freeT); for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.destroy(); }); // no waiting for hidden windows
app.whenReady().then(() => {
  session.defaultSession.setSpellCheckerEnabled(false);
  const isEar = w => !!earWin && !earWin.isDestroyed() && w === earWin.webContents;
  session.defaultSession.setPermissionRequestHandler((w, p, ok, d) => ok(isEar(w) && (p === 'speaker-selection' || (p === 'media' && (d.mediaTypes || []).every(t => t === 'audio'))))); // only his ears, only sound
  session.defaultSession.setPermissionCheckHandler((w, p, _o, d) => isEar(w) && (p === 'speaker-selection' || (p === 'media' && d?.mediaType !== 'video'))); // lets earWin read output labels and use setSinkId, never video
  session.defaultSession.webRequest.onBeforeRequest((d, ok) => ok({ cancel: !/^(file|devtools|data|blob):/.test(d.url) })); // stage 1 needs no internet, so none is allowed
  const codec = safeStorage.isEncryptionAvailable() ? { encrypt: s => safeStorage.encryptString(s), decrypt: b => safeStorage.decryptString(b) } : null;
  store = new Store(path.join(app.getPath('userData'), 'alfred'), codec);
  set = { sir: 'sir', size: 'normal', step: 0, login: false, key: false, ...store.load('settings', {}) };
  syncTeamConfig();
  memory = new Memory(store); todo = new Todo(store); reminders = new Reminders(store); reminders.past = new (require('./core/past').Past)(store); jobs = new Jobs(store); questions = new Questions(); chatLog = store.load('chat', []); teamLog = new (require('./core/teamlog').TeamLog)(store); memory.fade();
  brain = new Brain({ act: ACT, start: !process.env.ALFRED_NOSTART, dirs: [set.modelDir, path.join(path.dirname(app.getPath('exe')), 'models'), path.join(path.dirname(app.getPath('exe')), '..', 'models')] }); brain.seed(chatLog);
  const home = path.dirname(app.getPath('exe')); ear = new Ear({ start: !process.env.ALFRED_NOSTART, dirs: [path.join(home, 'whisper'), path.join(home, '..', 'whisper')] });
  makeMouth();
  // the list for his builders: beside the notes for the online AIs when that folder is there, otherwise with his own files
  const near = path.join(path.dirname(app.getPath('exe')), '..', 'notes-for-outsourced-ai', 'notes-for-claude'), fsx = require('fs');
  buildersPC = fsx.existsSync(near); wishes = new Wishes(store, path.join(set.wishDir || (fsx.existsSync(near) ? near : app.getPath('userData')), 'alfred-wish-list.md')); if (wishes.open.length) wishes.write();
  calendar = new Calendar([set.calDir, path.join(home, 'calendar'), path.join(home, '..', 'calendar')]); apps = store.load('apps', []);
  for (const m of [...memory.active]) if (/^(?:that|this|it)\.?$/i.test(m.text)) memory.forget(m.id); // an old mistake: "remember that" kept only the word "that"
  for (const i of reminders.d.items) if (nameOf(i.text) !== i.text) { i.text = nameOf(i.text); reminders.save(); }
  if (buildersPC && !set.butler) { // once: general rules of a good butler, never anything about the user. They stand in his memory window and can be deleted there
    try { const fs = require('fs'), f = store.file('memory'); if (fs.existsSync(f)) fs.copyFileSync(f, f + '.before-butler'); for (const t of require('./core/butler').RULES) { const r = memory.remember(t, { source: 'app', kind: 'fact' }); if (r.ok && !r.again) r.item.of = 'butler'; } memory.save(); set.butler = true; store.save('settings', set); setTimeout(() => noteVoice(`butler rules in memory: ${memory.active.filter(m => m.of === 'butler').length}`), 3000); } catch (e) { logErr('butler: ' + e.message); }
  }
  if (buildersPC && !set.testTidy) { set.testTidy = true; store.save('settings', set); let r = 0, m = 0; for (const i of [...reminders.list()]) if (/\boven\b/i.test(i.text)) { reminders.remove(i.id); r++; } for (const x of [...memory.active]) if (/pink letters|greenhouse plan/i.test(x.text)) { memory.forget(x.id); m++; } setTimeout(() => noteVoice(`test traces taken away: ${r} reminders, ${m} memories`), 3000); } // once: what a test left behind on 29 December
  if (buildersPC && !set.voiceBySize && humanDir()) { set.voiceBySize = true; set.newVoice = true; store.save('settings', set); shareCard(); } // once: the user chose the big voice, 29 December
  if (buildersPC && !set.looksPicked2) { const l = LOOKS.state(set.look); set.looksPicked2 = true; set.look = { ...l, in: 'stars', out: 'whirl', pop: 'combo', popOff: false, yes: { ...l.yes, in: ['stars'], out: ['whirl'], pop: ['combo'] }, no: { ...l.no, pop: ['one'] } }; store.save('settings', set); } // once: chosen looks (stars, whirl, combo), 29 December
  try { require('fs').unlinkSync(path.join(path.dirname(wishes.file), 'alfred-update.txt')); } catch { /* no note */ } setTimeout(() => { talk.trust = new (require('./core/trust').Trust)(store); { const G = require('./core/gist'); talk.steps = new (require('./core/steps').Steps)(() => Date.now(), t => { const g = G.find(t); return G.plainly(G.strip(G.clean(g?.text || t))) || t; }); } talk.worked = workedOn; talk.watching = true; talk.trouble = () => journal?.d.trouble || []; }, 0); talk = new Talk({ wishes, memory, todo, reminders, jobs, questions, sir, calendar, opens, keys: (w, n) => native.press(w, n), lastSay: () => { for (let i = chatLog.length - 1; i >= 0; i--) if (chatLog[i][1] === 0 && chatLog[i][0] && !/^I have not said anything yet/.test(chatLog[i][0])) return chatLog[i][0]; return ''; }, lastMe: () => { let skip = 1; for (let i = chatLog.length - 1; i >= 0; i--) if (chatLog[i][1] === 1 && chatLog[i][0] && chatLog[i][0] !== '(something private, not kept)') { if (skip) { skip = 0; continue; } return chatLog[i][0]; } return ''; } }); talk.looks = { get: () => set.look || null, set: v => { set.look = v; saveSet(); push(); } }; talk.past = reminders.past; talk.dayPop = () => !!dayWin; talk.rail = true; talk.teamLog = { log: teamLog, open: () => !!teamWin, name: teamName }; talk.programs = () => ({ apps: apps.map(a => a.name), own: Object.keys(set.places || {}) }); talk.whereIs = n => { const all = screen.getAllDisplays(); if (all.length < 2) return undefined; if (n === 'sides') return all.length === 2 ? ['left', 'right'] : ['left', 'middle', 'right']; const d = SCREENS.found((set.screens?.names || {})[n], all); return d ? SCREENS.say(d, all) : null; }; talk.notes = new (require('./core/handy').Notes)(store); talk.shop = new (require('./core/shopping').Shopping)(store); talk.known = n => { const s = String(n).toLowerCase().trim(); return !!require('./core/open').search?.('open ' + s) || !!look(n, { apps, places: {} })?.one; }; talk.thing = n => { const r = look(n, { apps, places: set.places || {} }); return r?.one && !r.guess ? r.one : null; }; talk.myWindows = () => [['day', dayWin], ['memories', mem], ['settings', cfg], ['team', teamWin]].filter(x => x[1]).sort((a, b) => (a[1].frontAt || 0) - (b[1].frontAt || 0)).map(x => x[0]); habits = new HABITS.Habits(store); { const f0 = memory.forget.bind(memory); memory.forget = id => { const m = memory.get(id), r = f0(id); if (r && m?.habit && m.status === 'active') habits.lost(m.of); return r; }; } talk.habits = habits; talk.manner = new (require('./core/manner').Manner)(store, { todo, words: () => KOR.ITEMS.filter(i => i.ko.length < 6) }); talk.manner.heavy = n => LEARN.heavy(memory.active, n); self = new Self(store, { on: k => set.self && k in set.self ? !!set.self[k] : k === 'learn' ? buildersPC : true }); self.set = (k, on) => { set.self = { ...set.self, [k]: on }; saveSet(); }; talk.self = self; journal = new JOUR.Journal(store, { on: () => set.journal !== false, write: t => { if (!buildersPC || set.learning === false) return; const f = path.join(path.dirname(wishes.file), 'alfred-learning.md'), fs = require('fs'); fs.writeFileSync(f + '.new', t); fs.renameSync(f + '.new', f); } }); journal.skip(chatLog); talk.journal = true; talk.stage = true; talk.walks = true; talk.arranges = true; talk.deskPlaces = deskPlaces; talk.musicAt = p => { set.musicAt = p; saveSet(); }; talk.layoutNames = () => Object.keys(set.layouts || {}); walk = new WALK.Walk(store, {}); study = new STUDY.Study(store, { on: k => set.study === false ? false : true }); talk.setTeam = n => { const was = set.teamName || 'online team'; set.teamName = n; saveSet(); return was; }; talk.korean = korean = new KOR.Korean(store); talk.skills = true; setTimeout(afterBuild, 6000); talk.notice = { get: mayNotice, set: setNotice }; talk.decide = set.decide !== false; talk.setDecide = on => { set.decide = on; talk.decide = on; saveSet(); }; talk.saveEvent = saveEvent; talk.editEvent = editEvent; talk.finds = true; talk.shares = true; talk.screenNames = () => Object.keys(set.screens?.names || {}); talk.mailDays = n => { const was = set.mailDays; set.mailDays = n; saveSet(); talk.did('emails are checked as before', () => { set.mailDays = was; saveSet(); }); }; talk.mailStyle = { get: () => set.mailStyle || 'titles', set: v => { const was = set.mailStyle || 'titles'; set.mailStyle = v; saveSet(); talk.did('email listing is as before', () => { set.mailStyle = was; saveSet(); }); } }; talk.running = n => !!look(n, { apps, places: {} })?.one; talk.team = set.online !== false; talk.mail = true; talk.closes = closes; talk.closePage = closePage; mail = new Mail([path.join(app.getPath('appData'), 'Thunderbird', 'Profiles')]); setTimeout(findApps, 15000);
  if (!set.sorted2) { set.sorted2 = true; store.save('settings', set); let n = 0; for (const m of [...memory.active]) { if (/^you remember (?:that|this|it)$/i.test(m.text)) { memory.forget(m.id); n++; } else if (isRequest(m.text) && !aboutMe(m.text) && !secret(m.text) && wishes.add(m.text, 'idea')?.item) { memory.forget(m.id); n++; } } if (n) noteVoice(`${n} old requests taken out of the memories, ${memory.active.length} stay`); }
  if (!set.sorted) { set.sorted = true; store.save('settings', set); const l = [...memory.active].filter(m => !secret(m.text) && taskForAI(m.text)); let n = 0; for (const m of l) { const r = wishes.add(m.text, 'idea'); if (r?.item) { memory.forget(m.id); n++; } } if (n) { chatLog.push([S(n === 1 ? 'One of your memories was a wish for my builders, {sir}. I moved it to their list.' : `${n} of your memories were wishes for my builders, {sir}. I moved them to their list.`), 0]); noteVoice(`${n} memories moved to the builders' list, ${memory.active.length} stay`); } }
  tray = new Tray(img({ colour: 'white', shape: 'ring', mix: 0 })); tray.setToolTip('Alfred'); tray.on('click', () => chatOpen ? closeChat() : Date.now() - chatShut < 500 ? null : (call(!shown), openChat())); menu();
  lastRun(); makeRing(); makeLaunch(); tick(); logScreen(busy); getReady();
  setInterval(keyWatch, 30);
  const lost = () => { if (display && !flying) { putRing(screen.getAllDisplays().find(d => d.id === display.id) || freeDisplay()); push(); } sizeChat(); };
  for (const e of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(e, lost);
  powerMonitor.on('resume', () => { lastState = ''; tick(); });
  if (store.problems.length) reply(S('One of my files was damaged, {sir}. I used the copy from before and kept the damaged one.'));
  if (process.env.ALFRED_TEST) global.alfredTest = {  yt: f => { ytGet = f; }, WINS, sound: f => { soundTool = f; }, stroll, comeBack, study: () => study, walk: () => walk, out: () => out, floatTo, openDay, showPeek, peekMail: l => showPeek(PEEK.mails('Newest emails', l, ago, new Date()), false, l), setMail: (m, b) => { mail = m; Object.assign(brain, b); dayMailT = 0; }, important, tabs: f => { tabTool = f; },  settings: openSettings, outputs: l => { sinksGot(l); showSettings(); }, call, hide, move, newsIn, finished, ask, smarter, bigTest, hearTest, mouth: () => mouth, voice: v => { byVoice = v; }, setKey: v => { native.rightCtrl = () => v; }, setOther: v => { native.otherKey = () => v; }, thinking, demoJobs, checkPC, said, openChat, openMemories, tick, setBusy: v => { native.screenState = () => v; }, get: () => ({ brain, wishes, shown, busy, set, iconNow, chatLog, display, flying, ring, chat, mem, launch, memory, reminders, questions, jobs, todo }) };
});
