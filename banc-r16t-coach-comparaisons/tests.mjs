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
