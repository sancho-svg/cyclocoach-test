import {replayDirections} from './replay.mjs';
const D=180/Math.PI/6371000,pt=(x,y)=>({lat:49+y*D,lon:.2+x*D/Math.cos(49*Math.PI/180),ele:null}),trace=points=>({type:'trace',segments:[points.map(([x,y])=>pt(x,y))]}),line=()=>trace([[0,0],[100,0],[200,0],[300,0]]);
export function runDirectionReplayTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 check('R12J : parcours complet dans les deux sens',()=>{let r=replayDirections(line());return r.modes.forward.expectedDirection>0&&r.modes.reverse.expectedDirection>0&&r.modes.forward.observations===r.modes.reverse.observations&&r.coverage==='complete-sampled-trace'});
 check('R12J : aucun sens opposé sur trace droite',()=>Object.values(replayDirections(line()).modes).every(x=>x.oppositeDirection===0&&x.offTrace===0&&x.rejected===0));
 check('R12J : début et fin courts sans direction forcée',()=>Object.values(replayDirections(trace([[0,0],[1,0]])).modes).every(x=>x.expectedDirection===0&&x.observations===2));
 check('R12J : aller-retour superposé conservé comme ambigu',()=>Object.values(replayDirections(trace([[0,0],[100,0],[0,0]])).modes).every(x=>x.ambiguous>0));
 check('R12J : croisement traité sans direction forcée',()=>Object.values(replayDirections(trace([[-80,-80],[80,80],[80,-80],[-80,80]])).modes).every(x=>x.ambiguous>0));
 check('R12J : doubles points ne créent pas de distance',()=>JSON.stringify(replayDirections(trace([[0,0],[0,0],[100,0],[100,0],[200,0]])))===JSON.stringify(replayDirections(trace([[0,0],[100,0],[200,0]]))));
 check('R12J : trace discontinue refusée',()=>{let t=line();return reject(()=>replayDirections({...t,segments:[...t.segments,...t.segments]}))});
 check('R12J : trace trop longue refusée sans échantillonnage caché',()=>reject(()=>replayDirections(trace(Array.from({length:501},(_,i)=>[i%2?450:0,0])))));
 check('R12J : comptages complets dans chaque sens',()=>Object.values(replayDirections(line()).modes).every(x=>x.expectedDirection+x.oppositeDirection+x.undeterminedMatched+x.unmatched===x.observations&&x.ambiguous+x.offTrace+x.review+x.rejected+x.acquiring===x.unmatched));
 check('R12J : replay déterministe et sans mutation',()=>{let t=line(),s=JSON.stringify(t);return JSON.stringify(replayDirections(t))===JSON.stringify(replayDirections(t))&&JSON.stringify(t)===s});
 check('R12J : aucune donnée de position ni validation réelle',()=>{let r=replayDirections(line());return r.syntheticPositions&&!r.coordinatesExported&&!r.privateProgressExported&&!r.gpsAccuracyValidated&&!r.directionProven&&!r.routeGuidanceActive&&!r.recalculationActive&&!JSON.stringify(r).includes('approximateAlongM')});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
