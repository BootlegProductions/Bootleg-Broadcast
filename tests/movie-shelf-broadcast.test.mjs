import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const html = new Map();
class FakeElement {
    constructor(tag) { this.tagName=tag; this.children=[]; this.className=''; this.textContent=''; this.attrs={}; this.events={}; this.value=''; this.hidden=false; this.classList={add:()=>{},remove:()=>{},toggle:()=>{}}; }
    append(...nodes){ this.children.push(...nodes); }
    after(...nodes){ this.afterNodes=nodes; }
    replaceChildren(){ this.children=[]; }
    setAttribute(k,v){ this.attrs[k]=v; }
    addEventListener(k,v){ this.events[k]=v; }
    click(){ this.events.click?.(); }
    focus(){}
    showModal(){ this.open=true; }
    close(){ this.open=false; this.events.close?.(); }
    scrollBy(){}
}
const el = name => html.get(name) || (html.set(name,new FakeElement(name)),html.get(name));
const body = el('body'); body.dataset={};

const slotA={title:'Live programme A',url:'https://example.invalid/a.mp4',type:'Episode',slot_id:'A',start:1000,end:2000};
const slotB={title:'Live programme B',url:'https://example.invalid/b.mp4',type:'Episode',slot_id:'B',start:2000,end:5000};
const channels=[{name:'Other',playlist:[]},{name:'Tuned channel',playlist:[slotA,slotB],plan:{}}];
const window={addEventListener(){}};
window.self=window.top=window;
const player=el('video');player.paused=false;player.currentTime=0;player.duration=10;player.muted=false;
const loads=[];
let nextSlot={item:slotA,index:0,offset:20};
const context={
  window, player, performance, URL, URLSearchParams, location:{search:''},
  document:{body,getElementById:el,createElement:t=>new FakeElement(t),activeElement:el('opener')},
  $:el, sessionStorage:{getItem:()=>null,setItem(){}}, schedule:{}, currentChannel:1,currentIndex:0,
  currentMonth:'december',previewDate:null,MONTHS:['january','february','march','april','may','june','july','august','september','october','november','december'],
  sourceIndex:0,sourceRetry:0,stalledAttempts:0,pendingSeek:0,poweredOn:true,
  BootlegClock:{parts:()=>({month:12}),locate:()=>nextSlot},
  getCurrentChannelData(){return channels[context.currentChannel];},
  getTodaySchedule(){return {channels};},
  resetPlayer(){player.currentTime=0},updateRemote(){},updateChannelOverlay(){},renderScheduleOverlay(){},showChannelOverlay(){},
  loadItemSource(p, index, offset){loads.push({p,index,offset});player.currentTime=offset},
  togglePower(){context.poweredOn=!context.poweredOn},safePlay(){},armSourceTimeout(){},
  showStatus(){},matchMedia:()=>({matches:true}),setInterval:fn=>context.tick=fn
};
vm.createContext(context);
vm.runInContext(readFileSync(new URL('../broadcast-ui.js',import.meta.url),'utf8'),context);
vm.runInContext('Broadcast.load()',context);
assert.equal(loads.at(-1).offset,20);
vm.runInContext(readFileSync(new URL('../movie-shelf-catalogue.js',import.meta.url),'utf8'),context);
vm.runInContext(readFileSync(new URL('../movie-shelf.js',import.meta.url),'utf8'),context);
const cabinet=el('stage').children[0],dialog=body.children[0];
cabinet.children[2].children[0].click();
dialog.children[3].children.find(row=>row.children[0].attrs['aria-label']==='Insert Nosferatu (1922)').children[0].click();
assert.equal(context.currentChannel,1);
assert.equal(loads.at(-1).p.shelfId,'shelf-nosferatu');
assert.equal(loads.at(-1).offset,0);
assert.equal(vm.runInContext('Broadcast.mode()',context),'ondemand');
nextSlot={item:slotB,index:1,offset:36};
cabinet.children[2].children[1].click();
assert.equal(context.currentChannel,1);
assert.equal(loads.at(-1).p.slot_id,'B');
assert.equal(loads.at(-1).offset,36);
assert.equal(vm.runInContext('Broadcast.mode()',context),'live');
cabinet.children[2].children[0].click();
dialog.children[3].children.find(row=>row.children[0].attrs['aria-label']==='Insert The Cabinet of Dr. Caligari (1920)').children[0].click();
nextSlot={item:slotB,index:1,offset:60};
vm.runInContext('Broadcast.ended()',context);
context.tick();
assert.equal(loads.at(-1).p.slot_id,'B');
assert.equal(loads.at(-1).offset,60);
assert.equal(cabinet.children[2].children[1].disabled,true);
console.log('PASS: actual Broadcast integration inserts and plays from zero, keeps tuned channel, eject and completion return to current live slot and correct offset');
