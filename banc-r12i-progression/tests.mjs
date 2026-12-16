import {createAcquisition} from './acquisition.mjs';
const T=1700000000000,D=180/Math.PI/6371000,pt=x=>({lat:49,lon:.2+x*D/Math.cos(49*Math.PI/180),ele:null}),item=()=>({type:'trace',segments:[[pt(0),pt(100),pt(200),pt(300)]]});
function fixture(){
 let wall=T,mono=0,cb,err,active=true,cleared=0;
 const a=createAcquisition(item(),{geo:{watchPosition(s,e){cb=s;err=e;return 0},clearWatch(){cleared++}},wall:()=>wall,mono:()=>mono,active:()=>active});
 a.start(true);
 return {a,fix(x,speed=8,accuracy=4){const p=pt(x);cb({timestamp:wall,coords:{latitude:p.lat,longitude:p.lon,accuracy,speed}});wall+=1000;mono+=1000;return a.status()},advance(ms){wall+=ms;mono+=ms},err(code){err({code})},inactive(){active=false},cleared:()=>cleared};
}
export function runProgressionTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},forward=x=>[10,18,26,34,42,50].map(p=>x.fix(p)).at(-1);
 check('R12I : vitesse native transmise et sens croissant calculé',()=>{let x=fixture();return forward(x).direction==='forward'&&x.a.summary().matching.direction.counts.forward===1});
 check('R12I : sens décroissant calculé sans ordre de demi-tour',()=>{let x=fixture(),r=[150,142,134,126,118,110].map(p=>x.fix(p)).at(-1);return r.direction==='backward'&&!r.directionGuidanceActive&&!r.routeGuidanceActive});
 check('R12I : aucune vitesse inventée sans donnée native',()=>{let x=fixture();return [10,18,26,34,42,50].every(p=>x.fix(p,null).direction==='undetermined')});
 check('R12I : qualité insuffisante efface le sens',()=>{let x=fixture();forward(x);let r=x.fix(58,8,30);return r.kind==='invalid-fix'&&r.rejectionCode==='accuracy-insufficient'&&r.direction==='undetermined'});
 check('R12I : perte de signal efface le sens affichable',()=>{let x=fixture();forward(x);x.advance(4001);let r=x.a.tick();return r.kind==='no-fix'&&r.direction==='undetermined'});
 check('R12I : erreur native efface le sens affichable',()=>{let x=fixture();forward(x);x.err(2);return x.a.status().direction==='undetermined'&&x.a.summary().unavailableErrors===1});
 check('R12I : arrêt efface le sens et ignore les rappels tardifs',()=>{let x=fixture();forward(x);x.a.stop();let s=JSON.stringify(x.a.summary());x.fix(58);return x.a.status().direction==='undetermined'&&x.cleared()===1&&JSON.stringify(x.a.summary())===s});
 check('R12I : interruption stoppe la surveillance',()=>{let x=fixture();forward(x);x.inactive();x.a.tick();return x.a.status().direction==='undetermined'&&x.a.summary().stopReason==='conditions-changed'});
 check('R12I : réconciliation des observations, rejets et sens',()=>{let x=fixture();forward(x);x.fix(58,8,30);x.a.stop();let s=x.a.summary();return s.callbacks===7&&s.matching.accepted===6&&s.matching.rejected===1&&s.matching.quality.countsConsistent&&s.matching.direction.countsConsistent});
 check('R12I : aucun guidage ni valeur individuelle exportée',()=>{let x=fixture();forward(x);x.a.stop();let s=x.a.summary(),j=JSON.stringify(s);return !s.gpsAccuracyValidated&&!s.routeGuidanceActive&&!s.recalculationActive&&!s.matching.direction.directionProven&&!s.matching.direction.privateProgressExported&&!j.includes('approximateAlongM')&&!j.includes('latitude')});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
