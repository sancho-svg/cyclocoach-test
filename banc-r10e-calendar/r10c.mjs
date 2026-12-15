function evaluate(days,asOf){
 const day=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error('Date invalide');const t=Date.parse(s+'T00:00:00Z');if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==s)throw Error('Date invalide');return t/86400000};
 const end=day(asOf), map=new Map(), ids=new Set();
 const assert=(v,m)=>{if(!v)throw Error(m)};
 assert(Array.isArray(days)&&days.length<=366,'Historique invalide');
 for(const d of days){
  const n=day(d.date);assert(n<end&&!map.has(n),'Jour ouvert, futur ou dupliqué');
  assert(['rest','unknown','training'].includes(d.status)&&Array.isArray(d.sessions),'Etat invalide');
  assert(d.status==='training'?d.sessions.length>0:d.sessions.length===0,'Séances incohérentes');
  let load=0,complete=d.status!=='unknown',observed=0;
  if(d.status==='training'){
   assert(d.closed===true||d.closed===false,'Exhaustivité non renseignée');complete=d.closed;
   for(const s of d.sessions){
    assert(typeof s.id==='string'&&s.id.length>0&&!ids.has(s.id),'Séance dupliquée ou invalide');ids.add(s.id);
    assert(s.method==='linear-HRR-integral-qualified-seconds-only'&&s.reference==='synthetic-v1'&&s.mode==='strict','Méthode ou référence non comparable');
    assert(Number.isSafeInteger(s.totalSeconds)&&s.totalSeconds>0&&Number.isSafeInteger(s.validSeconds)&&s.validSeconds>=0&&s.validSeconds<=s.totalSeconds,'Durée incohérente');
    assert(typeof s.equivalentMinutes==='number'&&Number.isFinite(s.equivalentMinutes)&&s.equivalentMinutes>=0&&s.equivalentMinutes<=s.validSeconds/60+1e-10,'Charge incohérente');
    load+=s.equivalentMinutes;observed+=s.validSeconds;complete=complete&&s.validSeconds===s.totalSeconds;
   }
  }
  map.set(n,{complete,load,observed,status:d.status});
 }
 function window(lo,hi){let known=0,missing=0,partial=0,rest=0,observed=0,load=0;
  for(let n=end-hi;n<end-lo;n++){const r=map.get(n);if(!r||r.status==='unknown'){missing++;continue;}load+=r.load;observed+=r.observed;if(r.complete){known++;if(r.status==='rest')rest++;}else partial++;}
  const count=hi-lo;return {days:count,known,missing,partial,rest,observedSeconds:observed,observedLoad:load,mean:known===count?load/count:null};
 }
 const recent=window(0,7),medium=window(0,28),long=window(0,42),baseline=window(7,42);
 const ratio=recent.mean!==null&&baseline.mean!==null&&baseline.mean>0?recent.mean/baseline.mean:null;
 return {method:'R10C-descriptive-v1',asOf,recent,medium,long,baseline,ratio,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false,activePrescription:false};
}
function runTests(){
 const base='2026-12-15',date=i=>new Date(Date.parse(base+'T00:00:00Z')-i*86400000).toISOString().slice(0,10);
 const session=(id,load=30,valid=3600,total=3600)=>({id,method:'linear-HRR-integral-qualified-seconds-only',reference:'synthetic-v1',mode:'strict',totalSeconds:total,validSeconds:valid,equivalentMinutes:load});
 const full=()=>Array.from({length:42},(_,j)=>({date:date(j+1),status:'training',closed:true,sessions:[session('s'+j)]}));
 const get=(x=full())=>evaluate(x,base),reject=f=>{try{f();return false}catch{return true}};
 const tests=[],test=(name,f)=>{try{tests.push({name,ok:f()===true})}catch(e){tests.push({name,ok:false,error:String(e.message)})}};
 test('Charge constante : trois fenêtres et rapport = 1',()=>{let r=get();return r.recent.mean===30&&r.medium.mean===30&&r.long.mean===30&&r.ratio===1});
 test('Sept jours récents exclus de la référence de 35 jours',()=>{let a=full();for(let i=0;i<7;i++)a[i].sessions[0].equivalentMinutes=60;let r=get(a);return r.recent.mean===60&&r.baseline.mean===30&&r.ratio===2});
 test('Jour sans enregistrement non assimilé à du repos',()=>{let r=get(full().slice(1));return r.recent.missing===1&&r.recent.mean===null&&r.ratio===null});
 test('Repos confirmé donne zéro et compte comme connu',()=>{let a=full();a[0]={date:date(1),status:'rest',sessions:[]};let r=get(a);return r.recent.rest===1&&r.recent.known===7&&r.recent.observedLoad===180});
 test('Jour explicitement inconnu ne fournit pas de moyenne',()=>{let a=full();a[0]={date:date(1),status:'unknown',sessions:[]};return get(a).recent.mean===null});
 test('Mesure partielle conservée sans extrapolation',()=>{let a=full();a[0].sessions=[session('s0',10,1200)];let r=get(a);return r.recent.partial===1&&r.recent.observedLoad===190&&r.recent.mean===null});
 test('Journée non exhaustive : pas de moyenne',()=>{let a=full();a[0].closed=false;return get(a).recent.partial===1&&get(a).ratio===null});
 test('Deux séances dans un même jour additionnées',()=>{let a=full();a[0].sessions.push(session('second',20));return get(a).recent.observedLoad===230});
 test('Séance dupliquée refusée même sur deux jours',()=>{let a=full();a[1].sessions[0].id='s0';return reject(()=>get(a))});
 test('Jour dupliqué refusé',()=>{let a=full();a.push(a[0]);return reject(()=>get(a))});
 test('Aujourd’hui non clôturé exclu',()=>{let a=full();a[0].date=base;return reject(()=>get(a))});
 test('Date future refusée',()=>{let a=full();a[0].date='2026-12-16';return reject(()=>get(a))});
 test('Date impossible refusée',()=>{let a=full();a[0].date='2026-02-30';return reject(()=>get(a))});
 test('Durée qualifiée supérieure au total refusée',()=>{let a=full();a[0].sessions[0].validSeconds=3601;return reject(()=>get(a))});
 test('Charge hors bornes refusée',()=>{let a=full();a[0].sessions[0].equivalentMinutes=61;return reject(()=>get(a))});
 test('Charge négative ou infinie refusée',()=>[-1,Infinity].every(v=>{let a=full();a[0].sessions[0].equivalentMinutes=v;return reject(()=>get(a))}));
 test('Référence cardiaque modifiée refusée',()=>{let a=full();a[0].sessions[0].reference='other';return reject(()=>get(a))});
 test('Mode provisoire non mélangé au strict',()=>{let a=full();a[0].sessions[0].mode='provisional-interior';return reject(()=>get(a))});
 test('Référence de charge nulle : rapport absent',()=>{let a=full().map(x=>({date:x.date,status:'rest',sessions:[]}));let r=get(a);return r.long.mean===0&&r.ratio===null});
 test('Historique absent : 42 jours inconnus, aucune moyenne',()=>{let r=get([]);return r.long.missing===42&&r.long.mean===null&&r.ratio===null});
 test('Historique inchangé après calcul',()=>{let a=full(),before=JSON.stringify(a);get(a);return JSON.stringify(a)===before});
 test('Aucune estimation physiologique ni prescription',()=>{let r=get();return !r.fitnessEstimated&&!r.fatigueEstimated&&!r.recoveryEstimated&&!r.activePrescription});
 return {checks:tests,passed:tests.filter(t=>t.ok).length,total:tests.length};
}

export {runTests};
