import {createAscentRehearsal} from './rehearsal.mjs';
export function runTests(){
 const checks=[],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name,ok})};
 const p=(m,ele)=>({lat:49+m/111194.9266,lon:.2,ele});
 const trace=()=>({type:'trace',segments:[Array.from({length:21},(_,i)=>p(i*50,i<4?40:i<=16?40+(i-4)*3:76))]});
 const context={routeKey:'demo',prescriptionId:'p1',mode:'simulation'};
 const fresh=()=>createAscentRehearsal(trace(),context);
 const fix=(m,t,extra={})=>({...p(m,0),t,accuracy:2,speed:8,...extra});
 const target=t=>({routeKey:'demo',prescriptionId:'p1',current:true,at:t,range:{low:89,high:91}});
 const feed=(m,from=0,to=1000,start=1000,inc=8)=>{const rows=[];for(let x=from,t=start;inc>0?x<=to:x>=to;x+=inc,t+=1000)rows.push(m.step(fix(x,t),t,target(t)));return rows};
 test('parcours complet : approche unique et mode actif',()=>{const m=fresh(),r=feed(m);return r.filter(x=>x.announcementCandidate).length===1&&r.some(x=>x.mode==='ascent')&&r.at(-1).mode==='map'});
 test('sens inverse jamais ascension',()=>{const m=fresh(),r=feed(m,1000,0,1000,-8);return r.every(x=>x.mode==='map'&&!x.announcementCandidate)&&m.summary().backward>0});
 test('acquisition initiale sans ascension prématurée',()=>fresh().step(fix(300,1000),1000,target(1000)).mode==='map');
 test('cadence identique à la prescription reçue',()=>{const m=fresh(),r=feed(m);return r.filter(x=>x.mode==='ascent').every(x=>x.scene.cadence==='89–91')});
 test('prescription périmée ne devient pas cible',()=>{const m=fresh();feed(m,0,400);const t=52000,r=m.step(fix(408,t),t,{...target(t),at:t-5000});return r.scene.cadence==='—'&&m.summary().stalePrescription===1});
 test('prescription autre parcours rejetée',()=>{const m=fresh();return m.step(fix(0,1000),1000,{...target(1000),routeKey:'other'}).scene.cadence==='—'});
 test('hors parcours retire ascension',()=>{const m=fresh();const r=feed(m,0,400);if(r.at(-1).mode!=='ascent')return false;const t=52000;return m.step(fix(408,t,{lon:.25}),t,target(t)).mode==='map'});
 test('arrêt et reprise exigent nouvelle acquisition',()=>{const m=fresh();feed(m,0,400);m.suspend();let blocked=false;try{m.step(fix(408,52000),52000,target(52000))}catch{blocked=true}m.resume();return blocked&&m.step(fix(408,53000),53000,target(53000)).mode==='map'});
 test('demi-tour ne maintient pas ascension indéfiniment',()=>{const m=fresh();const a=feed(m,0,400);if(a.at(-1).mode!=='ascent')return false;const r=feed(m,392,240,52000,-8);return r.every(x=>x.mode==='map')&&r.at(-1).direction==='backward'});
 test('horloge répétée refusée',()=>{const m=fresh();m.step(fix(0,1000),1000,target(1000));try{m.step(fix(8,1000),1000,target(1000));return false}catch{return true}});
 test('fin de répétition interdit nouvelle étape',()=>{const m=fresh();m.stop();try{m.step(fix(0,1000),1000,target(1000));return false}catch{return true}});
 test('aucun mode réel autorisé',()=>{try{createAscentRehearsal(trace(),{...context,mode:'live'});return false}catch{return true}});
 test('rapport agrégé sans positions ni voix',()=>{const m=fresh();feed(m);const s=m.summary(),j=JSON.stringify(s);return s.observations===s.ascent+s.map&&s.observations===s.forward+s.backward+s.uncertain&&!s.coordinatesExported&&!s.voiceSent&&!s.routeGuidanceActive&&!j.includes('"lat"')&&!j.includes('"lon"')&&!j.includes('approximateAlongM')});
 test('trace originale intacte',()=>{const item=trace(),before=JSON.stringify(item),m=createAscentRehearsal(item,context);feed(m);return JSON.stringify(item)===before});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
