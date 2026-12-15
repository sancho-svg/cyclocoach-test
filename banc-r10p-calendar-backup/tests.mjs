import {canonicalLedger,classifyBackup,encodeBackup,decodeBackup} from './backup.mjs';
import {PREFIX,openLedger,readLedger,writeLedger,dropFixture,dayInventory} from '../banc-r10o-local-confirmations/ledger.mjs';
function runPureTests(){
 const base=['a'.repeat(64),'b'.repeat(64)],s={zone:'Europe/Paris',asOf:'2026-12-15',source:[...base,'c'.repeat(64)],days:{'2026-12-13':[],'2026-12-14':['x'],'2026-12-15':[]}};
 const l={schema:'R10O-local-ledger-v1',zone:'Europe/Paris',revision:1,records:[{date:'2026-12-13',confirmedAsOf:s.asOf,base,tokens:[],attestation:'all-cycling-sessions-recorded-in-local-days'},{date:'2026-12-14',confirmedAsOf:s.asOf,base,tokens:['x'],attestation:'all-cycling-sessions-recorded-in-local-days'}]};
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 check('Journal complet conservé dans la sauvegarde',()=>JSON.stringify(JSON.parse(canonicalLedger(l)))===canonicalLedger(l));
 check('Ordre des propriétés indépendant',()=>canonicalLedger({records:l.records,revision:1,zone:l.zone,schema:l.schema})===canonicalLedger(l));
 check('Champs inconnus refusés',()=>reject(()=>canonicalLedger({...l,secret:'x'}))&&reject(()=>canonicalLedger({...l,records:[{...l.records[0],secret:'x'}]})));
 check('Journal invalide ou dupliqué refusé',()=>reject(()=>canonicalLedger({...l,records:[l.records[0],l.records[0]]})));
 check('Journal vide admissible',()=>JSON.parse(canonicalLedger({...l,records:[],revision:0})).records.length===0);
 check('Comparaison exacte des confirmations',()=>{let r=classifyBackup(l,l,s);return r.sameContent&&r.validDays===2&&r.savedRecords===2});
 check('Sauvegarde ancienne distinguée du journal actuel',()=>!classifyBackup(l,{...l,revision:2,records:l.records.slice(0,1)},s).sameContent);
 check('Import rétroactif signalé sans réactivation',()=>{let r=classifyBackup(l,l,{...s,days:{...s.days,'2026-12-13':['new']}});return r.validDays===1&&r.staleDays===1&&!r.restoreAuthorized});
 check('Archive de base différente : confirmations non réutilisables',()=>classifyBackup(l,l,{...s,source:['d'.repeat(64),...s.source.slice(1)]}).staleDays===2);
 check('Aucune écriture ni modification des sources',()=>{let before=JSON.stringify([l,s]),r=classifyBackup(l,l,s);return before===JSON.stringify([l,s])&&!r.historyModified&&!r.restoreAuthorized});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export async function runNewTests(){
 const checks=runPureTests().checks,check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const name=PREFIX+'backup-'+crypto.randomUUID(),source=['a'.repeat(64),'b'.repeat(64),'c'.repeat(64)],asOf='2026-12-15',s=dayInventory({source,manifest:{schema:'R8F-private-manifest-v1',activities:[]}},Date.parse(asOf+'T12:00:00Z')),cmd={expectedRevision:0,attestation:'all-cycling-sessions-recorded-in-local-days',asOf,source,dates:['2026-12-12','2026-12-13']};let db,l,encoded;
 try{
 await check('Sauvegarde issue du journal fictif après transaction',async()=>{db=await openLedger(name);await writeLedger(db,s,cmd);l=await readLedger(db);encoded=await encodeBackup(l);return l.records.length===2&&encoded.length>0});
 await check('Relecture et empreinte SHA-256 vérifiées',async()=>canonicalLedger(await decodeBackup(encoded))===canonicalLedger(l));
 await check('Contenu modifié refusé',async()=>{const x=JSON.parse(encoded);x.payload=x.payload.replace('2026-12-12','2026-12-11');return reject(()=>decodeBackup(JSON.stringify(x)))});
 await check('Empreinte modifiée et format inconnu refusés',async()=>{const x=JSON.parse(encoded);return await reject(()=>decodeBackup(JSON.stringify({...x,sha256:'0'.repeat(64)})))&&await reject(()=>decodeBackup(JSON.stringify({...x,schema:'other'})))});
 await check('Sauvegarde tronquée refusée',()=>reject(()=>decodeBackup(encoded.slice(0,-10))));
 await check('Réouverture de la base et lecture indépendante',async()=>{db.close();db=await openLedger(name);const cur=await readLedger(db),r=classifyBackup(await decodeBackup(encoded),cur,s);return r.sameContent&&r.validDays===2&&!r.restoreAuthorized});
 }finally{db?.close();await check('Nettoyage uniquement fictif',async()=>{await dropFixture(name);return true})}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}