import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const html = new Map();
class FakeElement {
    constructor(tag) { this.tagName=tag; this.children=[]; this.className=''; this.textContent=''; this.attrs={}; this.events={}; this.value=''; this.hidden=false; this.classList={add:()=>{},remove:()=>{},toggle:()=>{}}; }
    append(...nodes){ this.children.push(...nodes); }
    after(...nodes){ this.afterNodes=nodes; }
    replaceChildren(...nodes){ this.children=nodes; }
    setAttribute(k,v){ this.attrs[k]=v; }
    addEventListener(k,v){ this.events[k]=v; }
    click(){ this.events.click?.(); }
    focus(){}
    showModal(){ this.open=true; }
    close(){ this.open=false; this.events.close?.(); }
    scrollBy(){}
}
const el = name => html.get(name) || (html.set(name,new FakeElement(name)),html.get(name));
const body = el('body');
const target = {mode:'live', item:null, returnCalls:0};
const window = {addEventListener(){}};
window.self=window.top=window;
const player = el('video');
player.currentTime=0;
player.duration=100;
player.paused=false;
player.muted=false;
const context = {
    window, document:{body,getElementById:el,createElement:t=>new FakeElement(t),activeElement:el('opener')},
    location:{search:''}, URLSearchParams, URL,
    Broadcast:{
      mode:()=>target.mode, item:()=>target.item,
      chooseItem(movie){ target.item=movie; target.mode='ondemand'; },
      returnLive(){target.mode='live';target.item=null;target.returnCalls++;}
    },
    player,schedule:{},poweredOn:true,
    togglePower(){context.poweredOn=!context.poweredOn}, toggleMute(){player.muted=!player.muted},
    prevChannel(){target.prev=true},nextChannel(){target.next=true},
    volumeDown(){target.down=true},volumeUp(){target.up=true},
    showStatus(){},matchMedia:()=>({matches:true}),setInterval:fn=>context.tick=fn
};
vm.createContext(context);
vm.runInContext(readFileSync(new URL('../movie-shelf-catalogue.js',import.meta.url),'utf8'),context);
for (const script of ['movie-disc-menu.js','movie-sleeve-editor.js','movie-shelf-index.js','movie-shelf.js']) {
  vm.runInContext(readFileSync(new URL('../'+script,import.meta.url),'utf8'),context);
}
const cabinet=el('stage').children[0], dialog=body.children[0];

cabinet.children[2].children[0].click();
assert.ok(dialog.open);
const rail = dialog.children[4];
assert.equal(rail.children.length, 331);
const search = dialog.children[2].children[0];
search.value = 'Jurassic Park';
search.events.input();
assert.ok(rail.children.length >= 1);
assert.match(rail.children[0].children[0].attrs['aria-label'], /Inspect Jurassic Park/);
rail.children[0].children[0].click();
assert.equal(target.mode, 'live');
assert.equal(target.item, null);
const details = dialog.children[6];
assert.ok(details.children.some(node => node.href?.startsWith('sources.html?query=')));
search.value = 'Nosferatu';
search.events.input();
assert.equal(rail.children.length, 1);
rail.children[0].children[0].click();
assert.equal(target.mode, 'ondemand');
assert.equal(target.item.shelfId, 'shelf-nosferatu');
el('broadcast-button').afterNodes[0].click();
assert.equal(target.mode, 'live');
console.log('PASS: all 331 cases, title search, safe catalogue details, playable tape and AV return.');
