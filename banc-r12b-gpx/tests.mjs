import {replayTrace} from './replay.mjs';
const m=180/Math.PI/6371000,pt=(x,y)=>({lat:49+y*m,lon:0.2+x*m/Math.cos(49*Math.PI/180),ele:null}),trace=(points)=>({type:'trace',segments:[points.map(([x,y])=>pt(x,y))]});
export function runReplayTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 check('R12B : replay de trace droite, positions explicitement fictives',()=>{let x=replayTrace(trace([[0,0],[100,0],[200,0]]));return x.windows===1&&x.matched>0&&x.syntheticPositions&&!x.gpsAccuracyValidated});
 check('R12B : trois fenêtres au maximum',()=>{let x=replayTrace(trace(Array.from({length:31},(_,i)=>[i*100,0])));return x.windows===3&&x.observations<=183&&x.matched>0});
 check('R12B : retour superposé, ambiguïtés conservées',()=>replayTrace(trace([[0,0],[100,0],[0,0]])).ambiguous>0);
 check('R12B : absence de raccord des segments GPX discontinus',()=>{let t=trace([[0,0],[100,0]]);return reject(()=>replayTrace({...t,segments:[...t.segments,...t.segments]}))});
 check('R12B : aucun changement de la trace source',()=>{let t=trace([[0,0],[100,0]]),s=JSON.stringify(t);replayTrace(t);return s===JSON.stringify(t)});
 check('R12B : diagnostic sans coordonnées, distance ni instruction',()=>{let r=replayTrace(trace([[0,0],[100,0]])),s=JSON.stringify(r);return !r.coordinatesExported&&!r.routeGuidanceActive&&!r.recalculationActive&&!s.includes('49')&&!Object.hasOwn(r,'approximateAlongM')});
 check('R12B : une trace courte ne force pas de confirmation',()=>{let r=replayTrace(trace([[0,0],[1,0]]));return r.observations===2&&r.matched===0});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
