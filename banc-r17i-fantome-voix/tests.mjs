import {createGhostVoice,audioEligibility} from './voice.mjs';
function snap(t,extra={}){return {mode:'simulation',t,voiceMode:'actif',localAudioReady:true,higherPriorityBusy:false,safeContext:true,guidanceCompliant:true,routeCertain:true,moving:true,ghostMode:true,view:{schema:'R17H-ghost-view-v1',status:'matched-fixture',delta:{direction:'ahead',seconds:25},comparisonLabel:'Avance estimée',simulation:true,activePrescription:false},...extra}}
function qualify(v,extra={},start=0){let s,c;for(let t=start;t<=start+15;t++){s=snap(t,extra);c=v.observe(s)}return {s,c}}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const make=()=>createGhostVoice({mode:'simulation'});
 test('avance stable : texte sans accélération',()=>{const v=make(),{s,c}=qualify(v);return c.kind==='ahead'&&v.consume(c,s)===c&&c.text.includes('Maintiens les consignes')});
 test('retard : aucune demande de rattrapage',()=>{const v=make(),view={...snap(0).view,delta:{direction:'behind',seconds:25}},r=qualify(v,{view});return r.c.kind==='behind'&&!r.c.text.includes('rattrape')});
 test('écart faible silencieux',()=>!qualify(make(),{view:{...snap(0).view,delta:{direction:'ahead',seconds:10}}}).c);
 test('écart incertain silencieux',()=>!qualify(make(),{view:{...snap(0).view,status:'difference-uncertain',delta:null}}).c);
 test('navigation, hydratation ou consigne prioritaire bloque',()=>!qualify(make(),{higherPriorityBusy:true}).c);
 test('contexte non sûr ou effort non conforme bloque',()=>!qualify(make(),{safeContext:false}).c&&!qualify(make(),{guidanceCompliant:false}).c);
 test('silencieux et réduit respectés',()=>!qualify(make(),{voiceMode:'silencieux'}).c&&!qualify(make(),{voiceMode:'réduit'}).c);
 test('capteurs ou trajet non qualifiés',()=>!qualify(make(),{routeCertain:false}).c);
 test('aucune répétition immédiate',()=>{const v=make(),{s,c}=qualify(v);v.consume(c,s);return !v.observe(snap(16))});
 test('aucun message périmé après interruption prioritaire',()=>{const v=make(),{s,c}=qualify(v);return !v.consume(c,{...s,higherPriorityBusy:true})&&!v.consume(c,s)});
 test('coupure de chronologie réinitialise stabilité',()=>{const v=make();v.observe(snap(0));return !v.observe(snap(20))});
 test('suspension une fois seulement',()=>{const v=make(),view={...snap(0).view,status:'gps-unqualified',delta:null,comparisonLabel:'Comparaison suspendue'},s=snap(0,{view}),c=v.observe(s);return c.kind==='suspended'&&v.consume(c,s)&&!v.observe(snap(301,{view}))});
 test('arrêt interdit annonce',()=>{const v=make();v.stop();return !qualify(v).c});
 test('Antoine : aucun clip approuvé ni audio réel',()=>{const {c}=qualify(make()),a=audioEligibility(c);return a.voice==='Antoine'&&!a.approvedExactClip&&!a.realAudioEnabled});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
