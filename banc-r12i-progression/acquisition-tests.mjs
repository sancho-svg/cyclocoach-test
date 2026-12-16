import {createAcquisition} from './acquisition.mjs';
const D=180/Math.PI/6371000,pt=x=>({lat:49,lon:.2+x*D/Math.cos(49*Math.PI/180),ele:null}),item=()=>({type:'trace',segments:[[pt(0),pt(100),pt(200),pt(300)]]});
function fixture(){
 let wall=1700000000000,mono=0,active=true,success,error,clears=[],opts=null,watchCalls=0,events=[];
 const geo={watchPosition(s,e,o){watchCalls++;success=s;error=e;opts=o;return 7},clearWatch(id){clears.push(id)}};
 const a=createAcquisition(item(),{geo,wall:()=>wall,mono:()=>mono,active:()=>active,onStatus:x=>events.push(x)});
 return {a,geo,events,clears,options:()=>opts,calls:()=>watchCalls,advance(ms){mono+=ms;wall+=ms},setActive(v){active=v},fix(x=10,accuracy=4,age=0){const p=pt(x);success({timestamp:wall-age,coords:{latitude:p.lat,longitude:p.lon,accuracy}})},error(code){error({code,message:'private raw error'})}};
}
export function runAcquisitionTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const start=()=>{let x=fixture();x.a.start(true);return x},three=x=>{x.fix(10);x.advance(1000);x.fix(15);x.advance(1000);x.fix(20)};
 check('R12I cycle de vie : aucune surveillance sans accord explicite',()=>{let x=fixture();return reject(()=>x.a.start(false))&&x.calls()===0&&!x.a.summary().started});
 check('R12I cycle de vie : conditions défavorables interdisent le démarrage',()=>{let x=fixture();x.setActive(false);return reject(()=>x.a.start(true))&&x.calls()===0});
 check('R12I cycle de vie : demande haute précision sans position mise en cache',()=>{let x=start();return x.calls()===1&&x.options().enableHighAccuracy&&x.options().maximumAge===0&&x.a.status().kind==='waiting'});
 check('R12I cycle de vie : trois positions fraîches rapprochées',()=>{let x=start();three(x);return x.a.status().kind==='matched-shadow'&&x.a.summary().matching.confirmed===1});
 check('R12I cycle de vie : position ancienne rejetée',()=>{let x=start();x.fix(10,4,5000);return x.a.status().kind==='invalid-fix'});
 check('R12I cycle de vie : précision insuffisante rejetée',()=>{let x=start();x.fix(10,40);return x.a.status().kind==='invalid-fix'});
 check('R12I cycle de vie : disparition du résultat après 4 secondes sans signal',()=>{let x=start();three(x);x.advance(4001);let r=x.a.tick();return r.kind==='no-fix'&&!Object.hasOwn(r,'approximateAlongM')&&x.a.summary().staleTimeouts===1});
 check('R12I cycle de vie : aucune répétition du compteur de perte',()=>{let x=start();three(x);x.advance(4001);x.a.tick();x.a.tick();return x.a.summary().staleTimeouts===1});
 check('R12I cycle de vie : retour proche exige trois observations après perte',()=>{let x=start();three(x);x.advance(5000);x.a.tick();x.fix(21);let a=x.a.status().kind;x.advance(1000);x.fix(23);let b=x.a.status().kind;x.advance(1000);x.fix(25);return a==='reacquiring'&&b==='reacquiring'&&x.a.status().kind==='matched-shadow'});
 check('R12I cycle de vie : refus de permission arrête la surveillance',()=>{let x=start();x.error(1);return x.clears.join()==='7'&&!x.a.summary().running&&x.a.summary().stopReason==='permission-denied'});
 check('R12I cycle de vie : indisponibilité et délai ne donnent pas de position',()=>{let x=start();three(x);x.error(2);x.error(3);let r=x.a.summary();return x.a.status().kind==='no-fix'&&r.running&&r.unavailableErrors===1&&r.timeoutErrors===1});
 check('R12I cycle de vie : interruption des conditions avant prochain relevé',()=>{let x=start();x.setActive(false);x.fix();return !x.a.summary().running&&x.a.summary().callbacks===0&&x.clears.length===1});
 check('R12I cycle de vie : rappel natif tardif ignoré après arrêt',()=>{let x=start();three(x);x.a.stop();x.advance(1000);x.fix(25);x.error(1);return x.a.summary().callbacks===3&&x.a.summary().permissionErrors===0&&x.a.status().kind==='stopped'});
 check('R12I cycle de vie : durée maximale de 90 minutes',()=>{let x=start();x.advance(5400000);x.a.tick();return x.a.summary().stopReason==='duration-limit'&&x.clears.length===1});
 check('R12I cycle de vie : pas de redémarrage implicite',()=>{let x=start();x.a.stop();return reject(()=>x.a.start(true))&&x.calls()===1});
 check('R12I cycle de vie : diagnostic agrégé sans coordonnées ni message brut',()=>{let x=start();three(x);x.error(2);const r=x.a.summary(),s=JSON.stringify(r);return !r.coordinatesExported&&!r.routeGuidanceActive&&!r.gpsAccuracyValidated&&!s.includes('private raw error')&&!s.includes('approximateAlongM')&&!s.includes('latitude')});
 check('R12I cycle de vie : erreur synchrone libère le watch retourné tardivement',()=>{let clear=[];const a=createAcquisition(item(),{geo:{watchPosition(s,e){e({code:1});return 8},clearWatch(id){clear.push(id)}},mono:()=>0});a.start(true);return clear.join()==='8'&&a.summary().stopReason==='permission-denied'});
 check('R12I cycle de vie : échec de démarrage natif isolé',()=>{const a=createAcquisition(item(),{geo:{watchPosition(){throw Error('private')},clearWatch(){}},mono:()=>0});a.start(true);return a.summary().stopReason==='watch-error'&&!a.summary().running});
 check('R12I cycle de vie : fraîcheur calculée depuis le relevé, pas depuis sa livraison',()=>{let x=start();x.advance(3500);x.fix(10,4,3500);x.advance(501);return x.a.tick().kind==='no-fix'});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
