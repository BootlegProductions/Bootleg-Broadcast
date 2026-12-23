import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const context = vm.createContext({});
vm.runInContext(readFileSync(new URL('../movie-disc-menu.js', import.meta.url), 'utf8'), context);
const makeFile = (name, type, data='') => ({name,type,size:data.length,text:async()=>data});
const main = makeFile('film.mp4','video/mp4');
const extra = makeFile('bonus.webm','video/webm');
const image = makeFile('menu.png','image/png');
const descriptor = makeFile('disc.json','application/json',JSON.stringify({
  title:'Test disc',film:'film.mp4',menuImage:'menu.png',
  chapters:[{title:'Two',start:50},{title:'One',start:0},{title:'Invalid',start:-2}],
  extras:[{title:'Bonus',file:'bonus.webm'},{title:'Unavailable',file:'missing.mp4'}]
}));
const urls = [];
const makeUrl = file => {urls.push(file.name); return 'blob:'+file.name;};
const parse = context.BootlegDiscMenu.importDisc;
const disc = await parse([extra,image,main,descriptor],makeUrl);
assert.equal(disc.title,'Test disc');
assert.equal(disc.url,'blob:film.mp4');
assert.equal(disc.disc.menuImage,'blob:menu.png');
assert.equal(disc.disc.chapters.map(x=>x.title).join(','),'One,Two');
assert.equal(disc.disc.extras.length,1);
assert.equal(disc.disc.extras[0].url,'blob:bonus.webm');
assert.deepEqual(urls.sort(),['bonus.webm','film.mp4','menu.png']);
const plain = await parse([main,extra],makeUrl);
assert.equal(plain.disc.chapters.length,0);
assert.equal(plain.disc.extras.length,1);
await assert.rejects(parse([image],makeUrl), /compatible video/);
await assert.rejects(parse([main,makeFile('disc.json','application/json','{')],makeUrl), /valid JSON/);
await assert.rejects(parse([main,makeFile('disc.json','application/json','{"film":"missing.mp4"}')],makeUrl), /exact main film/);
console.log('DVD file menu: valid menu, chapters, extras, missing files and invalid inputs passed.');
