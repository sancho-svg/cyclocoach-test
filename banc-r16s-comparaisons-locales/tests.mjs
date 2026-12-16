import {createPairs,collect,finishPairs} from '../banc-r8j-comparaisons/pairs.mjs';
import {summarizePairs,publicSummary,inspectLocalComparisons} from './comparisons.mjs';
const a={slope:'5–6 %',cadence:'85–89',seconds:60,blocks:3,speedKmh:18,vam:900,heart:150,heartSeconds:60,gradeCell:5,hrCell:150},b={...a,cadence:'90–94',speedKmh:19,vam:950};
function make(n=4){
 const p=createPairs();
 for(let i=1;i<=n;i++){const day='2026-01-0'+i;for(const m of ['strict','provisional-interior','conditional-candidate']){collect(p.coarse,[a,b],m,day);collect(p.fine,[a,b],m,day,true)}}
 return finishPairs(p);
}
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const run=(r=make())=>summarizePairs(r.sports,r.summary);
 await test('comparaison vitesse et VAM issue du moteur existant',()=>{const r=run().cohorts.coarse.strict.observations[0];return r.speedDelta===1&&r.vamDelta===50&&r.days===4});
 await test('trois modes temporels séparés sans fusion',()=>Object.values(run().cohorts.coarse).every(r=>r.observations.length===1));
 await test('cellules fines et générales distinctes',()=>{const r=run();return r.cohorts.fine.strict.observations[0].gradeCell===5&&r.cohorts.coarse.strict.observations[0].gradeCell===null});
 await test('moins de trois dates : aucune observation publiée',()=>Object.values(run(make(2)).cohorts.coarse).every(r=>r.observations.length===0));
 await test('absence de données explicite',()=>run(make(0)).cohorts.coarse.strict.observations.length===0);
 await test('compte incohérent refusé',()=>{const r=make();r.summary.coarse.strict.displayable=2;return reject(()=>run(r))});
 await test('doublon refusé',()=>{const r=make();r.sports.coarse.push({...r.sports.coarse[0]});r.summary.coarse.strict.candidates++;r.summary.coarse.strict.displayable++;return reject(()=>run(r))});
 await test('mode inconnu refusé',()=>{const r=make();r.sports.coarse.push({...r.sports.coarse[0],mode:'invented'});return reject(()=>run(r))});
 await test('valeur non qualifiée refusée',()=>{const r=make(2);r.sports.coarse[0].speedDelta=1;return reject(()=>run(r))});
 await test('aucune modification de grille ou estimation de cadence optimale',()=>{const r=run();return !r.gridChangeAuthorized&&!r.optimalCadenceDetermined&&!r.standardizedReferencesQualified&&!r.activePrescription});
 await test('diagnostic sans valeurs sportives ni dates',()=>{const s=JSON.stringify(publicSummary(run()));return !s.includes('speedDelta')&&!s.includes('vamDelta')&&!s.includes('85–89')&&!s.includes('2026')});
 await test('lecture réelle sans action explicite refusée',()=>reject(()=>inspectLocalComparisons({explicit:false})));
 const raw=qualifiedFixture({start:1165399200,elapsed:360,grade:5.2,edit:r=>({...r,cad:r.i<180?89:92})}),id=await hash(raw);
 const files=Array.from({length:3},(_,i)=>new Blob([qualifiedFixture({start:1165399200+(i+1)*86400,elapsed:360,grade:5.2,edit:r=>({...r,cad:r.i<180?89:92})})]));
 const bundle=await prepareBundle(new Blob([JSON.stringify({format:'CycloCoach',version:1,settings:[{id:'profile',value:{rest:60,max:180,threshold:150}}],rides:[{id,fit:hex(raw)}]})]),new Blob([stored('test.fit',raw)]));
 const catalog=await buildCatalog(bundle,files),collection={catalog,head:{catalog:catalog.source}},history=await inspectCollection(bundle,files),now=Date.parse('2027-01-01T12:00:00Z');
 await test('lecture native de quatre FIT primaires, observations répétées',()=>{const r=fromVerifiedHistory(history,collection,now);return r.activities===4&&r.archiveIntegrityVerified&&r.cohorts.coarse.strict.observations.some(x=>x.days===4)});
 await test('source de collection divergente refusée',()=>reject(()=>fromVerifiedHistory(history,{...collection,head:{catalog:[]}},now)));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}


import {prepareBundle} from '../banc-r8f2-stockage/sources.mjs';
import {seal,hash} from '../banc-r8f2-stockage/storage.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {referenceFixture} from '../banc-r14i-archives-reference/fixture.mjs';
function stored(name,raw){
 const n=new TextEncoder().encode(name),b=new Uint8Array(raw),l=30+n.length+b.length,c=46+n.length,out=new Uint8Array(l+c+22),v=new DataView(out.buffer),u16=(p,x)=>v.setUint16(p,x,true),u32=(p,x)=>v.setUint32(p,x,true),crc=crc32(b);
 u32(0,0x04034b50);u16(4,20);u32(14,crc);u32(18,b.length);u32(22,b.length);u16(26,n.length);out.set(n,30);out.set(b,30+n.length);
 u32(l,0x02014b50);u16(l+4,20);u16(l+6,20);u32(l+16,crc);u32(l+20,b.length);u32(l+24,b.length);u16(l+28,n.length);out.set(n,l+46);u32(l+c,0x06054b50);u16(l+c+8,1);u16(l+c+10,1);u32(l+c+12,c);u32(l+c+16,l);return out.buffer;
}
const hex=x=>Array.from(new Uint8Array(x),n=>n.toString(16).padStart(2,'0')).join('');

import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {inspectCollection} from '../banc-r10l-timer-audit/reader.mjs';
import {fromVerifiedHistory} from './comparisons.mjs';
