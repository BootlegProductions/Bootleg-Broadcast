// Exercise actual room placement at common portrait, landscape and desktop sizes.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const code=fs.readFileSync(require('path').join(__dirname,'../mobile-layout.js'),'utf8');
let checked=0;
for(const [w,h] of [[390,844],[844,390],[768,1024],[1024,768],[1363,936],[1366,620],[1536,640],[1440,600],[1920,1080],[2560,1080]]){
 for(const season of ['regular','october','december']){
  const values={},classes=new Set(),list={toggle:(s,v)=>v?classes.add(s):classes.delete(s),remove:s=>classes.delete(s)};
  const nodes={stage:{getBoundingClientRect:()=>({width:w,height:h})},'remote-control':{classList:list},'remote-handle':{setAttribute:()=>{}}};
  const context={document:{getElementById:id=>nodes[id]||{},body:{dataset:{season},classList:list},documentElement:{style:{setProperty:(k,v)=>values[k]=parseFloat(v)}}},window:{addEventListener:()=>{}},matchMedia:()=>({matches:false}),ResizeObserver:class{observe(){}},MutationObserver:class{observe(){}},requestAnimationFrame:()=>1};
  vm.runInNewContext(code,context);
  const mobile=classes.has('mobile-scene');
  if(mobile){
   const width=values['--mobile-tv-width'],left=values['--mobile-tv-left'],top=values['--mobile-tv-top'];
   assert(left>=0&&left+width<=w+.1,`${w}x${h}: CRT outside viewport`);
   assert(top>=0,`${w}x${h}: CRT above viewport`);
   const ratio=h>=w?488/666:1154/1258;
   assert(top+width*ratio<=h+.1,`${w}x${h}: CRT below viewport`);
   if(season!=='regular'&&w>h){
    const scale=Math.max(w/1920,h/1080),horizon=870*scale-(1080*scale-h)/2;
    // Both angled feet should reach the tabletop, rather than float above its back edge.
    assert(top+width*ratio-width*.09>=horizon-2,`${w}x${h}: feet float above table`);
   }
  } else {
   const width=values['--desktop-tv-width'];
   const right=values['--desktop-tv-right'];
   const bottom=values['--desktop-tv-bottom'];
   const left=w-right-width;
   const top=h-bottom-width*(1154/1258);
   assert(width>0 && left>=0 && right>=12 && right<=24, `${w}x${h}: desktop sides must fit`);
   if (season !== 'october') {
    const shelfRight = Math.max(w, h * 16 / 9) * 692 / 1920;
    assert(left >= shelfRight + 11.9, `${w}x${h}: CRT covers floating wall shelf`);
   }
   assert(top>=0 && bottom>=14, `${w}x${h}: keep the whole TV and power button inside viewport`);
  }
  checked++;
 }
}
console.log(JSON.stringify({status:'passed',room_layout_scenarios:checked,scope:'Geometry and floating shelf clearance checks.'}));
