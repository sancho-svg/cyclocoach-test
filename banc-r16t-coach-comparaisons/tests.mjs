import {createPairs,collect,finishPairs} from '../banc-r8j-comparaisons/pairs.mjs';
import {summarizePairs} from '../banc-r16s-comparaisons-locales/comparisons.mjs';
import {comparisonView,diagnostic} from './comparisons-view.mjs';
const a={slope:'5–6 %',cadence:'85–89',seconds:60,blocks:3,speedKmh:18,vam:900,heart:150,heartSeconds:60,gradeCell:5,hrCell:150},b={...a,cadence:'90–94',speedKmh:19,vam:950};
function make(n=4){const p=createPairs();for(let i=1;i<=n;i++){const d='2026-01-0'+i;for(const m of ['strict','provisional-interior','conditional-candidate']){collect(p.coarse,[a,b],m,d);collect(p.fine,[a,b],m,d,true);collect(p.coarse,[{...a,slope:'0 %',vam:null},{...b,slope:'0 %',vam:null}],m,d)}}const r=finishPairs(p);return summarizePairs(r.sports,r.summary)}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 test('pente et cadence, écarts signés et unités séparées',()=>{const r=comparisonView(make()).entries[0];return r.cadence==='85–89 → 90–94 tr/min'&&r.speed==='+1,00'&&r.vam==='+50'&&r.days===4});
 test('plat sans VAM ni ratio',()=>{const r=comparisonView(make(),{slope:'0 %'}).entries[0];return r.vam==='—'&&r.ratio==='—'&&r.vamSensitivity==='Non applicable'});
 test('données insuffisantes explicites',()=>comparisonView(make(2)).empty);
 test('pente sans observation ne reçoit aucune valeur',()=>comparisonView(make(),{slope:'11 % et +'}).empty);
 test('modes séparés',()=>comparisonView(make(),{mode:'conditional-candidate'}).modeLabel.includes('expérimental'));
 test('cellules fines visibles',()=>comparisonView(make(),{resolution:'fine'}).entries[0].cell.includes('150'));
 test('sensibilité insuffisante avant quatrième date',()=>comparisonView(make(3)).entries[0].speedSensitivity==='Sensibilité non établie');
 test('aucun classement ou changement de grille',()=>{const r=comparisonView(make());return !r.gridChangeAuthorized&&!r.optimalCadenceDetermined&&!r.activePrescription});
 test('filtres inconnus refusés',()=>reject(()=>comparisonView(make(),{mode:'all'})));
 test('export sans valeurs personnelles',()=>{const s=JSON.stringify(diagnostic(make()));return !s.includes('85–89')&&!s.includes('speedDelta')&&!s.includes('2026')});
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

export async function seedBrowserFixture(){
 if(globalThis.location?.hostname!=='127.0.0.1')throw Error('loopback-fixture-only');
 const {openDB:openArchive,addCandidate}=await import('../banc-r8f2-stockage/storage.mjs');
 const {openDB:openCollection,append}=await import('../banc-r9k-storage/store.mjs');
 const raw=qualifiedFixture({start:1165399200,elapsed:360,grade:5.2,edit:r=>({...r,cad:r.i<180?89:92})}),id=await hash(raw);
 const files=Array.from({length:3},(_,i)=>new Blob([qualifiedFixture({start:1165399200+(i+1)*86400,elapsed:360,grade:5.2,edit:r=>({...r,cad:r.i<180?89:92})})]));
 const bundle=await prepareBundle(new Blob([JSON.stringify({format:'CycloCoach',version:1,settings:[{id:'profile',value:{rest:60,max:180,threshold:150}}],rides:[{id,fit:hex(raw)}]})]),new Blob([stored('test.fit',raw)]));
 const a=await openArchive();try{await addCandidate(a,bundle)}finally{a.close()}
 const b=await openCollection(undefined,{create:true});try{await append(b,bundle,files)}finally{b.close()}
}
