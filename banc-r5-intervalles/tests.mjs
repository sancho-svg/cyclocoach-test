import {chooseWindows,inspectIntervals,diagnostic} from './intervals.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
const ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)},fit=o=>new Uint8Array(qualifiedFixture(o));
const gate=(windows,timer,elapsed=100000)=>chooseWindows([{global:18,fields:{2:1000,7:elapsed,8:timer}},...windows.flatMap(([a,b])=>[{global:21,fields:{0:0,1:0,253:1000+a}},{global:21,fields:{0:0,1:4,253:1000+b}}])]);
async function rejects(f){let no=false;try{await f()}catch{no=true}ok(no,'Refus attendu')}
export async function runTests(){const checks=[];const test=async(name,f)=>{try{await f();checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 await test('Chronomètre exact : mode strict inchangé',async()=>{const v=await inspectIntervals(fit({}));ok(v.mode==='strict'&&v.strictTimerVerified&&v.observed.seconds===100&&v.observed.heart.mean===130)});
 await test('Cinq fenêtres et écart fractionnaire compatible',()=>{const w=gate([[0,15],[20,35],[40,55],[60,75],[80,95]],78500);ok(w.mode==='provisional-interior'&&!w.strict&&w.windows.length===5&&w.windows[0][0]===1002&&w.windows[4][1]===1093)});
 await test('Écart supérieur à la borne par fenêtre refusé',()=>ok(gate([[0,90]],92500).mode==='declared-only'));
 await test('Plafond absolu de cinq secondes',()=>ok(gate(Array.from({length:6},(_,i)=>[i*15,i*15+10]),65500).mode==='declared-only'));
 await test('Durée entière divergente : pas de dérogation',()=>ok(gate([[0,40],[60,100]],81000).mode==='declared-only'));
 await test('Fenêtres trop courtes écartées',()=>ok(gate([[0,3]],3500).reason==='no-interior-window'));
 await test('Absence et ordre incorrect des événements refusés',()=>{ok(gate([],500).mode==='declared-only');ok(gate([[20,30],[10,15]],15500).mode==='declared-only')});
 await test('Mode provisoire : bords et pauses exclus',async()=>{const v=await inspectIntervals(fit({timer:80.5,windows:[[0,40],[60,100]],edit:p=>({...p,hr:(p.i>=2&&p.i<=38)||(p.i>=62&&p.i<=98)?130:200})}));ok(v.mode==='provisional-interior'&&!v.strictTimerVerified&&v.observed.seconds===72&&v.observed.heart.mean===130&&v.marginSeconds===2)});
 await test('Doublons et lacunes non interpolés',async()=>{const v=await inspectIntervals(fit({timer:99.5,edit:p=>p.i===50?null:p.i===70?{...p,t:p.t-1}:p}));ok(v.mode==='provisional-interior'&&v.observed.seconds===91)});
 await test('Capteurs absents : aucune moyenne inventée',async()=>{const v=await inspectIntervals(fit({timer:99.5,edit:p=>({...p,hr:null,cad:null})}));ok(v.observed.heart.mean===null&&v.observed.cadence.mean===null&&v.observed.speed.mean===21.6)});
 await test('Aucune activation, résultat technique sans valeurs personnelles',async()=>{const v=await inspectIntervals(fit({timer:99.5})),d=diagnostic(v);ok(!v.persisted&&!v.associationAuthorized&&!v.phaseAttributionAuthorized&&!v.learningEligible&&v.officialScore===null&&Object.keys(d).sort().join(',')==='associationAuthorized,crcVerified,learningEligible,marginSeconds,mode,observationsAvailable,ok,persisted,phaseAttributionAuthorized,reason,strictTimerVerified')});
 await test('Interruption, CRC invalide et original intact',async()=>{const b=fit({}),c=b.slice();await inspectIntervals(b);ok(b.every((x,i)=>x===c[i]));await rejects(()=>inspectIntervals(b,{active:()=>false}));b[b.length-3]^=1;await rejects(()=>inspectIntervals(b))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
