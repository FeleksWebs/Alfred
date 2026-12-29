'use strict';
// Reads a file in its own thread, so a strange or huge file can never stop Alfred.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
if (!isMainThread) parentPort.postMessage(require('./readfile').read(workerData));
else module.exports = (file, ms = 20000) => new Promise(ok => {
  let w, done = false; const end = v => { if (!done) { done = true; clearTimeout(t); ok(v); } }, t = setTimeout(() => { end({ why: 'slow' }); w?.terminate(); }, ms);
  try { w = new Worker(__filename, { workerData: file, resourceLimits: { maxOldGenerationSizeMb: 700 } }); } catch { return end({ why: 'broken' }); }
  w.once('message', end); w.once('error', () => end({ why: 'broken' })); w.once('exit', () => end({ why: 'broken' }));
});
