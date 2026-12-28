'use strict';
// Does the window in front fill a whole monitor? Then it is a game or a full-screen video, whatever Windows itself says.
const DESKTOP = new Set(['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd', 'XamlExplorerHostIslandWindow', 'MultitaskingViewFrame', 'Windows.UI.Core.CoreWindow', 'ForegroundStaging']);
/** w: { rect, monitor, style, name, mine } with rect and monitor as [left, top, right, bottom] in real pixels */
function covers(w) {
  if (!w || w.mine || DESKTOP.has(w.name)) return false; const [l, t, r, b] = w.rect, [L, T, R, B] = w.monitor;
  if (l > L + 1 || t > T + 1 || r < R - 1 || b < B - 1) return false; // it leaves a part of the monitor free, such as the taskbar
  if (r - l > (R - L) * 1.2 || b - t > (B - T) * 1.2) return false; // spread over several monitors: a screenshot tool, not a game
  const caption = (w.style & 0x00C00000) === 0x00C00000, maximised = (w.style & 0x01000000) !== 0; return !(caption && maximised); // an ordinary maximised window while the taskbar hides itself
}
module.exports = { covers };
