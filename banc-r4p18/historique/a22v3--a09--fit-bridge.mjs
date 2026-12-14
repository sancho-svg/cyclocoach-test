// A07 : préparation locale, données de test uniquement. Aucun stockage ni réseau.
const fail=m=>{throw Error(m)}, copy=structuredClone;
const epoch=631065600, maxBytes=16*1024*1024;
const finite=Number.isFinite, int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
export function crc16(bytes){let crc=0;for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc&1)?(crc>>>1)^0xa001:crc>>>1;}return crc;}
export function checkEnvelope(buffer){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<14||buffer.byteLength>maxBytes)fail('Taille FIT non admissible');
 const v=new DataView(buffer), b=new Uint8Array(buffer),h=b[0];
 if(![12,14].includes(h)||b.length<h+2||String.fromCharCode(...b.slice(8,12))!=='.FIT')fail('En-tête FIT non pris en charge');
 const end=h+v.getUint32(4,true);if(end+2!==b.length||end===h)fail('Longueur FIT incohérente');
 if(h===14&&v.getUint16(12,true)!==0&&crc16(b.subarray(0,12))!==v.getUint16(12,true))fail('CRC en-tête incorrect');
 if(crc16(b.subarray(0,end))!==v.getUint16(end,true))fail('CRC fichier incorrect');
 // Preflight strict structural bounds before the legacy reader; no unsupported architecture.
 let p=h,last=false;const defs=new Map();const need=n=>{if(p+n>end)fail('Structure FIT tronquée');};
 while(p<end){const x=b[p++],compressed=!!(x&128),id=compressed?(x>>5)&3:x&15;
  if(!compressed&&x&64){if(x&16)fail('Bit réservé');need(5);if(b[p++]!==0)fail('Réservé définition');const a=b[p++];if(a>1)fail('Architecture FIT invalide');p+=2;const n=b[p++];let size=0,stamp=0,dev=0;const fields=new Set();for(let j=0;j<n;j++){need(3);const f=b[p++],s=b[p++],t=b[p++];if(!s||fields.has(f))fail('Champ FIT invalide');fields.add(f);if(f===253){if(s!==4||(t&31)!==6)fail('Horodatage non pris en charge');stamp=s;}size+=s;}
   if(x&32){need(1);const n=b[p++];for(let j=0;j<n;j++){need(3);p++;const s=b[p++];p++;if(!s)fail('Champ développeur invalide');dev+=s;}}
   if(!size&&!dev)fail('Définition vide');defs.set(id,{size,stamp,dev});continue;
  }
  if(!compressed&&(x&0x30))fail('En-tête données réservé');const d=defs.get(id);if(!d)fail('Définition absente');if(compressed&&(!last||!d.stamp))fail('Horodatage compressé non qualifié');const n=d.size+d.dev-(compressed?d.stamp:0);need(n);if(!compressed&&d.stamp)last=true;p+=n;
 }
 return {headerBytes:h,dataBytes:end-h,crcVerified:true};
}
const scrub=x=>JSON.parse(JSON.stringify(x));
export function createFitBridge({mode,readFIT,records,analyze,classifyActivity,fitHash,reviewCandidates}={}){
 if(mode!=='simulation'||[readFIT,records,analyze,classifyActivity,fitHash,reviewCandidates].some(x=>typeof x!=='function'))fail('Dépendances et simulation requises');
 const fits=new Map(),locals=new Map();let links=[],revision=0;
 function putLocal(doc){if(doc?.mode!==mode||!/^fixture-[\w-]{1,80}$/.test(doc.id??'')||locals.has(doc.id)||!int(doc.createdAt,0,4102444800000)||!int(doc.elapsedSeconds,1,86400)||!(doc.actualSeconds===null||int(doc.actualSeconds,1,doc.elapsedSeconds))||!Array.isArray(doc.frames))fail('Archive locale fictive clôturée attendue');
  // Only metadata for comparison: no claim that observed seconds equal elapsed or timer.
  const row={id:doc.id,source:'cyclocoach',startMs:doc.createdAt,elapsedSeconds:doc.elapsedSeconds,timerSeconds:doc.actualSeconds,km:null,type:'unknown',mode};locals.set(row.id,row);revision++;return copy(row);}
 async function inspect(buffer){const env=checkEnvelope(buffer), raw=buffer.slice(0),id=await fitHash(raw), messages=readFIT(raw), rs=records(messages),sessions=messages.filter(x=>x.global===18);
  if(sessions.length!==1||!rs.length)fail('Une session avec relevés requise');const s=sessions[0].fields;
  if(s[5]!==2)fail('Activité cycliste non confirmée');if(!int(s[2],0,0x7fffffff)||!int(s[7],1000,86400000)||!int(s[8],1,s[7]))fail('Horodatage ou durée FIT incohérents');
  const startMs=(s[2]+epoch)*1000,elapsedSeconds=s[7]/1000,timerSeconds=s[8]/1000;
  let previous=-1,duplicates=0,missingTime=0;
  for(const r of rs){if(r.time===null){missingTime++;continue;}if(!int(r.time,s[2],s[2]+Math.ceil(elapsedSeconds))||r.time<previous)fail('Chronologie des relevés incohérente');if(r.time===previous)duplicates++;previous=r.time;}
  if(previous===-1)fail('Aucun relevé horodaté');
  const activity=classifyActivity(messages),report=scrub(analyze(raw));if(report.activity?.type!==activity.type)fail('Classification contradictoire');
  const km=finite(report.summary.km)&&report.summary.km>=0?report.summary.km:null;
  return {raw,row:{mode,id,source:'fit',startMs,elapsedSeconds,timerSeconds,km,type:activity.type,report,quality:{...env,records:rs.length,duplicates,missingTime,analysisEligible:false}}};
 }
 async function addFixture(buffer,{mode:source}={}){if(source!==mode)fail('Import réel interdit dans ce prototype');const {raw,row}=await inspect(buffer);if(fits.has(row.id))return {status:'duplicate',id:row.id};fits.set(row.id,{raw,row});revision++;return {status:'added',row:copy(row)};}
 function candidates(){const rows=[...fits.values()].map(x=>({id:x.row.id,report:x.row.report}));const out=reviewCandidates(rows).map(x=>({a:x.a.id,b:x.b.id,kind:x.kind}));
  for(const l of locals.values())for(const {row:f} of fits.values()){
   if(l.timerSeconds===null||f.type==='unknown'||Math.min(l.elapsedSeconds,f.elapsedSeconds)<300)continue;
   const delta=Math.abs(l.startMs-f.startMs)/1000, overlap=Math.max(0,Math.min(l.startMs+l.elapsedSeconds*1000,f.startMs+f.elapsedSeconds*1000)-Math.max(l.startMs,f.startMs))/1000;
   const durationDelta=Math.abs(l.timerSeconds-f.timerSeconds),ratio=overlap/Math.max(l.elapsedSeconds,f.elapsedSeconds);
   if(delta<=180&&ratio>=.9&&durationDelta<=Math.max(120,.05*Math.max(l.timerSeconds,f.timerSeconds)))out.push({a:l.id,b:f.id,kind:'cross-source',delta,ratio,durationDelta});
  }
  return out.map(p=>({...p,ambiguous:out.some(q=>q!==p&&[q.a,q.b].some(id=>id===p.a||id===p.b))}));}
 function confirm({a,b,keep,reason,confirmed,expectedRevision}={}){if(expectedRevision!==revision||confirmed!==true||typeof reason!=='string'||!reason.trim()||reason.length>300||![a,b].includes(keep))fail('Confirmation et révision requises');if(!candidates().some(p=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a)))fail('Couple non admissible');if(links.some(p=>[p.a,p.b].some(id=>id===a||id===b)))fail('Lien conflictuel');links.push({a,b,keep,reason:reason.trim()});revision++;return copy(links);}
 function unlink({a,b,confirmed,expectedRevision,reason}={}){if(expectedRevision!==revision||confirmed!==true||typeof reason!=='string'||!reason.trim()||reason.length>300)fail('Confirmation requise');const i=links.findIndex(p=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a));if(i<0)fail('Lien absent');links=links.filter((_,j)=>j!==i);revision++;return copy(links);}
 function snapshot(){const all=[...locals.values(),...Array.from(fits.values(),x=>x.row)],used=new Set(links.flatMap(p=>[p.a,p.b])),excluded=new Set(links.map(p=>p.keep===p.a?p.b:p.a));const pending=candidates().filter(p=>!used.has(p.a)||!used.has(p.b)||!links.some(l=>[l.a,l.b].includes(p.a)&&[l.a,l.b].includes(p.b)));return copy({mode,revision,rawCount:all.length,fitCount:fits.size,localCount:locals.size,links,candidates:candidates(),pending,provisionalCount:all.length-excluded.size,uniqueCount:pending.length?null:all.length-excluded.size,representatives:all.filter(r=>!excluded.has(r.id)),coachEligible:false});}
 function original(id){const x=fits.get(id);if(!x)fail('FIT absent');return x.raw.slice(0);}
 return Object.freeze({addFixture,putLocal,confirm,unlink,snapshot,original});
}
