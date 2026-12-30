'use strict';
// Controls when Alfred's ring floats on top of open windows (while talking/answering),
// slowly fades out afterwards, and quietly returns to the desktop behind open windows.
// Pure state machine with injectable timers and hooks so every transition is unit-tested.
class Overlay {
  constructor({
    settleMs = 2000,
    fadeFallbackMs = 3000,
    isBusy = () => false,
    isActive = () => false,
    onRise = () => {},
    onFade = () => {},
    onBack = () => {},
    setTimer = setTimeout,
    clearTimer = clearTimeout,
  } = {}) {
    Object.assign(this, { settleMs, fadeFallbackMs, isBusy, isActive, onRise, onFade, onBack, setTimer, clearTimer });
    this.mode = 'back'; // 'back' | 'front' | 'fade'
    this.settleT = null;
    this.fadeT = null;
    this.stay = false; // he was asked to stand in front: he stays until he is told to go
  }

  /** In front of everything, and he stays there: no fading after an answer. */
  remain() {
    if (this.isBusy()) return false;
    this.stay = true;
    return this.rise();
  }

  get onTop() { return this.mode !== 'back'; }
  get fade() { return this.mode === 'fade' ? 'slow' : null; }
  get showDay() { return this.mode === 'back'; }

  showRing(shown, busy, flying) {
    if (busy || flying) return false;
    if (this.mode === 'fade') return false;
    if (this.mode === 'front') return true;
    return !!shown;
  }

  clearTimers() {
    if (this.settleT !== null) { this.clearTimer(this.settleT); this.settleT = null; }
    if (this.fadeT !== null) { this.clearTimer(this.fadeT); this.fadeT = null; }
  }

  /** Brings Alfred on top of open windows on his current screen. */
  rise() {
    if (this.isBusy()) return false;
    this.clearTimers();
    const was = this.mode;
    this.mode = 'front';
    if (was !== 'front') this.onRise(was === 'back');
    return true;
  }

  /** Keeps Alfred on top while listening, thinking or speaking. */
  hold() {
    if (this.mode === 'front') this.clearTimers();
    else if (this.mode === 'fade') this.rise();
  }

  /** After answering, wait a short beat then start a slow fade-out while still on top. */
  settle(delayMs = this.settleMs) {
    if (this.mode !== 'front') return false;
    this.clearTimers();
    if (this.stay || this.isActive()) return false;
    this.settleT = this.setTimer(() => {
      this.settleT = null;
      if (this.mode !== 'front' || this.isActive()) return;
      this.startFade();
    }, Math.max(0, delayMs));
    return true;
  }

  /** Starts the slow fade-out immediately while staying on top until invisible. */
  startFade() {
    if (this.mode !== 'front') return false;
    this.clearTimers();
    this.stay = false;
    this.mode = 'fade';
    this.onFade();
    this.fadeT = this.setTimer(() => {
      this.fadeT = null;
      if (this.mode === 'fade') this.faded();
    }, this.fadeFallbackMs);
    return true;
  }

  /** Called once the ring has fully faded out (vis === 0): safely return behind windows. */
  faded() {
    if (this.mode !== 'fade') return false;
    this.clearTimers();
    this.mode = 'back';
    this.onBack();
    return true;
  }

  /** Immediately returns behind windows (used for screen moves and full-screen games). */
  drop() {
    this.clearTimers();
    this.stay = false;
    if (this.mode === 'back') return false;
    this.mode = 'back';
    this.onBack();
    return true;
  }
}

module.exports = { Overlay };
