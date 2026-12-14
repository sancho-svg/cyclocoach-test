import {missingDistanceKey,recordEvidence,verifyPairs} from './evidence.mjs';
import {runTests as prior} from '../banc-r8b-sources/tests.mjs';
const s={2:1165399200,5:2,6:6,7:20000,8:19000};
const row=(id,kind='road',key='k',evidence='same',records=20)=>({id,kind,key,reviewKey:key??'indoor-null',evidence,records});
export async function runNewTests(){const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 await check('Distance absente admise uniquement en intérieur',()=>!!missingDistanceKey(s,'indoor')&&!missingDistanceKey(s,'road')&&!missingDistanceKey({...s,9:0},'indoor'));
 await check('Durée invalide : aucun candidat',()=>!missingDistanceKey({...s,8:21000},'indoor'));
 await check('Métadonnées et relevés identiques',()=>verifyPairs([row('a')],[row('b')]).fullMetadataAndRecordMatches===1);
 await check('Home-trainer sans distance : relevés exigés',()=>{let r=verifyPairs([row('a','indoor',null)],[row('b','indoor',null)]);return r.indoorMissingDistanceAndRecordMatches===1&&!r.mergeAuthorized});
 await check('Mesure différente : conflit',()=>verifyPairs([row('a')],[row('b','road','k','different')]).conflicts===1);
 await check('Ambiguïté non résolue automatiquement',()=>verifyPairs([row('a')],[row('b'),row('c')]).ambiguous===1);
 await check('Aucune preuve si empreinte de relevés absente',()=>verifyPairs([row('a')],[row('b','road','k',null)]).missingEvidence===1);
 await check('Type différent : conflit',()=>verifyPairs([row('a')],[row('b','indoor')]).conflicts===1);
 await check('Empreinte binaire prioritaire sans double comptage',()=>{let r=verifyPairs([row('a')],[row('a')]);return r.exactBinaryMatches===1&&r.confirmedEvidencePairs===1});
 const rows=[{fields:{253:1,3:130,4:90}},{fields:{253:2,3:131,4:91}}];
 await check('Empreinte identique des relevés, indépendante des champs non retenus',async()=>await recordEvidence(rows)===await recordEvidence(rows.map(x=>({fields:{...x.fields,99:5}}))));
 await check('Modification cadence détectée',async()=>await recordEvidence(rows)!==await recordEvidence([{fields:{...rows[0].fields,4:92}},rows[1]]));
 await check('Horodatage répété refusé',async()=>await recordEvidence([rows[0],rows[0]])===null);
 await check('Diagnostic sans empreinte ni clé',()=>{let t=JSON.stringify(verifyPairs([row('SECRET')],[row('PRIVATE')]));return !t.includes('SECRET')&&!t.includes('PRIVATE')&&!t.includes('same')});
 await check('Un relevé initial vide conservé dans la preuve',async()=>{let x=[{fields:{253:0}},...rows];return typeof await recordEvidence(x)==='string'&&await recordEvidence(x)!==await recordEvidence(rows)});
 await check('Relevé vide ailleurs refusé',async()=>await recordEvidence([...rows,{fields:{253:3}}])===null);
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...await runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
