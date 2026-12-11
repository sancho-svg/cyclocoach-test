// Normalisation de sources fictives. Aucun accès matériel ni réseau.
export const AGE=Object.freeze({cadence:3000,heart:5000,gps:5000});
const kinds=Object.keys(AGE),int=n=>Number.isSafeInteger(n)&&n>=0,range=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys;
export function input(){
 let now=-1,epoch=0,serial=0,active=false,lastFrame=-1;const blank=()=>({token:null,at:-1,receivedAt:null,value:null,status:'unlinked',quality:null});const slots=Object.fromEntries(kinds.map(k=>[k,blank()]));
 function clock(t){if(!int(t)||t<now)throw Error('Horloge monotone invalide');now=t;}
 function kind(k){if(!Object.hasOwn(AGE,k))throw Error('Source inconnue');return slots[k];}
 function clear(){for(const k of kinds)slots[k]=blank();}
 function reset(t,on){clock(t);if(on)epoch++;clear();active=on;lastFrame=-1;}
 function connect(k,t){clock(t);const s=kind(k);if(!active)throw Error('Collecte suspendue');const token=Object.freeze({kind:k,epoch,link:++serial,connectedAt:t});Object.assign(s,blank(),{token,status:'waiting'});return token;}
 function disconnect(token,t){clock(t);const s=Object.hasOwn(AGE,token?.kind)?slots[token.kind]:null;if(!active||!s||s.token!==token)return false;Object.assign(s,blank());return true;}
 function receive(token,p,t){clock(t);const k=token?.kind,s=Object.hasOwn(AGE,k)?slots[k]:null;
  if(!active||!s||s.token!==token)return 'ancienne-liaison';
  if(!exact(p,'at,mode,value')||p.mode!=='simulation'||!int(p.at)||p.at>t||p.at<s.token.connectedAt)return 'refuse';
  if(p.at<=s.at)return 'ordre';
  s.at=p.at;s.receivedAt=t;s.value=null;s.quality=null;
  if(t-p.at>AGE[k]){s.status='stale-on-arrival';return 'perime';}
  const v=p.value;if(v===null){s.status='absent';return 'absent';}
  if(k==='cadence'||k==='heart'){if(!range(v,k==='cadence'?0:1,k==='cadence'?220:250)){s.status='invalid';return 'invalide';}s.value=v;s.status='valid';return 'ok';}
  if(exact(v,'grade,quality,speed')&&v.quality==='bad'){s.status='bad-quality';s.quality='bad';return 'invalide';}
  if(!exact(v,'grade,quality,speed')||v.quality!=='good'||!(v.grade===null||range(v.grade,-25,25))||!(v.speed===null||range(v.speed,0,100))){s.status='invalid';return 'invalide';}
  s.value={grade:v.grade,speed:v.speed};s.status='valid';s.quality='good';return 'ok';
 }
 function sample(t){clock(t);if(!active)throw Error('Collecte suspendue');if(lastFrame>=0&&t-lastFrame<1000)throw Error('Échéance trop proche');if(lastFrame>=0&&t-lastFrame>=1800){reset(t,false);throw Error('Échéance manquée : suspension');}lastFrame=t;
  const read=k=>{const s=slots[k];return s.token&&s.value!==null&&t-s.at<=AGE[k]?s.value:null;};const g=read('gps');const sources=Object.fromEntries(kinds.map(k=>{const s=slots[k];return [k,{link:s.token?.link??null,connectedAt:s.token?.connectedAt??null,sourceAt:s.at<0?null:s.at,receivedAt:s.receivedAt,status:s.status==='valid'&&t-s.at>AGE[k]?'expired':s.status,quality:s.quality}]}));return {mode:'simulation',heart:read('heart'),cadence:read('cadence'),grade:g?.grade??null,coachContext:{speed:g?.speed??null,gear:false,nav:null},trace:{sampleAt:t,epoch,sources}};
 }
 return {start:t=>reset(t,true),suspend:t=>reset(t,false),connect,disconnect,receive,sample};
}

