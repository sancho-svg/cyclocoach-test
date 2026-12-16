import {shortlist,selectGhost,publicSummary} from './selection.mjs';
import {roadFixture} from '../banc-r14j-preuves-environnements/road-fixture.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
const E=631065600000,now=Date.parse('2027-01-01T12:00:00Z'),start=1165399200,limits={durationMinutes:[4,8],distanceKm:[1,3],ascentM:[0,100],ageDays:[1,100]};
async function item(opts={},kind='road'){const raw=roadFixture({start,elapsed:360,grade:0,...opts}),id=await hash(raw),t=opts.start??start,e=opts.elapsed??360,dx=opts.dx??6;return {raw,id,entry:{kind,primary:{id,source:'coros'},reviewKey:JSON.stringify([t,e*1000,(opts.timer??e)*1000,e*dx*100,2,opts.sub??7,kind])}}}
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const a=await item(),b=await item({start:start+86400,elapsed:300}),c=await item({start:start+172800,elapsed:360,grade:10}),d=await item({start:start+259200,elapsed:360,sub:6},'indoor');
 const items=[a,b,c,d],catalog={source:['a','b','c'].map(x=>x.repeat(64)),manifest:{schema:'R8F-private-manifest-v1',activities:items.map(x=>x.entry)}},args={mode:'simulation',catalog,limits,now,resolveOriginal:async id=>items.find(x=>x.id===id)?.raw??null};
 await test('sélection selon durée et relief, pas record',async()=>{const r=await selectGhost(args);return r.candidate.id===a.id&&r.candidate.ascentM===0&&r.rejected['ascent-outside-envelope']===1});
 await test('exclusion intérieur',()=>shortlist(args).candidates.every(x=>x.id!==d.id));
 await test('référence déjà utilisée exclue',async()=>{const r=await selectGhost({...args,used:[a.id]});return r.candidate.id===b.id});
 await test('distance incompatible exclue',async()=>!(await selectGhost({...args,limits:{...limits,distanceKm:[20,30]}})).candidate);
 await test('âge incompatible exclu',()=>shortlist({...args,limits:{...limits,ageDays:[1,2]}}).matchingMetadata===0);
 await test('original absent signalé',async()=>{const r=await selectGhost({...args,resolveOriginal:async()=>null});return r.status==='no-qualified-candidate'&&r.rejected['original-unavailable']===3});
 await test('original différent : arrêt intégrité',()=>reject(()=>selectGhost({...args,resolveOriginal:async()=>d.raw})));
 await test('métadonnées altérées refusées',async()=>{const cat=structuredClone(catalog);cat.manifest.activities=cat.manifest.activities.slice(0,1);const k=JSON.parse(a.entry.reviewKey);k[3]+=100;cat.manifest.activities[0].reviewKey=JSON.stringify(k);return reject(()=>selectGhost({...args,catalog:cat}))});
 await test('doublon de primaire refusé',()=>reject(()=>selectGhost({...args,catalog:{...catalog,manifest:{...catalog.manifest,activities:[a.entry,a.entry]}}})));
 await test('annulation de la lecture',async()=>{let active=true;return reject(()=>selectGhost({...args,active:()=>active,resolveOriginal:async()=>{active=false;return a.raw}}))});
 await test('diagnostic sans trace ni identité',async()=>{const r=await selectGhost(args),s=JSON.stringify(publicSummary(r));return !s.includes(a.id)&&!s.includes('2026')&&!['lat','lon','points','trace','activityId','candidate','date','source'].some(k=>s.includes(JSON.stringify(k)+':'))&&!r.activePrescription&&!r.routeFeasibilityVerified});
 await test('mode réel refusé',()=>reject(()=>selectGhost({...args,mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
