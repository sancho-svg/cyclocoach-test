import {prepareTrace} from '../banc-r12a-gps/matching.mjs';
import {createDirectionMatcher} from './direction.mjs';
const D=180/Math.PI/6371000,T=1700000000000,pt=(x,y=0)=>({lat:49+y*D,lon:.2+x*D/Math.cos(49*Math.PI/180),ele:null}),trace=(points)=>({type:'trace',segments:[points.map(([x,y])=>pt(x,y))]}),line=()=>trace([[0,0],[100,0],[200,0],[300,0]]),make=()=>createDirectionMatcher(prepareTrace(line()));
const obs=(m,x,i,speed=8,acc=4,y=0)=>m.observe({...pt(x,y),t:T+i*1000,speed,accuracy:acc},T+i*1000);
const run=(m,xs,speed=8,acc=4,start=0)=>xs.map((x,i)=>obs(m,x,i+start,speed,acc));
export function runDirectionTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 check('R12H : progression croissante après acquisition',()=>{let m=make(),r=run(m,[10,18,26,34,42,50]);return r.slice(0,5).every(x=>x.direction==='undetermined')&&r[5].direction==='forward'&&!r[5].directionProven});
 check('R12H : progression décroissante distincte du hors trace',()=>{let m=make(),r=run(m,[150,142,134,126,118,110]);return r.at(-1).kind==='matched-shadow'&&r.at(-1).direction==='backward'});
 check('R12H : mouvement GPS apparent à vitesse nulle non interprété',()=>run(make(),[10,18,26,34,42,50],0).every(r=>r.direction==='undetermined'));
 check('R12H : vitesse absente ou aberrante non interprétée',()=>[null,26,NaN].every(s=>run(make(),[10,18,26,34,42,50],s).every(r=>r.direction==='undetermined')));
 check('R12H : oscillation locale sans sens attribué',()=>run(make(),[10,14,9,15,12,16,10,14]).every(r=>r.direction==='undetermined'));
 check('R12H : déplacement sous seuil de précision non interprété',()=>run(make(),[10,15,20,25,30,35],5,15).every(r=>r.direction==='undetermined'));
 check('R12H : dernière inversion annule immédiatement le sens précédent',()=>{let m=make();let r=run(m,[10,18,26,34,42,50]);return r.at(-1).direction==='forward'&&obs(m,47,6).direction==='undetermined'});
 check('R12H : perte de signal efface le sens sans perdre les compteurs',()=>{let m=make();run(m,[10,18,26,34,42,50]);return m.gap().direction==='undetermined'&&obs(m,51,7).direction==='undetermined'&&m.summary().direction.counts.forward===1});
 check('R12H : position hors trace efface le sens',()=>{let m=make();run(m,[10,18,26,34,42,50]);let r=obs(m,51,7,8,4,50);return r.direction==='undetermined'&&r.kind!=='matched-shadow'});
 check('R12H : croisement ambigu n’attribue jamais de sens',()=>{let m=createDirectionMatcher(prepareTrace(trace([[-80,-80],[80,80],[80,-80],[-80,80]])));let r=obs(m,0,0);return r.direction==='undetermined'});
 check('R12H : vitesse indisponible réinitialise la fenêtre',()=>{let m=make();run(m,[10,18,26,34,42,50]);return obs(m,58,6,null).direction==='undetermined'&&obs(m,66,7).direction==='undetermined'});
 check('R12H : intervalle long n’extrapole pas la progression',()=>{let m=make();run(m,[10,18,26,34,42,50]);return obs(m,60,20).direction==='undetermined'});
 check('R12H : compteurs de sens réconciliés avec le rapprochement',()=>{let m=make();run(m,[10,18,26,34,42,50]);obs(m,58,6,8,30);m.gap();const r=m.summary();return r.direction.countsConsistent&&r.quality.countsConsistent&&r.direction.counts.forward===1});
 check('R12H : aucun guidage ou valeur de progression dans le diagnostic',()=>{let m=make();run(m,[10,18,26,34,42,50]);const r=m.summary();return !r.direction.directionProven&&!r.direction.directionGuidanceActive&&!r.direction.privateProgressExported&&!JSON.stringify(r).includes('approximateAlongM')&&!r.routeGuidanceActive});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
