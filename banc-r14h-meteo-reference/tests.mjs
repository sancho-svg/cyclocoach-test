import {qualifyIntervalWeather} from './interval-weather.mjs';
import {extractRoadReference} from '../banc-r14g-reference-route/extract.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{try{checks.push({name,ok:fn()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const E=631065600,day=Date.parse('2026-12-01T10:00:00Z')/1000,t=day-E,now=Date.parse('2026-12-16T12:00:00Z');
 function messages(){return [{global:18,fields:{2:t,5:2,6:7,7:1800000,8:1800000}},{global:21,fields:{0:0,1:0,253:t}},{global:21,fields:{0:0,1:4,253:t+1800}},...Array.from({length:1801},(_,i)=>({global:20,fields:{253:t+i,0:Math.round((49+i*6/111194.9266)*2147483648/180),1:Math.round(.2*2147483648/180),2:2750,3:130,4:90,5:i*600,6:6000}}))]}
 function archive({speed=10,dir=0,rain=0,gust=20,temp=19}={}){return {source:'era5-open-meteo',simulation:true,integrityVerified:true,cells:new Map([['49,0.25',{hourly_units:{time:'unixtime',temperature_2m:'°C',precipitation:'mm',wind_speed_10m:'km/h',wind_direction_10m:'°',wind_gusts_10m:'km/h'},hourly:{time:[day,day+3600],temperature_2m:[temp,temp],precipitation:[rain,rain],wind_speed_10m:[speed,speed],wind_direction_10m:[dir,dir],wind_gusts_10m:[gust,gust]}}]])}}
 const run=(o={})=>qualifyIntervalWeather({mode:'simulation',messages:messages(),activityId:'r1',startOffsetS:600,archive:archive(),now,...o});
 const edit=f=>{const a=messages();f(a);return a},near=(a,b)=>Math.abs(a-b)<.001;
 test('vent du nord face au déplacement nord',()=>{const r=run();return r.weather.complete&&near(r.weather.headwind,10)&&near(r.weather.crosswind,0)&&r.summary.coverage===1});
 test('vent du sud favorable, signe conservé',()=>near(run({archive:archive({dir:180})}).weather.headwind,-10));
 test('vent latéral en valeur absolue',()=>{const r=run({archive:archive({dir:90})});return near(r.weather.headwind,0)&&near(r.weather.crosswind,10)});
 test('archive récente hors périmètre pilote',()=>run({now:day*1000+3600000}).reason==='archive-window-unavailable');
 test('heure manquante exclue',()=>{const a=archive();const h=a.cells.get('49,0.25').hourly;for(const k of Object.keys(h))h[k].pop();return run({archive:a}).reason==='archive-incomplete'});
 test('valeur absente jamais remplacée par zéro',()=>run({archive:archive({speed:null})}).reason==='weather-incomplete');
 test('rafales fortes et pluie exclues',()=>[archive({gust:50}),archive({rain:1})].every(a=>run({archive:a}).reason==='weather-variable-or-wet-hour'));
 test('absence de pluie ne prouve pas chaussée sèche',()=>run().summary.roadDrynessInferred===false);
 test('données GPS manquantes rejetées',()=>run({messages:edit(a=>delete a[1000].fields[0])}).reason==='gps-unqualified');
 test('archive non qualifiée rejetée',()=>run({archive:{...archive(),integrityVerified:false}}).reason==='archive-unqualified');
 test('exacte fenêtre et association avec R14G',()=>{const w=run().weather,meta={activityId:'r1',protocol:'reference-A',setup:'bike-A',primary:true,archiveIntegrityVerified:true,protocolAssociationVerified:true,heartSensorVerified:true,conditionsVerified:true,noDraftingConfirmed:true,surface:'dry',weather:w};const r=extractRoadReference({mode:'simulation',messages:messages(),meta,startOffsetS:600});return r.record?.headwind===w.headwind&&r.record?.temperature===19&&w.fromMs===(day+600)*1000&&w.toMs===(day+1800)*1000});
 test('aucun réseau et pas de mode réel',()=>{const a=run();try{run({mode:'live'});return false}catch{return !a.networkUsed&&a.simulation}});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
