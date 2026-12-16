// R14H: interval-specific exposure using the historical ERA5 geometry and archive parser.
// Simulation only; no network, no inference of road dryness from precipitation.
import {geometry,cell,exposure,archiveWindow,parseArchive,MAX_CELLS} from '../h5d810/h6g3f21-weather.mjs';
import {records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {chooseWindows} from '../banc-r5-intervalles/intervals.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
const E=631065600,H=3600,finite=Number.isFinite,range=(x,a,b)=>finite(x)&&x>=a&&x<=b,token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
export function qualifyIntervalWeather({mode,messages,activityId,startOffsetS,durationS=1200,archive,now}={}){
 if(mode!=='simulation'||!token(activityId)||!Array.isArray(messages)||messages.length>200000||!Number.isInteger(startOffsetS)||!range(startOffsetS,600,86400)||!Number.isInteger(durationS)||!range(durationS,1200,7200)||durationS%60||!Number.isSafeInteger(now))throw Error('invalid-input');
 const absent=reason=>({weather:null,reason,simulation:true,networkUsed:false});
 if(classifyActivity(messages).type!=='road')return absent('not-road');
 const s=messages.find(x=>x.global===18).fields,begin=s[2]+startOffsetS,end=begin+durationS,gate=chooseWindows(messages);
 if(!gate.strict||!gate.windows.some(([a,b])=>begin>=a&&end<=b))return absent('clock-unqualified');
 let window;try{window=archiveWindow(begin+E,end+E,now/1000)}catch{return absent('archive-window-unavailable')}
 if(archive?.source!=='era5-open-meteo'||archive?.simulation!==true||archive?.integrityVerified!==true||!(archive.cells instanceof Map))return absent('archive-unqualified');
 const rr=[];let last=-Infinity;
 for(const p of records(messages)){if(!Number.isSafeInteger(p.time)||p.time<=last)return absent('time-ambiguous');last=p.time;if(p.time>=begin&&p.time<=end)rr.push(p)}
 if(rr.length!==durationS+1||rr[0].time!==begin||rr.at(-1).time!==end)return absent('samples-incomplete');
 if(!rr.every(p=>range(p.lat,-75,75)&&range(p.lon,-180,180)&&!(p.lat===0&&p.lon===0)))return absent('gps-unqualified');
 const parsed=new Map(),values=[];let temp=0,head=0,cross=0,gust=0,rainSeconds=0;
 for(let i=0;i<durationS;i+=10){
  const block=rr.slice(i,i+11);let path=0;
  for(let j=1;j<block.length;j++){const d=geometry(block[j-1],block[j]).meters;if(block[j].time-block[j-1].time!==1||!range(d,.2,20))return absent('gps-unqualified');path+=d}
  const g=geometry(block[0],block.at(-1));if(g.meters<20||g.meters/path<.7)return absent('direction-unqualified');
  // One-second assignment to exact time and midpoint cell, with ten-second direction.
  for(let j=0;j<10;j++){
   const a=block[j],b=block[j+1],ka=cell(a).key,kb=cell(b).key;if(ka!==kb)return absent('cell-crossing-unqualified');
   if(!parsed.has(ka)){if(parsed.size>=MAX_CELLS)return absent('cell-limit');try{parsed.set(ka,parseArchive(archive.cells.get(ka),window))}catch{return absent('archive-incomplete')}}
   const t=a.time+E+.5,rows=parsed.get(ka),w=rows.get(Math.round(t/H)*H),rain=rows.get(Math.ceil(t/H)*H)?.precipitation,ex=exposure(g.bearing,w?.wind_speed_10m,w?.wind_direction_10m);
   if(!ex||!range(w?.temperature_2m,-10,45)||!range(w?.wind_gusts_10m,0,400)||!range(rain,0,1000))return absent('weather-incomplete');
   temp+=w.temperature_2m;head+=ex.head;cross+=Math.abs(ex.cross);gust=Math.max(gust,w.wind_gusts_10m);if(rain>0)rainSeconds++;
   values.push({head:ex.head,cross:Math.abs(ex.cross)});
  }
 }
 if(values.length!==durationS)return absent('coverage-incomplete');
 const h=head/durationS,c=cross/durationS;if(!range(h,-20,20)||!range(c,0,20))return absent('outside-pilot-weather-range');
 // Prevent opposing headwinds from looking like constant calm in later comparisons.
 const deviations=values.map(v=>Math.abs(v.head-h)),maxDeviation=Math.max(...deviations);
 if(maxDeviation>5||values.some(v=>Math.abs(v.cross-c)>5)||gust>40||rainSeconds>0)return absent('weather-variable-or-wet-hour');
 return {weather:{sourceQualified:true,activityId,fromMs:(begin+E)*1000,toMs:(end+E)*1000,complete:true,temperature:temp/durationS,headwind:h,crosswind:c,source:'ERA5-open-meteo-simulated',units:'km/h',simulation:true},summary:{coverage:1,cells:parsed.size,maxHeadwindDeviation:maxDeviation,maxGust:gust,secondsInRainHours:rainSeconds,roadDrynessInferred:false},reason:'qualified-simulation',simulation:true,networkUsed:false};
}
