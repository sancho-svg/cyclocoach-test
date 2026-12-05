import {createDeviationObservation,createDeviationTracker} from './h6g3g6c77-events.mjs';
import {fixAt,fixtures} from './h6g3g6c74-match.mjs';
export function runDeviationTests(){
 const out=[],t=(name,f)=>{try{out.push(['C77 · '+name,!!f()]);}catch(e){out.push(['C77 · '+name,false,e.message]);}};
 const item={type:'trace',segments:fixtures.straight.map(seg=>seg.map(p=>({lat:p.latitude,lon:p.longitude})))};
 function rig(){let clock=100000,show=true,watch=0,clear=0,ok,no;const snapshots=[],geo={watchPosition(a,b){watch++;ok=a;no=b;return watch;},clearWatch(){clear++;}};const m=createDeviationObservation({geo,now:()=>clock,visible:()=>show,publish:s=>snapshots.push(s)});return {m,snapshots,counts:()=>[watch,clear],send(x,y,s,a=3){let f=fixAt(x,y,s,a);clock=f.timestamp;ok({coords:f,timestamp:f.timestamp});return m.state();},tick(s){clock=100000+s*1000;m.tick();return m.state();},err(code=2){no({code});return m.state();},hide(){show=false;m.tick();},late(){ok({coords:fixAt(0,20,99),timestamp:199000});}};}
 const start=()=>{let r=rig();r.m.start(item);return r;},e=r=>r.m.state().events;
 // Mouvement fictif progressif (pas de saut GPS), trois preuves à 3 s d'intervalle.
 function depart(r){r.send(0,100,0);r.send(20,100,3);r.send(40,100,6);r.send(60,100,9);r.send(60,100,12);r.send(60,100,15);}
 function approach(r){r.send(40,100,18);r.send(20,100,21);r.send(0,100,24);}
 function ret(r){approach(r);r.send(0,100,27);r.send(0,100,30);}
 t('Aucune acquisition implicite',()=>rig().counts()[0]===0);
 t('Aucun épisode au départ',()=>{let r=start();return e(r).confirmed===0&&e(r).returns===0;});
 t('Proximité initiale sans retour fictif',()=>{let r=start();r.send(0,100,0);return e(r).status==='Proche du tracé'&&!e(r).returns;});
 t('Zone incertaine ne confirme rien',()=>{let r=start();r.send(0,100,0);r.send(35,100,3);return e(r).confirmed===0&&e(r).status.includes('incertaine');});
 t('Écart isolé non confirmé',()=>{let r=start();r.send(60,100,0);return e(r).confirmed===0;});
 t('Écart confirmé après trois positions et six secondes',()=>{let r=start();depart(r);return e(r).confirmed===1&&e(r).departures===1&&e(r).episode;});
 t('Écart dès le départ distingué',()=>{let r=start();[0,3,6].forEach(s=>r.send(60,100,s));return e(r).initial===1&&e(r).departures===0;});
 t('Pas de double comptage à distance',()=>{let r=start();depart(r);r.send(60,100,18);r.send(60,100,21);return e(r).confirmed===1;});
 t('Pas de progression inventée hors trace',()=>{let r=start();depart(r);return r.m.state().match.progress===null;});
 t('Retour en zone incertaine non confirmé',()=>{let r=start();depart(r);r.send(35,100,18);return e(r).returns===0&&e(r).episode;});
 t('Une seule position proche insuffisante',()=>{let r=start();depart(r);approach(r);return e(r).returns===0&&e(r).returnCount===2;});
 t('Retour confirmé après durée suffisante',()=>{let r=start();depart(r);ret(r);return e(r).returns===1&&!e(r).episode;});
 t('Pas de double retour après confirmation',()=>{let r=start();depart(r);ret(r);r.send(0,100,33);return e(r).returns===1;});
 t('Ticks ne gonflent pas les retours',()=>{let r=start();depart(r);approach(r);r.tick(25);r.tick(26);return e(r).returnCount===2&&!e(r).returns;});
 t('Perte de signal interrompt épisode',()=>{let r=start();depart(r);r.err();return e(r).interrupted===1&&!e(r).episode;});
 t('Retour après perte de signal non attribué',()=>{let r=start();depart(r);r.err();r.send(0,100,30);r.send(0,100,33);r.send(0,100,36);return e(r).returns===0;});
 t('Rejet interrompt la confirmation',()=>{let r=start();depart(r);approach(r);r.send(0,100,27,31);return e(r).interrupted===1&&e(r).returnCount===0;});
 t('Expiration interrompt la confirmation',()=>{let r=start();depart(r);approach(r);r.tick(29);return e(r).interrupted===1&&!e(r).episode;});
 t('Masquage libère GPS et conserve bilan',()=>{let r=start();depart(r);r.hide();return !r.m.state().active&&e(r).confirmed===1&&e(r).interrupted===1&&r.counts()[1]===1;});
 t('Arrêt conserve retour confirmé',()=>{let r=start();depart(r);ret(r);r.m.stop();return e(r).returns===1&&!r.m.state().active&&r.m.state().match.progress===null&&r.counts()[1]===1;});
 t('Callback tardif ne modifie pas bilan',()=>{let r=start();depart(r);r.m.stop();let b=JSON.stringify(e(r));r.late();return b===JSON.stringify(e(r));});
 t('Nouvel essai remet bilan à zéro',()=>{let r=start();depart(r);r.m.stop();r.m.start(item);return e(r).confirmed===0&&e(r).interrupted===0;});
 t('Effacement volontaire du diagnostic',()=>{let r=start();depart(r);r.m.stop();r.m.resetDiagnostic();return e(r).confirmed===0;});
 t('Diagnostic sans coordonnées',()=>{let r=start();depart(r);ret(r);return !/latitude|longitude|timestamp|coords|"fix"/.test(JSON.stringify(r.snapshots));});
 t('Original inchangé',()=>{let b=JSON.stringify(item),r=start();depart(r);ret(r);return JSON.stringify(item)===b;});
 // Test direct d'un intervalle de plus de cinq secondes, même si aucun tick intermédiaire.
 t('Lacune sans tick interrompt épisode',()=>{let tr=createDeviationTracker(),s={active:true,evaluated:1,age:0,match:{status:'écart géométrique persistant (indicatif)'}};tr.update(s,10000);tr.update({...s,evaluated:2,match:{status:'proche du tracé',candidates:1,progress:2}},16000);return tr.state().interrupted===1&&!tr.state().returns;});
 return out;
}
