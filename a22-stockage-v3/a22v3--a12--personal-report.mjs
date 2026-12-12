// A12 : projection de simulation, aucune écriture ni activation sportive.
const M='simulation', EPOCH=631065600, finite=Number.isFinite, round=x=>Math.round(x*100)/100;
const fail=m=>{throw Error(m)}, copy=structuredClone;
const exact=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join()===keys.slice().sort().join();
const hrOK=x=>Number.isInteger(x)&&x>=35&&x<=220;
// Same timer and endpoint rules as A11. Expose active-time index only for qualified pairs.
export function heartTimeline(messages,rows,expected){
 const sessions=messages.filter(m=>m.global===18);if(sessions.length!==1)fail('Une session FIT requise');
 const s=sessions[0].fields,start=s[2],timer=s[8]/1000,end=start+s[7]/1000;
 const windows=[];let open=null,last=-1,ok=true;
 for(const f of messages.filter(m=>m.global===21&&m.fields[0]===0).map(m=>m.fields)){
  const t=f[253],type=f[1];if(!Number.isSafeInteger(t)||t<start||t>end||t<last){ok=false;break;}last=t;
  if(type===0&&open===null&&(!windows.length||t>windows.at(-1)[1]))open=t;else if([1,4].includes(type)&&open!==null&&t>open){windows.push([open,t]);open=null;}else{ok=false;break;}}
 ok=ok&&open===null&&windows.length>0&&windows.reduce((sum,[a,b])=>sum+b-a,0)===timer;
 if(ok!==expected.timerVerified||timer!==expected.timerSeconds||(start+EPOCH)*1000!==expected.startMs)fail('Divergence chronomètre A11');
 if(!ok)return {verified:false,timer,intervals:[]};
 const counts=new Map();for(const p of rows)if(p.time!==null)counts.set(p.time,(counts.get(p.time)??0)+1);
 let wi=0,offset=0,prior=-1;const intervals=[];
 for(const p of rows){if(p.time===null)continue;if(!Number.isSafeInteger(p.time)||p.time<start||p.time>Math.ceil(end)||p.time<prior)fail('Chronologie invalide');prior=p.time;}
 for(let i=0;i<rows.length-1;i++){const a=rows[i],b=rows[i+1];if(counts.get(a.time)!==1||counts.get(b.time)!==1||b.time-a.time!==1)continue;
  while(wi<windows.length&&windows[wi][1]<=a.time){offset+=windows[wi][1]-windows[wi][0];wi++;}const w=windows[wi];if(!w||a.time<w[0]||b.time>w[1]||!hrOK(a.hr)||!hrOK(b.hr))continue;
  intervals.push({activeSecond:offset+a.time-w[0],a:a.hr,b:b.hr});}
 const mean=intervals.length?round(intervals.reduce((sum,x)=>sum+(x.a+x.b)/2,0)/intervals.length):null;
 if(intervals.length!==expected.heart.seconds||mean!==expected.heart.mean)fail('Divergence support FC A11');
 return {verified:true,timer,intervals};
}
export function heartZones(t,profile){
 const r=profile?.rest?.value,m=profile?.max?.value;
 if(!t.verified||!finite(r)||!finite(m)||r<30||m>220||m-r<30)return {available:false,reason:'Chronomètre ou réserve cardiaque historique insuffisante',zones:null};
 const limits=[.6,.7,.8,.9,.95,1].map(x=>Math.round(r+x*(m-r)));
 const zones=limits.map((upper,i)=>({zone:i+1,lower:i?limits[i-1]+1:0,upper,seconds:0}));
 let aboveMaxSeconds=0,uncertainSeconds=0;
 const classify=x=>{const i=limits.findIndex(v=>x<=v);return i===-1?6:i};
 for(const p of t.intervals){const a=classify(p.a),b=classify(p.b);if(a!==b)uncertainSeconds++;else if(a===6)aboveMaxSeconds++;else zones[a].seconds++;}
 const validSeconds=t.intervals.length,missingSeconds=t.timer-validSeconds,classifiedSeconds=validSeconds-uncertainSeconds;
 const available=classifiedSeconds>=120&&classifiedSeconds/t.timer>=.8;
 return {available,reason:available?null:'Couverture classée inférieure au seuil expérimental (120 s et 80 %)',zones:zones.map(z=>({...z,percentOfClassified:available?round(100*z.seconds/classifiedSeconds):null})),aboveMaxSeconds,uncertainSeconds,missingSeconds,validSeconds,classifiedSeconds,coveragePercent:round(100*classifiedSeconds/t.timer),method:'Six zones historiques, réserve FC; deux bornes dans la même zone; transitions non attribuées; pourcentage sur temps classé, hors données inconnues.',profileVersion:profile.version};
}
// Association explicite de test, pas un plan authentifié ni un barème de production approuvé.
export function pilot(t,p,{id,startMs,profile,score}){
 const no=reason=>({score:null,experimentalScore:null,reason,components:[]});
 if(p===null)return no('Prescription historique non associée');
 if(!exact(p,['mode','id','startMs','profileVersion','confirmed','type','plannedSeconds','phases'])||p.mode!==M||p.id!==id||p.startMs!==startMs||p.confirmed!==true||!profile||p.profileVersion!==profile.version)return no('Association de prescription non confirmée ou incohérente');
 if(!['endurance','récupération','cadence'].includes(p.type))return no('Objectif hors barème historique');
 if(p.type==='cadence')return no('Blocs de travail cadence non raccordés');
 if(!t.verified||!Number.isInteger(p.plannedSeconds)||p.plannedSeconds<1||p.plannedSeconds>86400||!Array.isArray(p.phases)||!p.phases.length||p.phases.length>100||p.phases.some(x=>!exact(x,['seconds','hr'])||!Number.isInteger(x.seconds)||x.seconds<=0||!Array.isArray(x.hr)||x.hr.length!==2||!x.hr.every(hrOK)||x.hr[0]>x.hr[1])||p.phases.reduce((s,x)=>s+x.seconds,0)!==p.plannedSeconds)return no('Chronomètre ou phases invalides');
 let offset=0;const phases=p.phases.map((x,i)=>{const a=offset;offset+=x.seconds;const b=Math.min(t.timer,i===p.phases.length-1?Math.max(offset,t.timer):offset);return {a:Math.min(a,t.timer),b,seconds:Math.max(0,b-a),target:x.hr,inRange:0,below:0,above:0,uncertain:0}});
 if(phases.some(x=>x.seconds===0))return no('Une phase prévue n’a pas été réalisée');
 let i=0;for(const x of t.intervals){while(i<phases.length&&x.activeSecond>=phases[i].b)i++;const ph=phases[i];if(!ph||x.activeSecond<ph.a||x.activeSecond+1>ph.b)continue;
  const classify=h=>h<ph.target[0]?'below':h>ph.target[1]?'above':'inRange';const a=classify(x.a),b=classify(x.b);ph[a===b?a:'uncertain']++;}
 const result=score({confirmed:true,associated:true,type:p.type,plannedSeconds:p.plannedSeconds,actualSeconds:t.timer,phases});
 return {score:null,experimentalScore:result.score,reason:result.reason??'Barème H6-G3D1 pilote, non homologué pour une note personnelle.',components:result.components,phases,method:'Durée active reconstituée; FC aux deux bornes; transitions exclues du crédit; dernière phase prolongée si dépassement (règle historique).'};
}
export function createPersonalReport({mode,report,registry,profileEngine,score,detail,readFIT,records,checkEnvelope}={}){
 if(mode!==M||typeof report?.generate!=='function'||typeof registry?.original!=='function'||typeof profileEngine?.profileAt!=='function'||[score,detail?.analyze,readFIT,records,checkEnvelope].some(x=>typeof x!=='function'))fail('Moteurs de simulation requis');
 async function generate(document,id,{gridRecord=null,prescription=null}={}){
  const d=copy(document),p=copy(prescription),g=copy(gridRecord),base=await report.generate(d,id,{gridRecord:g});const buffer=await registry.original(d.registry,id);checkEnvelope(buffer);
  const q=detail.analyze(buffer),day=new Date(q.startMs).toISOString().slice(0,10),profile=profileEngine.profileAt(d.common.payload.profile,day);
  const messages=readFIT(buffer),timeline=heartTimeline(messages,records(messages),q);const zones=heartZones(timeline,profile);const trial=pilot(timeline,p,{id,startMs:q.startMs,profile,score});
  const sections=base.sections;sections[0].historicalProfile={day,timezone:'UTC (convention historique de simulation)',version:profile?.version??null,weight:profile?.weight??null,goal:profile?.goal??null};
  sections[1]={...sections[1],...trial};sections[3]={...sections[3],zones:zones.zones,zonesReason:zones.reason,zoneQualification:zones,profile:profile?{version:profile.version,rest:profile.rest,max:profile.max,threshold:profile.threshold}:null};
  sections[10].profileVersion=profile?.version??null;sections[10].goal=profile?.goal??null;sections[10].text='Bilan descriptif de simulation avec profil historique disponible; aucun conseil sportif automatique.';
  return {...base,profileSnapshot:profile,profileRevision:d.common.payload.profile.revision,profileDate:day,prescriptionAuthenticated:false,coachEligible:false,gridChangeAllowed:false,activated:false};
 }
 return Object.freeze({generate});
}
