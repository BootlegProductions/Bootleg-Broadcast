const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync(require('node:path').join(__dirname,'..','app.js'),'utf8');
const warm = src.slice(src.indexOf('const WARM_RETURN_MS'), src.indexOf('let hasPlayedSource'));
const fixture = `
let poweredOn = true, date = 1000, offset = 10, mode = 'live';
const events = [];
let player = { muted: false, volume: 0.7, pause(){events.push('pause old');}, removeAttribute() {}, style: {} };
const performance = { now: () => date };
const Broadcast = { mode: () => mode, seek: () => offset };
const window = { matchMedia: () => ({ matches: true }), self: 1, top: 1 };
const document = { visibilityState:'visible', dispatchEvent() { events.push('rebinding'); } };
const spare = { duration: 50, buffered: { length: 1, start: () => 5, end: () => 20 }, pause(){events.push('pause spare');},removeAttribute(){events.push('clear');},load(){events.push('load');},remove(){events.push('remove');},style:{} };
function clearTimeout() {}
`;
vm.runInNewContext(fixture + warm + `
assert.equal(canUseWarmReturn(), true);
warmReturn = {player:spare,expires:13000,slot:'A:old',source:'a.mp4'};
assert.equal(matchingWarmTarget({slot_id:'A:old'}, 'a.mp4'), 10);
assert.equal(matchingWarmTarget({slot_id:'A:new'}, 'a.mp4'), null);
assert.equal(matchingWarmTarget({slot_id:'A:old'}, 'new.mp4'), null);
offset = 19.8;
assert.equal(matchingWarmTarget({slot_id:'A:old'}, 'a.mp4'), null);
offset = 10; date = 13000;
assert.equal(matchingWarmTarget({slot_id:'A:old'}, 'a.mp4'), null);
swapPlayer(spare);
assert.equal(player, spare);
assert.equal(player.volume, 0.7);
assert.deepEqual(events, ['pause old','rebinding']);
document.visibilityState = 'hidden';
assert.equal(canUseWarmReturn(), false);
clearWarmReturn();
assert.deepEqual(events.slice(-4), ['pause spare','clear','load','remove']);
`, {assert,Event});
console.log('Warm-return selection tests passed.');
