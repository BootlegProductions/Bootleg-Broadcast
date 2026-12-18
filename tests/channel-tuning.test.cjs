const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const app = fs.readFileSync(require('node:path').join(__dirname, '..', 'app.js'), 'utf8');
const slice = (start, end) => app.slice(app.indexOf(start), app.indexOf(end));
const fixture = `
const log = [], timers = new Map(), statuses = [];
let serial = 0, poweredOn = true, tuningGeneration = 0, pendingSeek = 0;
let sourceIndex, sourceTimer, recoveryTimer, currentChannel = 0, lastChannel, consecutiveFailures;
let offset = 31, src = '', seeking = false;
const HTMLMediaElement = { HAVE_METADATA: 1, HAVE_FUTURE_DATA: 3 };
const document = { baseURI: 'https://example.test/' };
const window = { top: {}, self: {} }; // Embedded/cold path.
const player = {
  readyState: 0, duration: 200, currentSrc: '', paused: true,
  get seeking() { return seeking; },
  getAttribute() { return src; },
  load() { log.push('load'); this.readyState = 0; this.currentSrc = ''; },
  pause() { this.paused = true; log.push('pause'); },
  play() { this.paused = false; log.push('play'); return Promise.resolve(); },
  addEventListener() {},
  get src() { return src; },
  set src(v) { src = v; this.readyState = 0; this.currentSrc = ''; this.t = 0; seeking = false; log.push('src ' + v); },
  get currentTime() { return this.t || 0; },
  set currentTime(t) { this.t = t; seeking = true; log.push('seek ' + t); },
  removeAttribute() { src = ''; }
};
const Broadcast = { holding: () => false, mode: () => 'live', playbackRate: () => 1, seek: () => offset };
function setTimeout(fn) { timers.set(++serial, fn); return serial; }
function clearTimeout(id) { timers.delete(id); }
function getItemSources(item) { return [item.url]; }
function showStatus(msg, duration, kind) { statuses.push([msg, kind]); }
function recoverSource(reason) { log.push(reason); }
function getTodaySchedule() { return { channels: [{url:'https://example.test/a.mp4'}, {url:'https://example.test/b.mp4'}] }; }
function loadChannel() { return loadItemSource(getTodaySchedule().channels[currentChannel]); }
function updateRemote() {}
function playChannelNoise() {}
function showStatic() {}
function showChannelOverlay() {}
function persistSettings() {}
function saveChannelState() { log.push('memory'); }
function metadata() { player.currentSrc = src; player.readyState = 1; player.onloadedmetadata(); }
function settle() { seeking = false; player.onseeked(); }
`;
vm.runInNewContext(fixture +
  slice('const WARM_RETURN_MS', 'function tryNextAlternateSource') +
  slice('function tuneChannel', 'function nextChannel') +
  slice('function showBuffering', 'function bindPlayerEvents') + `
loadChannel();
const abandoned = player.onloadedmetadata;
offset = 73;
tuneChannel(1);
abandoned();
assert.equal(log.some(x => x.startsWith('seek')), false);
const startupDeadline = [...timers.values()][0];
showBuffering();
assert.equal(timers.size, 1);
assert.equal([...timers.values()][0], startupDeadline);
assert.equal(statuses.at(-1)[1], undefined);
metadata();
assert.equal(log.at(-1), 'seek 73');
assert.equal(player.paused, true);
settle();
assert.equal(log.at(-1), 'play');
const beforeDuplicate = log.length;
tuneChannel(1);
assert.equal(log.length, beforeDuplicate);
offset = 2;
tuneChannel(0);
const obsolete = player.onloadedmetadata;
tuneChannel(1);
obsolete();
tuneChannel(0);
metadata();
settle();
assert.equal(log.filter(x => x === 'load').length, 0);
assert.equal(log.filter(x => x === 'seek 2').length, 1);
offset = 0;
loadItemSource(getTodaySchedule().channels[0]);
assert.equal(log.at(-1), 'load');
player.t = 0;
metadata();
assert.equal(log.at(-1), 'play');
loadItemSource(getTodaySchedule().channels[0]);
const watchdog = [...timers.values()][0];
showBuffering();
assert.equal([...timers.values()][0], watchdog);
player.readyState = 3; // Enough bytes, but no first playback.
watchdog();
assert.equal(log.at(-1), 'SIGNAL TIMED OUT');
`, { assert, URL });
console.log('Channel tuning regression passed.');
