// Policy simulation only: no sensors, GPS, battery API, navigation or speech access.
import {input,checkedTrace,traceNext} from './h6g3g6-core-sim6r-input.mjs';
const kinds=['cadence','heart','gps'];
const bool=x=>typeof x==='boolean';
export const DEFAULT=Object.freeze({online:true,localMap:true,routeCertain:true,storageOK:true,battery:80,interrupted:false,safe:true});
export function gate(){let previous=null,epoch=null,slots={},paused=false,reason=null,awaitingNew=false;
 return {step(frame,context){const f=checkedTrace(frame);const t=f.trace;const c=context;
 if(!c||Object.keys(c).sort().join()!==Object.keys(DEFAULT).sort().join()||Object.keys(DEFAULT).filter(k=>k!=='battery').some(k=>!bool(c[k]))||!(c.battery===null||Number.isInteger(c.battery)&&c.battery>=0&&c.battery<=100))throw Error('Contexte fictif invalide');
 if(awaitingNew&&t.epoch<=epoch)throw Error("Nouvelle génération requise");const next=traceNext(previous,f);awaitingNew=false;if(epoch!==t.epoch){slots={};epoch=t.epoch;}
 previous=next;
 if(c.interrupted||!c.storageOK||c.battery!==null&&c.battery<=5){paused=true;reason=c.interrupted?'interruption':!c.storageOK?'stockage indisponible':'batterie critique';slots={};}
 const data={cadence:null,heart:null,grade:null,speed:null};const status={};
 for(const k of kinds){const x=t.sources[k];const old=slots[k];if(paused||x.status!=='valid'){delete slots[k];status[k]=paused?'suspendu':x.status;continue;}
 const n=old?.link===x.link?old.count+(old.at!==x.sourceAt?1:0):1;slots[k]={link:x.link,at:x.sourceAt,count:Math.min(n,2)};status[k]=n>=2?'validé':'confirmation';if(n>=2){if(k==='gps'){data.grade=f.grade;data.speed=f.coachContext.speed;}else data[k]=f[k];}}
 const batteryLow=c.battery!==null&&c.battery<=15;const gps=status.gps==='validé',motion=data.cadence!==null&&data.cadence>0&&data.speed!==null&&data.speed>0;
 const cadence=!paused&&c.safe&&gps&&motion&&data.grade!==null&&data.grade>=-0.5;
 const navigation=!paused&&c.safe&&gps&&c.routeCertain&&c.localMap;
 const functions={record:!paused&&c.storageOK,hydration:!paused,cadenceCorrection:cadence,gearCorrection:cadence&&!batteryLow,heartAnalysis:!paused&&data.heart!==null,gradeTargets:!paused&&gps&&data.grade!==null,navigation,localReroute:navigation,onlineServices:!paused&&c.online&&!batteryLow,optionalDisplay:!paused&&!batteryLow};
 const alerts=[];if(paused)alerts.push(reason);if(!c.online)alerts.push('hors connexion');if(!c.localMap)alerts.push('carte locale absente');if(!c.routeCertain)alerts.push('position sur parcours incertaine');if(batteryLow)alerts.push('batterie faible');if(c.battery===null)alerts.push('batterie inconnue');for(const k of kinds)if(status[k]!=='validé')alerts.push(k+' : '+status[k]);if(gps&&data.grade===null)alerts.push('pente inconnue');
 return {mode:'simulation',at:t.sampleAt,epoch:t.epoch,state:paused?'suspendu':alerts.length?'dégradé':'normal',data,status,functions,alerts,checkpointRequested:paused&&c.storageOK,checkpointConfirmed:false,activated:false};
 },resume(){if(!paused)throw Error('Aucune suspension');paused=false;reason=null;slots={};awaitingNew=true;}};
}
export const SCENARIOS={normal:'Toutes les sources fiables',cadence:'Perte puis retour du Wahoo',heart:'Perte puis retour du Polar H10',gps:'Perte puis retour du GPS',grade:'Pente inconnue',network:'Internet perdu, carte disponible',map:'Internet perdu, carte absente',route:'Position sur parcours incertaine',battery:'Batterie faible puis critique',interrupt:'Interruption puis reprise',storage:'Défaillance du stockage',multiple:'Pertes multiples',stale:'Paquets périmés',zero:'Cadence nulle réelle'};
export function scenario(key){if(!Object.hasOwn(SCENARIOS,key))throw Error('Scénario inconnu');const a=input(),g=gate(),rows=[];let links={};const setup=t=>{a.start(t);links=Object.fromEntries(kinds.map(k=>[k,a.connect(k,t)]));};setup(0);
 const packets=(t,values)=>{for(const k of kinds)if(Object.hasOwn(values,k)&&links[k])a.receive(links[k],{mode:'simulation',at:t,value:values[k]},t);};
 for(let i=0;i<8;i++){const t=i*1000,c={...DEFAULT};let v={cadence:90,heart:136,gps:{grade:5,speed:18,quality:'good'}};
 if(['cadence','heart','gps'].includes(key)){if(i===2){a.disconnect(links[key],t);links[key]=null;}if(i===4)links[key]=a.connect(key,t);if(i===4)delete v[key];}
 if(key==='grade'&&i>=2)v.gps.grade=null;
 if(key==='network'&&i>=2)c.online=false;
 if(key==='map'&&i>=2){c.online=false;c.localMap=false;}
 if(key==='route'&&i>=2)c.routeCertain=false;
 if(key==='battery'&&i>=2)c.battery=i>=5?5:12;
 if(key==='storage'&&i>=2)c.storageOK=false;
 if(key==='multiple'&&i>=2){c.online=false;v.cadence=null;v.heart=null;v.gps={grade:null,speed:null,quality:'bad'};}
 if(key==='stale'&&i>=2)delete v.cadence;
 if(key==='zero'&&i>=2)v.cadence=0;
 if(key==='interrupt'){if(i===2)c.interrupted=true;if(i===4){a.suspend(t);setup(t);g.resume();}}
 packets(t,v);rows.push(g.step(a.sample(t),c));
 }return {scenario:key,label:SCENARIOS[key],rows};}
