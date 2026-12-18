// R22F: metadata only, old origin. No database open, localStorage values or cache bodies.
export const KNOWN=Object.freeze([
 ['CycloCoach','Historique initial et réglages'],
 ['CycloCoachRoutes','Mémoire des parcours'],
 ['cyclocoach-r8f-archives-isolated-v1','Archives de référence R8F'],
 ['cyclocoach-r9f-generation-isolated-v1','Génération R9F'],
 ['cyclocoach-r9i-history-journal-v1','Journal FIT R9I'],
 ['cyclocoach-r9k-independent-fits-v1','FIT indépendants R9K'],
 ['cyclocoach-r9o-recovery-isolated-v1','Récupération R9O'],
 ['cyclocoach-r9p-generations-v1','Générations de sauvegarde R9P'],
 ['cyclocoach-r10o-local-calendar-pilot-v1','Confirmations du calendrier'],
 ['cyclocoach-r10s-wellbeing-pilot-v1','Journal de sensations'],
 ['cyclocoach-r11n-availability-v1','Disponibilités'],
 ['cyclocoach-r16b-declared-appointments-v1','Rendez-vous'],
 ['cyclocoach-r18x-private-phone-traces-v1','Traces fantôme prospectives']
].map(Object.freeze));
const fixtures=['cyclocoach-r10f-fixture-','cyclocoach-r10o-fixture-','cyclocoach-r10s-fixture-','cyclocoach-r11n-fixture-','cyclocoach-r15f-fixture-','cyclocoach-r15p-fixture-','cyclocoach-r15u-fixture-','cyclocoach-r16b-fixture-','cyclocoach-r16e-fixture-','cyclocoach-r18w-fixture-','cyclocoach-r18z-fixture-',...KNOWN.filter(([n])=>/^cyclocoach-r(?:8f|9f|9i|9k|9o|9p)-/.test(n)).map(([n])=>n+'-fixture-')];
const count=x=>Number.isSafeInteger(x)&&x>=0?String(x):'X';
export function classify(entries){
 if(!Array.isArray(entries)||entries.some(e=>typeof e?.name!=='string'||!Number.isSafeInteger(e.version)||e.version<1)||new Set(entries.map(e=>e.name)).size!==entries.length)throw Error('METADATA');
 const nameSet=new Set(entries.map(e=>e.name)),present=KNOWN.map(([n])=>nameSet.has(n)),known=new Set(KNOWN.map(([n])=>n));
 let fixtureLike=0,maps=0,other=0;
 for(const n of nameSet){if(known.has(n))continue;if(fixtures.some(f=>n.startsWith(f)&&n.length>f.length))fixtureLike++;else if(/^cyclocoach-map-r19[egh]-[a-zA-Z0-9_.-]+$/.test(n))maps++;else other++}
 return {present,fixtureLike,maps,other};
}
export function line(r){return 'R22F · DB-'+r.present.map(b=>b?'1':'0').join('')+' · MAP-'+count(r.maps)+' · FIX-'+count(r.fixtureLike)+' · AUTRES-'+count(r.other)+' · LS-'+count(r.local)+' · SS-'+count(r.session)+' · CACHE-'+count(r.caches)}
async function safeCount(fn){try{const n=await fn();return Number.isSafeInteger(n)&&n>=0?n:null}catch{return null}}
export async function inspectMetadata(env=globalThis){
 if(typeof env.indexedDB?.databases!=='function')return {status:'UNSUPPORTED'};
 try{
  const a=classify(await env.indexedDB.databases());
  const [local,session,caches]=await Promise.all([safeCount(()=>env.localStorage.length),safeCount(()=>env.sessionStorage.length),safeCount(async()=>(await env.caches.keys()).length)]);
  return {status:'OK',...a,local,session,caches};
 }catch{return {status:'REVIEW'}}
}
