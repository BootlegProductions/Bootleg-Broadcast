// Verify real, metadata-backed holiday additions against the full December channel plan.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
require(path.join(root,'continuity-pools.js'));
require(path.join(root,'holiday-programmes.js'));
require(path.join(root,'broadcast-clock.js'));
const media=globalThis.BOOTLEG_HOLIDAY_MEDIA.programmes;
assert(media.length>40,'Expected a substantive seasonal film and special library');
const seen=new Set();
const fallback=globalThis.BOOTLEG_HOLIDAY_ALTERNATES||{};
for(const urls of Object.values(fallback))for(const url of urls)
 assert(url.startsWith('https://archive.org/download/')&&url.endsWith('.mp4'),'Invalid holiday backup URL');
for(const p of media){
 assert(!seen.has(p.url),'Duplicate Archive source: '+p.url);seen.add(p.url);
 assert(p.duration_seconds>60&&p.url.startsWith('https://archive.org/download/')&&p.url.endsWith('.mp4'),'Invalid MP4 record '+p.title);
 assert(p.channel&&p.content_id,'Missing channel metadata '+p.title);
}
const breaks=JSON.parse(fs.readFileSync(path.join(root,'channel-breaks.json')));
const report={status:'passed',on_demand_titles:media.length,holiday_backup_links:Object.values(fallback).reduce((n,urls)=>n+urls.length,0),channels:{},december_short_airings:0,holiday_airings:[],non_december_christmas_slots:0};
const lastHolidayDay=new Map();
const dec=JSON.parse(fs.readFileSync(path.join(root,'schedules/december.json'),'utf8'));
for(const d of dec.weeks[0].week)for(const ch of d.channels){
 const plan=BootlegClock.plan({year:2026,month:12,day:Number(d.date),channel:ch.name,items:ch.playlist,breaks});
 // Archive holiday IDs also belong to deliberately booked film matinees.
 // Those full-length features must keep their written slot; the shorter
 // continuity rule applies only to material inserted into authored gaps.
 const authored=ch.playlist.filter(p=>p.content_id?.startsWith('archive-holiday:')&&p.type!=='Break');
 for(const p of authored){
   const scheduled=plan.slots.find(q=>q.content_id===p.content_id&&q.broadcast_start_seconds===p.broadcast_start_seconds);
   assert(scheduled,'Authored holiday programme moved or removed: '+p.title);
   assert.equal(scheduled.broadcast_end_seconds,p.broadcast_end_seconds,'Authored holiday programme shortened: '+p.title);
 }
 const holiday=plan.slots.filter(p=>p.content_id?.startsWith('archive-holiday:')&&
   !authored.some(a=>a.content_id===p.content_id&&a.broadcast_start_seconds===p.broadcast_start_seconds));
 for(const p of holiday)assert(['continuity-short','continuity-preview'].includes(p.editorial_kind),
   'Unexpected extra holiday insertion: '+p.title);
 const summary=report.channels[ch.name]||={library:media.filter(p=>p.channel===ch.name).length,december_airings:0,examples:[]};
 summary.december_airings+=holiday.length;
 for(const p of holiday){
  assert(p.duration_seconds<=3000,'Full-length feature unexpectedly scheduled as continuity');
  assert(p.seasonal_tags.includes('christmas'),'Nonseasonal movie incorrectly inserted as holiday');
  assert(!plan.slots.some(q=>q!==p&&q.url===p.url),'Repeated holiday video in same channel-day');
  const dayNumber=Number(d.date),lastKey=ch.name+'|'+p.url;
  if(![24,25,26,27].includes(dayNumber)&&lastHolidayDay.has(lastKey))
   assert(dayNumber-lastHolidayDay.get(lastKey)>1,'Same newly-added Christmas short on consecutive days: '+lastKey);
  lastHolidayDay.set(lastKey,dayNumber);
  if(summary.examples.length<5&&!summary.examples.includes(p.title))summary.examples.push(p.title);
  if(report.holiday_airings.length<18)report.holiday_airings.push({date:'2026-12-'+String(d.date).padStart(2,'0'),channel:ch.name,title:p.title});
 }
 report.december_short_airings+=holiday.length;
}
const oct=JSON.parse(fs.readFileSync(path.join(root,'schedules/october.json'),'utf8'));
for(const d of oct.weeks[0].week.slice(0,3))for(const ch of d.channels){
 const plan=BootlegClock.plan({year:2026,month:10,day:Number(d.date),channel:ch.name,items:ch.playlist,breaks});
 report.non_december_christmas_slots+=plan.slots.filter(p=>p.content_id?.startsWith('archive-holiday:')&&(p.seasonal_tags||[]).includes('christmas')).length;
}
assert.equal(report.non_december_christmas_slots,0,'December media inserted into October');
assert(report.december_short_airings>0,'No holiday programmes replace any December breaks');
fs.writeFileSync(path.join(root,'holiday-broadcast-validation.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
