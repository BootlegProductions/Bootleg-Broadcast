/* A deterministic UK wall-clock plan. Media buffering never changes its slots. */
(function(root){
'use strict';
const zone='Europe/London', fmt=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const parts=ms=>Object.fromEntries(fmt.formatToParts(new Date(ms)).filter(p=>p.type!=='literal').map(p=>[p.type,Number(p.value)]));
function wall(y,m,d,h=0){const target=Date.UTC(y,m-1,d,Math.floor(h),Math.round((h%1)*60));let guess=target;for(let i=0;i<4;i++){const p=parts(guess);const shown=Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);const delta=target-shown;if(!delta)break;guess+=delta;}return guess;}
const holidayNames={'christmas':'Christmas','valentine':'Valentine’s Day','st-patrick':'St Patrick’s Day','easter':'Easter Sunday','thanksgiving':'US Thanksgiving','new-year':'New Year'};
function easterDate(year){const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;return [Math.floor(n/31),n%31+1];}
function holidayDates(year){const first=new Date(Date.UTC(year,10,1)).getUTCDay();return {'christmas':[[12,24],[12,25],[12,26]],'valentine':[[2,14]],'st-patrick':[[3,17]],'easter':[easterDate(year)],'thanksgiving':[[11,1+(4-first+7)%7+21]],'new-year':[[1,1],[12,31]]};}
const eventsOn=(year,month,day)=>Object.entries(holidayDates(year)).filter(([,dates])=>dates.some(([m,d])=>month===m&&day===d)).map(([name])=>name);
const holidayEligible=(p,year,month,day)=>(!(/christmas|\bxmas\b/i.test(p.show+' '+p.title)||(['Movie','Special'].includes(p.type)&&(p.seasonal_tags||[]).includes('christmas')))||month===12)&&(!p.holiday_events?.length||p.holiday_events.some(event=>event==='christmas'?month===12:(holidayDates(year)[event]||[]).some(([m,d])=>month===m&&day===d)));
const isClassic=p=>/jetsons|flintstones|tom and jerry|looney tunes|merry melodies|popeye|wacky races/i.test(p.show+' '+p.title);
const isKidsAnime=p=>!/digimon ghost game/i.test(p.show+' '+p.title)&&/shinzo|cardcaptors|mew mew power|pok[eé]mon|hamtaro|digimon|bakugan|jewelpet|precure|pretty cure|parappa|doraemon|yu-gi-oh|beyblade|sonic/i.test(p.show+' '+p.title);
const seriesKey=p=>p.series_id||p.series_key||String(p.show||p.title).toLowerCase().replace(/\s*[-—]?\s*(?:complete |all )?(?:season|seasons|series)\b.*/i,'').replace(/[^a-z0-9]/g,''),
 isAdult=p=>p.daypart==='Evening'||/^monster(?:\s*\(|$)/i.test(p.show)||/80s horror anime|queen.?s blade|high school dxd|desert punk|prison school|maken ki|valkyrie drive|hajimete no gal|to love ru|witchblade|bayonetta|paranoia agent|paprika|cyberpunk|chaos.?head|death parade|another|angels of death|maison ikkoku|great teacher onizuka|black lagoon|cowboy bebop|overlord|welcome to the nhk|urusei yatsura|cromartie|gilgamesh|beastars|berserk|gintama|evangelion|death note|akira|perfect blue|ghost in the shell|elfen lied|higurashi|hellsing|parasyte|ninja scroll|tokyo ghoul|attack on titan|serial experiments|devilman|misery|the thing|creepshow|black christmas|30 days of night|the shining/i.test(p.show+' '+p.title);
function contentKey(p){
 if(p.content_id)return p.content_id;
 const key=seriesKey(p), episode=p.episode_number??p.episode, season=p.season_number??p.season;
 if(p.type==='Episode'&&episode!=null&&Number.isFinite(Number(episode)))return key+':'+(season||1)+':'+Number(episode);
 const title=String(p.title||p.show).toLowerCase().replace(/\.mp4$/,'').replace(/[^a-z0-9]/g,'');
 return p.broadcast_identity||key+':'+title;
}

/* Select one short, channel-specific ident, deterministically for each hour.
   No playlists contain compilations; seasonal clips stay in their months.
   This changes which ident plays, not how often an ident is scheduled. */
function stationIdent(station,channel,year,month,day,atSeconds){
 // Keep the creator's own ident in regular rotation while allowing the
 // curated, season-appropriate short pool to appear on alternate hours.
 const own=station.ident;
 const pool=(root.BOOTLEG_IDENT_POOLS?.channels?.[channel]||[])
   .filter(p=>p?.url&&p.duration_seconds>=3&&p.duration_seconds<=35&&(!Array.isArray(p.months)||p.months.includes(month)));
 const hour=Math.floor(atSeconds/3600);
 if(own?.url&&own.duration_seconds>=3&&own.duration_seconds<=35&&(!pool.length||(hour+day)%3!==0))return own;
 return pool[(year*17+month*13+day*7+hour)%pool.length]||own;
}

// Match the authored classics block, including its named seasonal shorts.
const classicMorningSeries=new Set(['jetsons','flintstones','tom-jerry','wacky','looney','popeye']);
function classicMorningProgramme(programme){
 return classicMorningSeries.has(programme.series_id)||programme.editorial_kind==='classic-short'||isClassic(programme);
}

/* Continuity scheduling — short measured programmes instead of huge ad loops.
   All originally authored programme start times remain fixed. */
function improveContinuity(items,channel,year,month,day,breaks){
 const station=breaks.channels?.[channel],library=root.BOOTLEG_CONTINUITY?.channels?.[channel];
 if(!station)return items;
 const LIMIT=125,IDENT_GAP=3600,identity=p=>p.content_id||p.url,round=v=>Math.round(v*1000)/1000;
 const titleKey=p=>p.title?.toLowerCase().replace(/[^a-z0-9]+/g,'');
 const programmeKeys=p=>[identity(p),p.url,titleKey(p)].filter(Boolean);
 const used=new Set(items.filter(p=>p.type!=='Break'&&p.type!=='Filler').flatMap(programmeKeys));
 const alreadyUsed=p=>programmeKeys(p).some(key=>used.has(key));
 const recordUsed=p=>programmeKeys(p).forEach(key=>used.add(key));
 const showCounts=new Map(),adLast=new Map();
 const hash=Array.from(channel+':'+year+'-'+month+'-'+day).reduce((v,c)=>(v*33+c.charCodeAt(0))>>>0,5381);
 const bonus=[...(library||[]),...(root.BOOTLEG_EXTRA_SHORTS?.channels?.[channel]||[])].filter(p=>(p.type==='Episode'||p.type==='Special')
   &&p.url?.startsWith('https://archive.org/download/')&&/\.mp4(?:[?#]|$)/i.test(p.url)
   &&p.duration_seconds>=140&&p.duration_seconds<=3000&&!p.broadcast_held
   &&!['non-english','reported-non-english'].includes(p.language_status)
   &&(!(p.seasonal_tags||[]).includes('halloween')||month===10)
   &&(!(p.seasonal_tags||[]).includes('christmas')||month===12)
   &&(p.holiday_events||[]).every(event=>event==='christmas'?month===12:eventsOn(year,month,day).includes(event))
   &&(!(p.seasonal_tags||[]).includes('thanksgiving')||eventsOn(year,month,day).includes('thanksgiving')));
 // Apply daily rotation before both full bonus programmes and previews.
 const dailyBonus=bonus.filter(p=>{
  // New uploader seasons progress through distinct episode numbers by date,
  // instead of replaying the same starter episodes on consecutive days.
  if(p.content_id?.startsWith('nick-uploader:')&&Number.isInteger(p.episode_number)){
   const slot=(day-1+(month-1)*31)%26;
   if((p.episode_number-1)%26!==slot)return false;
  }
  // Rotate newly discovered Christmas programmes instead of broadcasting the
  // same one on consecutive December days. Let Christmas Eve-Day-Boxing Day
  // offer the complete festive selection, but still only once per day.
  if(month===12&&(p.content_id?.startsWith('archive-holiday:')||p.content_id?.startsWith('archive-seasonal:'))&&![24,25,26].includes(day)){
   const phase=Array.from(identity(p)).reduce((v,c)=>(v*31+c.charCodeAt(0))>>>0,7)%4;
   if((day+phase)%4!==0)return false;
  }
  return true;
 });
 const commercials=(station.adverts||[]).map((p,i)=>({...p,index:i})).filter(p=>
   p.duration_seconds>=3&&p.duration_seconds<=60&&!p.station_brand
   &&p.url&&!/\bident\b|\bbumper\b|back to the show|we.ll be back/i.test(p.title||'')
   &&(!(p.seasonal_tags||[]).includes('christmas')||month===12)
   &&(!(p.seasonal_tags||[]).includes('halloween')||month===10)
   &&(!(p.holiday_events||[]).includes('christmas')||month===12));
 let lastIdent=-Infinity,cursor=commercials.length?hash%commercials.length:0;
 const classicMorning=channel==='Cartoons Cartoons';
 const dayStart=classicMorning?wall(year,month,day):0;
 const classicStart=classicMorning?(wall(year,month,day,8)-dayStart)/1000:0;
 const classicEnd=classicMorning?(wall(year,month,day,12)-dayStart)/1000:0;
 const classicBonus=classicMorning?dailyBonus.filter(classicMorningProgramme):null;
 const out=[];
 for(const old of items){
  if(old.type!=='Break'){out.push(old);continue;}
  const stop=old.broadcast_end_seconds;
  let t=old.broadcast_start_seconds;
  if(stop<=t)continue;
  // Protect the UK morning even on daylight-saving dates. Keep this entire
  // authored break classic if it touches the window, without moving its end.
  const programmes=classicMorning&&t<classicEnd&&stop>classicStart?classicBonus:dailyBonus;
  // Give the original station ident and short adverts a chance before bonus programmes.
  const limit=Math.min(stop-t,stop-t>LIMIT?75:LIMIT);
  const indices=[],seen=new Set();
  let filled=0;
  const identDuration=Number(stationIdent(station,channel,year,month,day,t)?.duration_seconds)||0;
  if(identDuration>0&&identDuration<=limit+.001&&t-lastIdent>=IDENT_GAP){
   indices.push(-1);filled=identDuration;lastIdent=t;
  }
  while(commercials.length&&limit-filled>=3){
   let selected=null;
   for(let pass=0;pass<2&&!selected;pass++){
    for(let k=0;k<commercials.length;k++){
     const p=commercials[(cursor+k)%commercials.length];
     if(seen.has(p.url)||p.duration_seconds>limit-filled+.0001)continue;
     if(pass===0&&t+filled-(adLast.get(p.index)??-Infinity)<1800)continue;
     selected={p,advance:k+1};break;
    }
   }
   if(!selected)break;
   indices.push(selected.p.index);
   filled=Math.min(limit,round(filled+selected.p.duration_seconds));
   seen.add(selected.p.url);
   adLast.set(selected.p.index,t+filled);
   cursor=(cursor+selected.advance)%commercials.length;
  }
  if(indices.length){
   const end=round(Math.min(stop,t+filled));
   out.push({...old,break_sequence:indices,broadcast_start_seconds:round(t),broadcast_end_seconds:end});
   t=end;
  }
  // Fill the remaining gap with complete measured shows. Avoid airing the same source twice
  // within a channel-day, including any programme already scheduled later.
  while(stop-t>=140){
   const capacity=stop-t;
   let best=null,bestScore=Infinity;
   for(const p of programmes){
    if(alreadyUsed(p)||p.duration_seconds>capacity+.0001)continue;
    const score=capacity-p.duration_seconds+(showCounts.get(p.series_id||p.show)||0)*95;
    if(score<bestScore){best=p;bestScore=score;}
   }
   if(!best)break;
   const end=round(t+best.duration_seconds);
   out.push({...best,editorial_kind:'continuity-short',block:old.block,
     broadcast_start_seconds:round(t),broadcast_end_seconds:end});
   recordUsed(best);
   const show=best.series_id||best.show;
   showCounts.set(show,(showCounts.get(show)||0)+1);
   t=end;
  }
  // Keep long gaps watchable when every unused full short is too long.
  // An excerpt leaves the authored programme after the break on its original clock.
  if(stop-t>LIMIT){
   const remaining=stop-t;
   const preview=programmes.filter(p=>p.duration_seconds>remaining&&!alreadyUsed(p))
     .reduce((best,p)=>!best||p.duration_seconds<best.duration_seconds?p:best,null);
   if(preview){
    const end=round(stop-Math.min(60,remaining-LIMIT));
    out.push({...preview,title:preview.title+' — Preview',editorial_kind:'continuity-preview',
      block:old.block,broadcast_start_seconds:t,broadcast_end_seconds:end});
    recordUsed(preview);
    t=end;
   }
  }
  if(stop-t>.0001){
   out.push({type:'Filler',show:channel,title:channel+' — Next programme shortly',
     presentation:true,block:old.block,broadcast_start_seconds:round(t),broadcast_end_seconds:stop});
  }
 }
 return out;
}
function southParkBlock(items, month, day, channel) {
 if(channel!=='AAA')return items;
 const entry=root.BOOTLEG_SOUTH_PARK_SCHEDULE?.[month]?.[day];
 if(!entry)return items;
 const [start,replace,episodes]=entry;
 const hourEnd=start+3600;
 const total=episodes.reduce((seconds,episode)=>seconds+episode[3],0)+(episodes.length-1)*15;
 const covered=items.filter(p=>p.broadcast_end_seconds>start&&p.broadcast_start_seconds<(replace?hourEnd:start+total));
 if(!covered.length)return items;
 const first=covered[0],last=covered.at(-1);
 if(replace){
  if(first.broadcast_start_seconds!==start||last.broadcast_end_seconds!==hourEnd||
     covered.some(p=>!['Episode','Break','Filler'].includes(p.type)))return items;
 }else if(covered.length!==1||first.type!=='Break'||first.broadcast_start_seconds>start||
          first.broadcast_end_seconds+0.001<start+total)return items;
 const block=first.block;
 const makeBreak=(from,to)=>({type:'Break',show:channel,title:channel+' — Channel break',
   broadcast_start_seconds:from,broadcast_end_seconds:to,break_sequence:[-1],block});
 const replacement=[];
 if(first.broadcast_start_seconds<start)replacement.push(makeBreak(first.broadcast_start_seconds,start));
 let cursor=start;
 for(const [season,episode,title,duration,path] of episodes){
  if(cursor>start){replacement.push(makeBreak(cursor,cursor+15));cursor+=15;}
  const code='S'+String(season).padStart(2,'0')+'E'+String(episode).padStart(2,'0');
  const end=Math.round((cursor+duration)*1000)/1000;
  replacement.push({type:'Episode',show:'South Park',title:'South Park — '+code+' — '+title,
    series_id:'south-park',season_number:season,episode_number:episode,content_id:'south-park:'+season+':'+episode,
    url:'https://archive.org/download/northplayground/'+path,source_page:'https://archive.org/details/northplayground',
    duration_seconds:duration,broadcast_start_seconds:cursor,broadcast_end_seconds:end,block});
  cursor=end;
 }
 if(cursor<last.broadcast_end_seconds)replacement.push(makeBreak(cursor,last.broadcast_end_seconds));
 return [...items.slice(0,items.indexOf(first)),...replacement,...items.slice(items.indexOf(last)+1)];
}
/* Christmas closes down with compatible, contrasting fireplaces rather than
   relying on one problematic archive encode across every station. The timed
   slot itself is unchanged; the player loops these verified A/V sources. */
const christmasHearths=[
 {
  title:'Valley Forge Yule Log — NPS / Gregory Purifoy',
  url:'https://www.nps.gov/nps-audiovideo/audiovideo/fef1b01c-3943-466e-b2c9-65708a91eb17720p.mp4',
  duration_seconds:1689.588,
  source_page:'https://www.nps.gov/media/video/view.htm?id=90196f2b-725b-4e94-b09b-d1210b0127ab'
 },
 {
  title:'Mount Rainier Holiday Hearth — Mount Rainier National Park (CC BY 3.0)',
  url:'https://upload.wikimedia.org/wikipedia/commons/transcoded/d/d4/Mount_Rainier_Holiday_Hearth.webm/Mount_Rainier_Holiday_Hearth.webm.480p.vp9.webm',
  duration_seconds:1982.267,
  source_page:'https://commons.wikimedia.org/wiki/File:Mount_Rainier_Holiday_Hearth.webm'
 }
];
function christmasNight(item,month,channel){
 if(month!==12||item.type!=='Filler'||!item.loop||!/After hours.*Christmas fireplace/i.test(item.block||''))return item;
 const valley=['90s Toons','Japanime','Off-Licence TV','AAA','What'].includes(channel);
 const primary=christmasHearths[valley?0:1],fallback=christmasHearths[valley?1:0];
 return {...item,...primary,alternates:[fallback.url],duration_evidence:'Verified playable video and audio streams'};
}

function plan({year,month,day,channel,items=[],breaks={}}){
 const start=wall(year,month,day),next=new Date(Date.UTC(year,month-1,day+1)),end=wall(next.getUTCFullYear(),next.getUTCMonth()+1,next.getUTCDate());
 if(items.some(p=>!Number.isFinite(p.broadcast_start_seconds)||!Number.isFinite(p.broadcast_end_seconds)))throw new Error('Written timetable missing. Rebuild the monthly schedules.');
 const additions=root.BOOTLEG_ARCHIVE_APPOINTMENTS?.[month]?.[day]?.[channel]||[];
 const selected = root.BootlegDecemberFilms?.apply(items, month, day, channel) ?? items;
 const scheduled=selected.flatMap(item=>{
    const start = item.broadcast_start_seconds;
    const end = item.broadcast_end_seconds;
    if (item.type !== 'Break') {
      // Only a deliberately identified film repeat may be replaced. A changed
      // source timetable leaves the original booking intact.
      const replacement = additions.find(p =>
        p.replaces?.title === item.title &&
        p.replaces.end_seconds === end &&
        p.broadcast_start_seconds === start &&
        p.broadcast_end_seconds <= end &&
        p.broadcast_end_seconds > start
      );
      if (!replacement) return [item];
      const { replaces, ...programme } = replacement;
      const slot = { ...programme, block: item.block };
      if (slot.broadcast_end_seconds === end) return [slot];
      return [slot, {
        type: 'Break',
        block: item.block,
        broadcast_start_seconds: slot.broadcast_end_seconds,
        broadcast_end_seconds: end
      }];
    }
    const contained = additions.filter(p =>
      !p.replaces && p.broadcast_start_seconds >= start && p.broadcast_end_seconds <= end
    );
  if(!contained.length)return [item];
  const segments=[];
  let cursor=start;
  for(const programme of contained){
   if(programme.broadcast_start_seconds<cursor)continue;
   if(cursor<programme.broadcast_start_seconds)segments.push({...item,broadcast_start_seconds:cursor,broadcast_end_seconds:programme.broadcast_start_seconds});
   segments.push({...programme,block:item.block});
   cursor=programme.broadcast_end_seconds;
  }
  if(cursor<end)segments.push({...item,broadcast_start_seconds:cursor});
  return segments;
 });
 const adjusted=improveContinuity(southParkBlock(scheduled,month,day,channel),channel,year,month,day,breaks);
 const seed=`written-tv-v1:${year}-${month}-${day}:${channel}`;
 const expanded=[];
 for(const p of adjusted){
  if(p.type!=='Break'){expanded.push(p);continue;}
  const station=breaks.channels?.[channel];if(!station)throw new Error('Missing channel break media.');
  let t=p.broadcast_start_seconds;
  for(const index of p.break_sequence){
   const clip=index===-1?stationIdent(station,channel,year,month,day,t):station.adverts[index];if(!clip)throw new Error('Invalid channel break index.');
   const finish=Math.min(p.broadcast_end_seconds,t+clip.duration_seconds);
   expanded.push({...clip,block:p.block,broadcast_start_seconds:t,broadcast_end_seconds:finish});t=finish;
  }
 }
 const slots=expanded.map(p=>christmasNight(p,month,channel)).map(p=>({...p,start:start+p.broadcast_start_seconds*1000,end:start+p.broadcast_end_seconds*1000,slot_id:seed+':'+p.broadcast_start_seconds}));
 const active=eventsOn(year,month,day);
 return {start,end,slots,version:'written-tv-v1',holiday_events:active,holiday_labels:active.map(e=>holidayNames[e]),date:`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`};
}
function locate(plan,now){const index=plan.slots.findIndex(s=>now>=s.start&&now<s.end);return index<0?null:{index,item:plan.slots[index],offset:(now-plan.slots[index].start)/1000};}
root.BootlegClock={contentKey,seriesKey,parts,wall,plan,locate,isClassic,isKidsAnime,isAdult,easterDate,holidayDates,eventsOn,holidayEligible};
})(globalThis);
