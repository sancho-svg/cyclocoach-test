// A13: read-only projection of validated A10 synthetic archives. Never merges sample streams.
const M='simulation',clone=structuredClone,finite=Number.isFinite,round=x=>Math.round(x*100)/100;
const ok=(x,a,b)=>finite(x)&&x>=a&&x<=b, fail=m=>{throw Error(m)};
const percent=(n,d)=>d>0?round(n/d*100):null;
const adequate=(n,d)=>d!==null&&n>=120&&n/d>=.8;
const labels=['0 %','1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et +'];
const band=g=>!ok(g,-.5,25)?null:g<.5?0:g<2.5?1:g<4.5?2:g<6.5?3:g<8.5?4:g<10.5?5:6;
const mean=(s,n)=>n?round(s/n):null;
const pair=(a,b,k,l,h)=>ok(a[k],l,h)&&ok(b[k],l,h)?(a[k]+b[k])/2:null;
function gridFor(g,doc){if(g===null)return null;if(g?.mode!==M||g.sessionId!==doc.id||g.startMs!==doc.createdAt||g.confirmed!==true||typeof g.version!=='string'||!g.version.trim()||!Array.isArray(g.targets)||g.targets.length!==7||g.targets.some(t=>!Array.isArray(t)||t.length!==4||t.some((x,i)=>!Number.isInteger(x)||!ok(x,1,200)||i>0&&x<t[i-1])))fail('Grille locale historique explicitement associée requise');return g;}
function classify(x,t){const [lo,min,max,hi]=t;return x<lo?'below':x>hi?'above':x>=min&&x<=max?'target':'tolerance';}
function localDetail(doc,grid){const bins=labels.map((label,i)=>({label,target:grid?.targets[i]??null,seconds:0,cs:0,hs:0,ss:0,ps:0,c:0,h:0,v:0,vert:0,pvert:0,ph:0,inTarget:0,below:0,above:0,tolerance:0,uncertain:0}));
 let observed=0,hs=0,hr=0,cs=0,cad=0,positive=0,pcad=0,zero=0,maxHeart=null,ss=0,speed=0,joint=0,jv=0,jc=0,jh=0,held=0;const heart=[];
 for(let i=1;i<doc.frames.length;i++){const a=doc.frames[i-1],b=doc.frames[i];if(a.epoch!==b.epoch||b.sampleAt-a.sampleAt!==1000)continue;observed++;
  const h=pair(a,b,'heart',35,220),c=pair(a,b,'cadence',0,200),cp=pair(a,b,'cadence',1,200),v=pair(a,b,'speed',.1,90);
  if(h!==null){hs++;hr+=h;maxHeart=Math.max(maxHeart??0,a.heart,b.heart);if(Number.isInteger(a.heart)&&Number.isInteger(b.heart))heart.push({a:a.heart,b:b.heart});}
  if(c!==null){cs++;cad+=c;if(a.cadence===0&&b.cadence===0)zero++;}if(cp!==null){positive++;pcad+=cp;}
  if(v!==null){ss++;speed+=v;if(a.speedKind==='held'||b.speedKind==='held')held++;}
  if(v!==null&&cp!==null&&h!==null){joint++;jv+=v;jc+=cp;jh+=h;}
  const j=band(a.grade);if(j===null||band(b.grade)!==j)continue;const z=bins[j];z.seconds++;
  if(h!==null){z.hs++;z.h+=h;}if(cp!==null){z.cs++;z.c+=cp;if(z.target){const x=classify(a.cadence,z.target),y=classify(b.cadence,z.target);z[x!==y?'uncertain':x==='target'?'inTarget':x]++;}}
  if(v!==null){z.ss++;z.v+=v;const vert=j>0?(a.speed*1000*a.grade/100/Math.hypot(1,a.grade/100)+b.speed*1000*b.grade/100/Math.hypot(1,b.grade/100))/2:0;z.vert+=vert;if(h!==null){z.ps++;z.ph+=h;z.pvert+=vert;}}
 }
 const duration=doc.actualSeconds,summary=(sum,n)=>({mean:mean(sum,n),seconds:n,coveragePercent:percent(n,duration)});
 const bs=bins.map((z,i)=>({label:z.label,target:z.target,seconds:z.seconds,cadenceSeconds:z.cs,heartSeconds:z.hs,speedSeconds:z.ss,pairedSeconds:z.ps,cadence:mean(z.c,z.cs),heart:mean(z.h,z.hs),speed:adequate(z.ss,z.seconds)?mean(z.v,z.ss):null,vam:i>0&&adequate(z.ss,z.seconds)?mean(z.vert,z.ss):null,vamHr:i>0&&adequate(z.ps,z.seconds)?round(z.pvert/z.ph):null,adherenceOK:!!z.target&&duration!==null&&adequate(z.cs,z.seconds),inTargetSeconds:z.inTarget,below:z.below,above:z.above,tolerance:z.tolerance,uncertain:z.uncertain}));
 return {observed,heart:summary(hr,hs),heartIntervals:heart,maxHeart,cadence:{...summary(cad,cs),positive:summary(pcad,positive),zeroSeconds:zero},speed:summary(speed,ss),heldSpeedSeconds:held,bands:bs,ceg:{value:adequate(joint,duration)?round(jv/joint*jc/jh):null,seconds:joint,coveragePercent:percent(joint,duration),formula:'moyennes appariées : vitesse × cadence ÷ FC',caution:'Vitesse GPS estimée; indice descriptif, non comparable aux FIT.'}};
}
export function createLocalReport({mode,unified,personal,profileEngine,heartZones,titles}={}){
 if(mode!==M||typeof unified?.analyze!=='function'||typeof personal?.generate!=='function'||typeof profileEngine?.profileAt!=='function'||typeof heartZones!=='function'||!Array.isArray(titles)||titles.length!==12)fail('Moteurs de simulation requis');
 const header=(d,g)=>({revision:d.revision,representative:g.representative,originalIds:g.originalIds,kind:g.kind,consolidatedMetrics:g.metrics,metricsAreDescriptive:true});
 async function generate(document,id,options={}){
  const d=clone(document),o=clone(options),all=await unified.analyze(d),p=all.consolidated.projection;
  const g=p.groups.find(g=>g.representative===id);if(!g)fail('Sélectionner le représentant de la séance unique');
  const local=d.common.payload.sessions.find(x=>x.id===id),source=header(d,g),pending=p.pending.length>0||all.qualified.selectedFitOverlap===true;
  const companionFit=all.consolidated.fitReports.filter(f=>g.originalIds.includes(f.id)&&f.id!==id).map(f=>({sourceId:f.id,summary:f.report.summary,kind:'FIT-summary-complementary-not-merged'}));
  if(!local){const r=await personal.generate(d,id,o);return {...r,source:{...source,primary:'FIT',companionFit,localAnalysisId:g.localAnalysisId,comparisonPolicy:'FIT representatives only; no mixed sample streams'},coachEligible:false,gridChangeAllowed:false,activated:false};}
  const grid=gridFor(o.gridRecord??null,local),q=localDetail(local,grid),row=all.consolidated.localAnalysis.sessions.find(x=>x.id===id);
  if(!row||row.observedSeconds!==q.observed)fail('Divergence avec rejeu historique local');
  const day=new Date(local.createdAt).toISOString().slice(0,10),profile=profileEngine.profileAt(d.common.payload.profile,day),duration=local.actualSeconds;
  const zones=heartZones({verified:duration!==null,timer:duration,intervals:q.heartIntervals},profile);
  const validBands=q.bands.filter(b=>b.adherenceOK),n=validBands.reduce((s,b)=>s+b.cadenceSeconds,0);
  const reasons=[];if(duration===null)reasons.push('Durée réalisée inconnue.');if(!adequate(q.heart.seconds,duration))reasons.push('Couverture cardiaque insuffisante.');if(!grid)reasons.push('Grille locale historique non associée.');if(pending)reasons.push('Rapprochements ou chevauchements non résolus.');
  const data=[{activity:'local-unqualified-type',startMs:local.createdAt,distance:{value:null,source:'missing-local-distance'},elapsedSeconds:local.elapsedSeconds,actualSeconds:duration,observedSeconds:q.observed,coveragePercent:percent(q.observed,duration),speed:q.speed,heart:q.heart,cadence:q.cadence,gain:null,weather:null,complementary:source.consolidatedMetrics,historicalProfile:{day,timezone:'UTC simulation',version:profile?.version??null,weight:profile?.weight??null,goal:profile?.goal??null}},
  {score:null,experimentalScore:null,reason:'Chronologie des phases locales non attestée; barème officiel non homologué.'},
  {gridVersion:grid?.version??null,available:n>0,bands:q.bands,seconds:n,weightedPercent:n?percent(validBands.reduce((s,b)=>s+b.inTargetSeconds,0),n):null,method:'Intervalles contigus, même époque et catégorie, deux cadences positives; transitions distinctes; pente estimée.'},
  {mean:q.heart.mean,maxObserved:q.maxHeart,seconds:q.heart.seconds,coveragePercent:q.heart.coveragePercent,zones:zones.zones,zoneQualification:zones,zonesReason:zones.reason,method:'Durée locale confirmée, non chronomètre FIT vérifié; lacunes exclues.'},
  {bands:q.bands.map(({label,seconds,speedSeconds,speed,vam})=>({label,seconds,speedSeconds,speed,vam})),vamEstimated:true,speedEstimated:true,heldSpeedSeconds:q.heldSpeedSeconds},
  {bands:q.bands.map(({label,pairedSeconds,vamHr})=>({label,pairedSeconds,vamHr})),comparisons:[],method:'Profil et vitesse estimés, FC appariée; aucune comparaison mixte FIT.'},
  {...q.ceg,previous:null,deltaPercent:null,normalizedIndex:null},
  {distance:null,speed:null,scope:'Palmarès local suspendu : type, distance et provenance des vitesses non comparables.'},
  {items:adequate(q.heart.seconds,duration)?['Couverture FC suffisante selon seuil expérimental.']:[]},
  {items:reasons},
  {text:'Bilan local descriptif fictif; aucune prescription automatique.',profileVersion:profile?.version??null,goal:profile?.goal??null,historyPartial:true,comparisonsBlocked:true,gridChangeAllowed:false,coachEligible:false},
  {points:[],graphs:{},scope:'Courbes inter-séances locales suspendues jusqu’à qualification du type et des conditions; pas de comparaison mixte.'}];
  return {mode:M,id,revision:d.revision,source:{...source,primary:'local',companionFit,comparisonPolicy:'No mixed sample streams or ranks'},profileSnapshot:profile,profileRevision:d.common.payload.profile.revision,profileDate:day,prescriptionAuthenticated:false,coachEligible:false,gridChangeAllowed:false,activated:false,sections:titles.map((title,i)=>({number:i+1,title,...data[i]}))};
 }
 async function list(document){const a=await unified.analyze(clone(document)),p=a.consolidated.projection;return {mode:M,uniqueCount:p.uniqueCount,provisional:p.totalsProvisional,groups:p.groups.map(g=>({id:g.representative,originalIds:g.originalIds,kind:g.kind,reportKind:g.localAnalysisId===g.representative?'local':'FIT'})),activated:false};}
 return Object.freeze({generate,list});
}
