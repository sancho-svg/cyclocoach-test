import {advanced} from './advanced.mjs';
import {readFIT} from './fit.mjs';
import {fitHash} from './bulk-import.mjs';
import {sameActivity,indoorPair} from './dedup.mjs';
export const DB='CycloCoach-H5-D810-CANDIDATE';
export const PROFILE={rest:55,max:172,threshold:158};
export function readInventory(){return new Promise((resolve,reject)=>{
 const q=indexedDB.open(DB,1);q.onupgradeneeded=()=>q.transaction.abort();q.onerror=()=>reject(Error('Base candidate existante inaccessible'));q.onblocked=()=>reject(Error('Base occupée'));
 q.onsuccess=()=>{const db=q.result;try{const tx=db.transaction(['rides','settings'],'readonly'),rows=[],p=tx.objectStore('settings').get('profile'),c=tx.objectStore('rides').openCursor();c.onsuccess=()=>{const cur=c.result;if(cur){rows.push({id:cur.value.id,report:{date:cur.value.report?.date,activity:cur.value.report?.activity,summary:cur.value.report?.summary}});cur.continue();}};tx.oncomplete=()=>{db.close();const profile=p.result?.value??PROFILE;if(Object.keys(PROFILE).some(k=>profile[k]!==PROFILE[k]))reject(Error('Profil incompatible avec le moteur pilote'));else resolve({rows,profile});};tx.onabort=tx.onerror=()=>{db.close();reject(Error('Lecture interrompue'));};}catch(e){db.close();reject(e);}};
});}
export function validateStructure(b){if(!(b instanceof ArrayBuffer)||b.byteLength<14)throw Error('FIT trop court');const v=new DataView(b),h=v.getUint8(0),end=h+v.getUint32(4,true);if(![12,14].includes(h)||end+2!==b.byteLength||v.getUint32(8,false)!==0x2e464954)throw Error('En-tête, longueur ou signature FIT incompatible');const messages=readFIT(b),sessions=messages.filter(m=>m.global===18);if(sessions.length!==1||sessions[0].fields[5]!==2)throw Error('Une seule séance cycliste requise');return messages;}
export async function preview(files,inventory,{now=Date.now(),progress=()=>{}}={}){
 const known=new Map(inventory.rows.map(r=>[r.id,r])),seen=new Set(),results=[];
 for(const f of files){let out={nom:f.name,statut:'refusé'};try{
 if(!/\.fit$/i.test(f.name))throw Error('Extension .fit requise');if(!Number.isFinite(f.size)||f.size<14||f.size>32*1024*1024)throw Error('Taille hors limite pilote (32 Mio par FIT)');const b=await f.arrayBuffer(),id=await fitHash(b);out.sha256=id;
 if(known.has(id)&&!seen.has(id)){out.statut='doublon base';out.date=known.get(id).report?.date;}
 else if(seen.has(id)){out.statut='doublon sélection';}
 else {validateStructure(b);const report=advanced(b,inventory.profile);const s=report.summary,start=Date.parse(report.date);if(!Number.isFinite(start)||!Number.isFinite(s.seconds)||s.seconds<=0||!Number.isFinite(s.elapsed)||s.elapsed<s.seconds||start+s.elapsed*1000>now+60000)throw Error('Date ou durée incohérente ; activité terminée requise');const row={id,report};const matches=[...known.values()].filter(x=>sameActivity(x,row)||indoorPair(x,row));out={...out,statut:matches.length?'rapprochement à vérifier':'nouveau à vérifier',date:report.date,type:report.activity.type,km:s.km,minutes:s.seconds/60,fc:s.hr??null,cadence:s.cadence??null,rapprochements:matches.length};known.set(id,row);}
 seen.add(id);
 }catch(e){out.motif=String(e.message??e);}results.push(out);progress(results.length);}
 return {version:'H6-G2A',baseAvant:inventory.rows.length,selection:results.length,doublonsBase:results.filter(r=>r.statut==='doublon base').length,doublonsSelection:results.filter(r=>r.statut==='doublon sélection').length,nouveaux:results.filter(r=>r.statut==='nouveau à vérifier').length,rapprochements:results.filter(r=>r.statut==='rapprochement à vérifier').length,refuses:results.filter(r=>r.statut==='refusé').length,ecritures:0,details:results};
}