// Métadonnées synthétiques : aucune identité matérielle ni horloge de capteur présumée.
export function checkedTrace(f){
 const bad=()=>{throw Error('Traçabilité fictive incohérente')},q=f?.trace,c=f?.coachContext;
 if(!exact(f,'cadence,coachContext,grade,heart,mode,trace')||f.mode!=='simulation'||!exact(q,'epoch,sampleAt,sources')||!int(q.sampleAt)||q.sampleAt%1000!==0||!int(q.epoch)||q.epoch<1||!exact(q.sources,'cadence,gps,heart')||!exact(c,'gear,nav,speed')||c.gear!==false||c.nav!==null)bad();
 if(!(f.cadence===null||range(f.cadence,0,220))||!(f.heart===null||range(f.heart,1,250))||!(f.grade===null||range(f.grade,-25,25))||!(c.speed===null||range(c.speed,0,100)))bad();
 for(const k of kinds){const x=q.sources[k],v=k==='gps'?(f.grade!==null||c.speed!==null):f[k]!==null;
  if(!exact(x,'connectedAt,link,quality,receivedAt,sourceAt,status')||!['unlinked','waiting','valid','expired','absent','invalid','bad-quality','stale-on-arrival'].includes(x.status))bad();
  if(x.status==='unlinked'){if([x.link,x.connectedAt,x.sourceAt,x.receivedAt,x.quality].some(a=>a!==null))bad();}
  else {if(!int(x.link)||x.link<1||!int(x.connectedAt)||x.connectedAt>q.sampleAt)bad();
   if(x.status==='waiting'){if(x.sourceAt!==null||x.receivedAt!==null||x.quality!==null)bad();}
   else {if(!int(x.sourceAt)||!int(x.receivedAt)||x.sourceAt<x.connectedAt||x.receivedAt<x.sourceAt||x.receivedAt>q.sampleAt)bad();
    const age=q.sampleAt-x.sourceAt,arrival=x.receivedAt-x.sourceAt;
    if(x.status==='stale-on-arrival'?arrival<=AGE[k]:arrival>AGE[k])bad();
    if(x.status==='valid'&&age>AGE[k]||x.status==='expired'&&age<=AGE[k])bad();
    if(x.quality!==(k==='gps'&&['valid','expired'].includes(x.status)?'good':k==='gps'&&x.status==='bad-quality'?'bad':null)||x.status==='bad-quality'&&k!=='gps')bad();
   }
  }
  if(x.status==='valid'?(k!=='gps'&&!v):v)bad();
 }
 return structuredClone(f);
}
export function traceNext(prev,f){const q=checkedTrace(f).trace;if(prev&&(q.epoch<prev.epoch||q.sampleAt<=prev.sampleAt||q.epoch===prev.epoch&&q.sampleAt-prev.sampleAt!==1000))throw Error('Ancienne génération ou échéance incohérente');
 const old=prev?.epoch===q.epoch?prev.sources:{};const sources={};
 for(const k of kinds){const x=q.sources[k],p=old[k];if(x.link===null){sources[k]=p?{...p,closed:true}:null;continue;}
  if(p&&(x.link<p.link||x.link===p.link&&(p.closed||x.connectedAt!==p.connectedAt||p.sourceAt!==null&&(x.sourceAt===null||x.sourceAt<p.sourceAt)||p.receivedAt!==null&&(x.receivedAt===null||x.receivedAt<p.receivedAt))))throw Error('Ancienne liaison ou paquet incohérent');
  if(p&&x.link===p.link&&x.sourceAt===p.sourceAt&&x.receivedAt!==p.receivedAt)throw Error('Réception modifiée');
  const value=k==='gps'?{grade:f.grade,speed:f.coachContext.speed}:f[k];if(p&&x.link===p.link&&x.sourceAt===p.sourceAt){if(p.status!==x.status&&!(p.status==='valid'&&x.status==='expired'))throw Error('État de paquet modifié');if(p.status===x.status&&JSON.stringify(p.value)!==JSON.stringify(value))throw Error('Valeur de paquet modifiée');}sources[k]={...x,closed:false,value};
 }
 return {epoch:q.epoch,sampleAt:q.sampleAt,sources};
}
export function rowFrame(r){if(r.grade===null?r.gps!==null:(!r.gps||r.gps.grade!==r.grade||r.gps.quality!=='good'))throw Error('Pente archivée incohérente');return checkedTrace({mode:r.mode,heart:r.heart,cadence:r.cadence,grade:r.grade,coachContext:r.coachContext,trace:r.trace});}
