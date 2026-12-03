// C66: read existing zones first. No PBF decoding or writes on a complete plan.
import {coverage,loadZones,MAX_BYTES,MAX_ZONES} from './h6g3g6c44-map.mjs';
import {importLocal} from './h6g3g6c64-pack.mjs';
export async function inspectLocal(plan,{load=loadZones}={}){
 const zones=plan?.zones;
 if(!Array.isArray(zones)||!zones.length||zones.length>MAX_ZONES||zones.some(z=>!Array.isArray(z.bbox)||z.bbox.length!==4||!z.bbox.every(Number.isFinite)||z.bbox[0]<-90||z.bbox[2]>90||z.bbox[1]<-180||z.bbox[3]>180||z.bbox[0]>=z.bbox[2]||z.bbox[1]>=z.bbox[3]||z.id!==z.bbox.join(','))||new Set(zones.map(z=>z.id)).size!==zones.length)throw Error('Plan invalide');
 const records=await load(plan), ids=new Set(zones.map(z=>z.id));
 if(!Array.isArray(records)||records.some(r=>!ids.has(r.zoneId))||new Set(records.map(r=>r.zoneId)).size!==records.length)throw Error('Inventaire local incohérent ; aucune écriture');
 const c=coverage(plan,records);
 if(c.invalid||c.empty||c.conflict||c.bytes>MAX_BYTES)throw Error('Cartes existantes invalides, sans route, divergentes ou trop volumineuses ; aucune écriture. Les cartes sont conservées.');
 const present=new Set(records.map(r=>r.zoneId));
 return {coverage:c,missing:zones.filter(z=>!present.has(z.id)),preserved:records.length};
}
export async function reuseOrExtract(plan,{load=loadZones,extract,commit=importLocal,check=()=>{},onPlan=()=>{}}={}){
 const prior=await inspectLocal(plan,{load});check();onPlan(prior);
 if(!prior.missing.length)return {add:[],skipped:prior.preserved,coverage:prior.coverage,reused:true};
 if(typeof extract!=='function')throw Error(`${prior.missing.length} zone(s) manquante(s) : choisir un fichier PBF, JSON ou OSM.`);
 const missingPlan={...plan,zones:prior.missing};
 const incoming=await extract(missingPlan);check();
 const expected=new Set(prior.missing.map(z=>z.id));
 if(!Array.isArray(incoming?.records)||incoming.records.length!==expected.size||incoming.records.some(r=>!expected.delete(r.zoneId))||expected.size)throw Error('Extraction incomplète ou incohérente ; aucune écriture');
 const r=await commit(plan,incoming.records);
 return {...r,skipped:prior.preserved+r.skipped,reused:false,declaredBounds:incoming.declaredBounds};
}
