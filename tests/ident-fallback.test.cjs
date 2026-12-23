const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const clock = {now: 15000, index: 0, offset: 5};
const make = (title, id, start, end) => ({
  type: 'Episode', title, show: title, url: 'https://example.invalid/' + id + '.mp4',
  slot_id: id, start, end, duration_seconds: (end - start) / 1000
});
const previous = make('Previously aired', 'A', 0, 20000);
const earlier = make('Another previous programme', 'B', 20000, 40000);
const current = make('Unavailable live programme', 'C', 40000, 100000);
const next = make('Next scheduled programme', 'D', 100000, 130000);
const channel = {name:'Test channel',playlist:[previous,earlier,current,next],plan:{}};
const log = [];
const elements = new Map();
function element(id) {
  if(!elements.has(id))elements.set(id,{textContent:'',hidden:false,classList:{toggle(){},remove(){}}});
  return elements.get(id);
}
const player = {currentTime:0, paused:false, readyState:4, duration:40, pause(){this.paused=true;}, getAttribute(){return this.src;}};
const ctx = vm.createContext({
  Date:{now:()=>clock.now},performance:{now:()=>0},sessionStorage:{getItem(){return null;},setItem(){}},
  localStorage:{getItem(){return null;},setItem(){}}, globalThis:undefined,
  player, $:element, poweredOn:true, currentIndex:0,currentChannel:0,
  schedule:{},previewDate:null,currentMonth:'december',
  getCurrentChannelData:()=>channel,getTodaySchedule:()=>({channels:[channel]}),
  BootlegClock:{locate:()=>({index:clock.index,item:channel.playlist[clock.index],offset:clock.offset}),
   parts:()=>({month:12})}, MONTHS:['january','february','march','april','may','june','july','august','september','october','november','december'],
  sourceIndex:0,sourceRetry:0,stalledAttempts:0,pendingSeek:0,tuningGeneration:0,
  resetPlayer(){ctx.tuningGeneration++;player.currentTime=0;},cancelRecovery(){},
  loadItemSource(p,index,offset){log.push({p,index,offset});player.src=p.url;player.currentTime=offset;},
  updateChannelOverlay(){},renderScheduleOverlay(){},updateRemote(){},showChannelOverlay(){},
  showStatus(){},hideStatus(){},safePlay(){},armSourceTimeout(){},
  NON_PROGRAMME:new Set(['Ident','Advert','AdBreak']), URL, Intl
});
// The real browser exposes globalThis itself; the fixture uses the VM global.
vm.runInContext('globalThis = this',ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'../broadcast-ui.js'),'utf8'),ctx);
const run=code=>vm.runInContext(code,ctx);
run('Broadcast.load(); Broadcast.notePlaying();');
assert.equal(log.at(-1).p.slot_id,'A');
clock.now=47000;clock.index=2;clock.offset=7;
run('Broadcast.load(); Broadcast.fillGap("SOURCE UNAVAILABLE");');
assert.equal(log.at(-1).p.url,previous.url,'Replay a known-good previous programme');
assert.equal(log.at(-1).p.slot_id,'C','Preserve the current live slot identity');
assert.equal(log.at(-1).p.end,current.end,'Do not move the scheduled boundary');
assert.equal(run('Broadcast.backup()'),true);
run('Broadcast.ended()');
assert.equal(log.at(-1).p.url,earlier.url,'Do not repeat the same backup');
assert.notEqual(log.at(-1).p.url,next.url,'Never pull the next programme forward');
clock.now=105000;clock.index=3;clock.offset=5;
run('Broadcast.sync()');
assert.equal(log.at(-1).p.slot_id,'D');
assert.equal(log.at(-1).offset,5,'Resume at the exact live offset');
assert.equal(run('Broadcast.backup()'),false);
console.log('Backup replay regression passed: previous programmes, no ident loop, exact next-slot return.');
