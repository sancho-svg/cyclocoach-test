import {createGPSObserver,inspectFix,GPS_OPTIONS} from './h6g3g6c72-gps.mjs';
export function runGPSObservationTests(){
 const out=[],t=(name,fn)=>{try{out.push(['C72 GPS · '+name,Boolean(fn())]);}catch(e){out.push(['C72 GPS · '+name,false,e.message]);}};
 const base=100000,p=(time=base,accuracy=10,lat=49,lon=.2)=>({timestamp:time,coords:{latitude:lat,longitude:lon,accuracy}});
 function mock({visible=true,secure=true,geo=true,syncError=false,fail=false}={}){let n=base,shown=visible,calls=0,opts,clear=[],callbacks=[];const provider={watchPosition(ok,err,o){calls++;opts=o;if(fail)throw Error('test');callbacks.push({ok,err});if(syncError)err({code:1});return calls-1;},clearWatch(id){clear.push(id);}};const observer=createGPSObserver({geo:geo?provider:null,secure,now:()=>n,visible:()=>shown});return {o:observer,callbacks,clear,clock:x=>n=x,hide:()=>shown=false,calls:()=>calls,opts:()=>opts};}
 t('Position valide',()=>inspectFix(p(),base).fix.latitude===49);
 t('Limite précision 30 m',()=>!!inspectFix(p(base,30),base).fix);
 t('Imprécision refusée',()=>inspectFix(p(base,31),base).quality==='imprécise');
 t('Latitude hors limites',()=>!inspectFix(p(base,10,91),base).fix);
 t('Longitude hors limites',()=>!inspectFix(p(base,10,49,181),base).fix);
 t('Précision nulle refusée',()=>!inspectFix(p(base,0),base).fix);
 t('Précision non numérique',()=>!inspectFix(p(base,NaN),base).fix);
 t('Horodatage absent',()=>!inspectFix({coords:p().coords},base).fix);
 t('Position périmée à 15 s',()=>inspectFix(p(base-15000),base).quality==='périmée');
 t('Date future incohérente',()=>!inspectFix(p(base+2001),base).fix);
 t('Aucune acquisition implicite',()=>{const m=mock();return !m.o.state().active&&m.calls()===0;});
 t('Options acquisition',()=>{const m=mock();m.o.start();return JSON.stringify(m.opts())===JSON.stringify(GPS_OPTIONS);});
 t('Pas de double abonnement',()=>{const m=mock();m.o.start();m.o.start();return m.calls()===1;});
 t('Position courante et compteurs',()=>{const m=mock();m.o.start();m.callbacks[0].ok(p());return m.o.state().accepted===1&&m.o.state().fix.longitude===.2;});
 t('Position imprécise efface ancienne',()=>{const m=mock();m.o.start();m.callbacks[0].ok(p());m.clock(base+1);m.callbacks[0].ok(p(base+1,60));return !m.o.state().fix&&m.o.state().accuracy===60;});
 t('Doublon non compté comme accepté',()=>{const m=mock();m.o.start();m.callbacks[0].ok(p());m.callbacks[0].ok(p());return m.o.state().accepted===1&&m.o.state().rejected===1;});
 t('Périmée effacée une seule fois',()=>{const m=mock();m.o.start();m.callbacks[0].ok(p());m.clock(base+15000);m.o.tick();m.o.tick();return !m.o.state().fix&&m.o.state().stale===1;});
 t('Signal retrouvé',()=>{const m=mock();m.o.start();m.callbacks[0].err({code:2});m.callbacks[0].ok(p());return m.o.state().errors===1&&!!m.o.state().fix;});
 t('Timeout efface position',()=>{const m=mock();m.o.start();m.callbacks[0].ok(p());m.callbacks[0].err({code:3});return !m.o.state().fix&&m.o.state().active;});
 t('Permission refusée libère watch 0',()=>{const m=mock();m.o.start();m.callbacks[0].err({code:1});return !m.o.state().active&&m.clear[0]===0;});
 t('Arrêt efface coordonnées',()=>{const m=mock();m.o.start();m.callbacks[0].ok(p());m.o.stop();return !m.o.state().fix&&!m.o.state().active&&m.clear.length===1;});
 t('Callback tardif ignoré',()=>{const m=mock();m.o.start();m.o.stop();m.callbacks[0].ok(p());return !m.o.state().fix&&m.o.state().received===0;});
 t('Ancien callback ignoré après redémarrage',()=>{const m=mock();m.o.start();m.o.stop();m.o.start();m.callbacks[0].ok(p());return !m.o.state().fix&&m.o.state().received===0;});
 t('Page masquée arrête',()=>{const m=mock();m.o.start();m.hide();m.o.tick();return !m.o.state().active&&m.clear.length===1;});
 t('Page masquée refuse départ',()=>{const m=mock({visible:false});return !m.o.start()&&m.calls()===0;});
 t('Contexte non sécurisé refuse départ',()=>{const m=mock({secure:false});return !m.o.start()&&m.calls()===0;});
 t('API absente',()=>{const m=mock({geo:false});return !m.o.start()&&m.calls()===0;});
 t('Exception de démarrage',()=>{const m=mock({fail:true});return !m.o.start()&&!m.o.state().active;});
 t('Refus synchrone libère watch',()=>{const m=mock({syncError:true});return !m.o.start()&&m.clear[0]===0;});
 t('État publié ne modifie pas position interne',()=>{const m=mock();m.o.start();m.callbacks[0].ok(p());m.o.state().fix.latitude=0;return m.o.state().fix.latitude===49;});
 t('Nouveau départ remet compteurs à zéro',()=>{const m=mock();m.o.start();m.callbacks[0].ok(p());m.o.stop();m.o.start();return m.o.state().received===0;});
 t('Temps observation non négatif',()=>{const m=mock();m.o.start();m.clock(base-1000);return m.o.state().seconds===0;});
 return out;
}
