// Normalisation de sources fictives. Aucun accès matériel ni réseau.
export const AGE=Object.freeze({cadence:3000,heart:5000,gps:5000});
const kinds=Object.keys(AGE),int=n=>Number.isSafeInteger(n)&&n>=0,range=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys;
export function input(){
 let now=-1,epoch=0,active=false,lastFrame=-1;const slots=Object.fromEntries(kinds.map(k=>[k,{token:null,at:-1,value:null}]));
 function clock(t){if(!int(t)||t<now)throw Error('Horloge monotone invalide');now=t;}
 function kind(k){if(!Object.hasOwn(AGE,k))throw Error('Source inconnue');return slots[k];}
 function clear(){for(const k of kinds)slots[k]={token:null,at:-1,value:null};}
 function reset(t,on){clock(t);epoch++;clear();active=on;lastFrame=-1;}
 function connect(k,t){clock(t);const s=kind(k);if(!active)throw Error('Collecte suspendue');const token=Object.freeze({kind:k,epoch});s.token=token;s.at=-1;s.value=null;return token;}
 function disconnect(token,t){clock(t);const s=Object.hasOwn(AGE,token?.kind)?slots[token.kind]:null;if(!active||!s||s.token!==token)return false;s.token=null;s.at=-1;s.value=null;return true;}
 function receive(token,p,t){clock(t);const k=token?.kind,s=Object.hasOwn(AGE,k)?slots[k]:null;
  if(!active||!s||s.token!==token)return 'ancienne-liaison';
  if(!exact(p,'at,mode,value')||p.mode!=='simulation'||!int(p.at)||p.at>t)return 'refuse';
  if(p.at<=s.at)return 'ordre';
  s.at=p.at;s.value=null;
  if(t-p.at>AGE[k])return 'perime';
  const v=p.value;if(v===null)return 'absent';
  if(k==='cadence'||k==='heart'){if(!range(v,k==='cadence'?0:1,k==='cadence'?220:250))return 'invalide';s.value=v;return 'ok';}
  if(!exact(v,'grade,quality,speed')||v.quality!=='good'||!(v.grade===null||range(v.grade,-25,25))||!(v.speed===null||range(v.speed,0,100)))return 'invalide';
  s.value={grade:v.grade,speed:v.speed};return 'ok';
 }
 function sample(t){clock(t);if(!active)throw Error('Collecte suspendue');if(lastFrame>=0&&t-lastFrame<1000)throw Error('Échéance trop proche');if(lastFrame>=0&&t-lastFrame>=1800){reset(t,false);throw Error('Échéance manquée : suspension');}lastFrame=t;
  const read=k=>{const s=slots[k];return s.token&&s.value!==null&&t-s.at<=AGE[k]?s.value:null;};const g=read('gps');return {mode:'simulation',heart:read('heart'),cadence:read('cadence'),grade:g?.grade??null,coachContext:{speed:g?.speed??null,gear:false,nav:null}};
 }
 return {start:t=>reset(t,true),suspend:t=>reset(t,false),connect,disconnect,receive,sample};
}
