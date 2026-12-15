import {snapshot,reconcileProof} from './delta.mjs';
function runNewTests(){
 const base='2026-12-15',src=['a'.repeat(64),'b'.repeat(64),'c'.repeat(64)],next=[...src.slice(0,2),'d'.repeat(64)];
 const act=(date,id,h=12,elapsed=3600000)=>({kind:'road',primary:{source:'coros',id:id.repeat(64)},alternate:null,proof:'coros-only',reviewKey:JSON.stringify([(Date.parse(date+'T00:00:00Z')-631065600000)/1000+h*3600,elapsed,elapsed,1000,2,0,'road'])});
 const cat=(activities=[],source=src)=>({source,manifest:{schema:'R8F-private-manifest-v1',activities}});
 const old=snapshot(cat([act('2026-12-12','1')]),base);
 const ledger={schema:'R10F-calendar-ledger-v1',revision:1,records:['2026-12-11','2026-12-12','2026-12-13'].map(date=>({date,source:src,confirmedAsOf:base,attestation:'all-training-recorded-in-utc-days'}))};
 const cur=(a=[],s=next,date=base)=>snapshot(cat(a,s),date),get=(a,l=ledger)=>reconcileProof(l,old,a),checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 check('Nouvelle activité aujourd’hui : anciennes confirmations conservées',()=>get(cur([act('2026-12-12','1'),act(base,'2')])).validDays===3);
 check('Import rétroactif : seule la journée concernée est remise en réserve',()=>{let r=get(cur([act('2026-12-12','1'),act('2026-12-11','2')]));return r.validDays===2&&r.stale[0]==='2026-12-11'});
 check('Ajout le même jour : confirmation de cette journée invalidée',()=>get(cur([act('2026-12-12','1'),act('2026-12-12','2',15)])).stale[0]==='2026-12-12');
 check('Suppression détectée',()=>get(cur()).stale[0]==='2026-12-12');
 check('Substitution de FIT même durée : détection',()=>get(cur([act('2026-12-12','2')])).stale[0]==='2026-12-12');
 check('Séance traversant minuit : deux journées concernées',()=>{let r=get(cur([act('2026-12-12','1'),act('2026-12-11','2',23,7200000)]));return r.staleDays===2&&r.validDays===1});
 check('Fin exactement à minuit : pas de deuxième journée',()=>get(cur([act('2026-12-12','1'),act('2026-12-11','2',23)])).staleDays===1);
 check('Nouvelle archive initiale : aucune réutilisation',()=>get(cur([act('2026-12-12','1')],['e'.repeat(64),...next.slice(1)])).validDays===0);
 check('Référence de confirmation non liée à l’ancien catalogue refusée',()=>{let l=JSON.parse(JSON.stringify(ledger));l.records[0].source=next;return get(cur([act('2026-12-12','1')]),l).staleDays===1});
 check('Ordre des fichiers sans influence',()=>{const a=act('2026-12-12','1'),b=act('2026-12-12','2',15);return JSON.stringify(cur([a,b]).days)===JSON.stringify(cur([b,a]).days)});
 check('Doublon primaire refusé',()=>reject(()=>cur([act('2026-12-12','1'),act('2026-12-13','1')])));
 check('Date future refusée',()=>reject(()=>cur([act('2026-12-16','2')])));
 check('Jour de consultation suivant : confirmations inchangées conservées',()=>get(cur([act('2026-12-12','1')],next,'2026-12-16')).validDays===3);
 check('Retour en arrière refusé',()=>reject(()=>get(cur([],next,'2026-12-14'))));
 check('Preuve R10E rattachée au nouveau catalogue',()=>{let r=get(cur([act('2026-12-12','1')]));return r.proof.source[2]===next[2]&&r.proof.ranges.length===3});
 check('Aucune écriture ni modification des sources',()=>{const s=JSON.stringify([ledger,old]),r=get(cur([act('2026-12-12','1')]));return s===JSON.stringify([ledger,old])&&!r.persisted&&!r.activationAuthorized});
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}
export {runNewTests};
