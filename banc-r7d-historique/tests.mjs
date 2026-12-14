import {inspectSelection,diagnostic,lines} from './pilot.mjs';
import {runTests as prior} from '../banc-r7c-sensibilite/tests.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
export async function runNewTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},rejects=async f=>{try{await f();return false}catch{return true}};
 const fake={size:14,name:'PRIVE.fit',arrayBuffer:async()=>new ArrayBuffer(14)};
 const result={schema:'R7C-sensitivity-v1',files:1,excluded:{nonRoad:0,declaredOnly:0},strataObserved:1,candidates:[],optimalCadence:null,gridChangeAuthorized:false,learningEligible:false,persisted:false,limits:'Descriptif'};
 const analyze=async()=>result;
 await check('Sélection valide lue localement',async()=>await inspectSelection([fake],{analyze})===result);
 await check('Sélection vide refusée',()=>rejects(()=>inspectSelection([],{analyze})));
 await check('Plus de 12 fichiers refusés',()=>rejects(()=>inspectSelection(Array(13).fill(fake),{analyze})));
 await check('Fichier trop volumineux refusé',()=>rejects(()=>inspectSelection([{...fake,size:9*1024*1024}],{analyze})));
 await check('Lot supérieur à 32 Mio refusé',()=>rejects(()=>inspectSelection(Array(5).fill({...fake,size:8*1024*1024}),{analyze})));
 await check('Taille lue incohérente refusée',()=>rejects(()=>inspectSelection([{...fake,size:15}],{analyze})));
 await check('Interruption pendant lecture',async()=>{let active=true;return rejects(()=>inspectSelection([{...fake,arrayBuffer:async()=>{active=false;return new ArrayBuffer(14)}}],{active:()=>active,analyze}))});
 await check('Apprentissage interdit',()=>rejects(()=>inspectSelection([fake],{analyze:async()=>({...result,learningEligible:true})})));
 await check('Diagnostic sans nom, empreinte ni valeur sportive',()=>{let d=diagnostic({...result,privateName:'PRIVE.fit',candidates:[{sufficientForDescriptiveDisplay:true,sensitivityEligible:false,speedDeltaKmh:{median:12345}}]});let s=JSON.stringify(d);return d.displayable===1&&!s.includes('PRIVE')&&!s.includes('12345')});
 await check('Aucune comparaison : message explicite',()=>lines(result).includes('0 comparaisons')&&lines(result).includes('Aucune cadence optimale'));
 return checks;
}
export async function runTests(){
 const checks=[...(await prior()).checks,...await runNewTests()];
 try{const files=Array.from({length:4},(_,i)=>{const b=qualifiedFixture({start:1165399200+i*86400,elapsed:360,grade:5.2,edit:p=>({...p,cad:p.i<180?89:92})});return {size:b.byteLength,arrayBuffer:async()=>b.slice(0)}});
 const r=await inspectSelection(files);checks.push({name:'Chaîne de sélection et analyse binaire complète',ok:r.files===4&&diagnostic(r).sensitivityAvailable>0&&lines(r).includes('Grille inchangée')});}catch(e){checks.push({name:'Chaîne de sélection et analyse binaire complète',ok:false,error:String(e)})}
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}
