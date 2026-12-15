import {normalizeMetadata} from './research.mjs';
import {emptyLibrary,validateLibrary,savePage,readTopic,openLibrary,readLibrary,storePage,dropFixture,REAL,PREFIX} from './library.mjs';
const now=Date.parse('2026-12-15T12:00:00Z'),entry={source:'MED',id:'28095074',title:'Fixture only',pubYear:'2017'};
const page=(topic='cadence',rows=[entry])=>({...normalizeMetadata({hitCount:rows.length,resultList:{result:rows}},2026),topic,personalDataIncludedInQuery:false});
const cmd=(p=page(),rev=0,at=now)=>({page:p,expectedRevision:rev,fetchedAt:at,explicit:true});
const add=(l=emptyLibrary(),c=cmd())=>savePage(l,c,now);
const rejects=async f=>{try{await f();return false}catch{return true}};
export async function runLibraryTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 await check('R11B : bibliothèque vide distincte d’une recherche sans résultat',()=>readTopic(emptyLibrary(),'cadence',now).status==='not-saved');
 await check('R11B : conservation explicite et sans mutation',()=>{let l=emptyLibrary(),c=cmd(),r=add(l,c);c.page.records[0].title='Changed';return l.pages.length===0&&r.pages[0].page.records[0].title==='Fixture only'});
 await check('R11B : aucune validation scientifique induite',()=>{let r=readTopic(add(),'cadence',now);return !r.scientificReviewCompleted&&!r.activePrescription&&r.records[0].verification==='unreviewed-metadata'});
 await check('R11B : confirmation et révision nécessaires',async()=>await rejects(()=>add(emptyLibrary(),{...cmd(),explicit:false}))&&await rejects(()=>add(add(),cmd())));
 await check('R11B : répétition exacte idempotente',()=>{let l=add();return add(l,cmd(page(),1))===l});
 await check('R11B : contenu différent à date identique refusé',()=>rejects(()=>add(add(),cmd(page('cadence',[{...entry,title:'Different'}]),1))));
 await check('R11B : date future ou ancienne refusée',async()=>await rejects(()=>add(emptyLibrary(),cmd(page(),0,now+1)))&&await rejects(()=>add(add(),cmd(page(),1,now-1))));
 await check('R11B : deux thèmes distincts',()=>add(add(),cmd(page('load'),1)).pages.length===2);
 await check('R11B : mise à jour vide ne détruit pas les anciennes références',()=>{let l=add(emptyLibrary(),cmd(page(),0,now-1000));return rejects(()=>add(l,cmd(page('cadence',[]),1)))});
 await check('R11B : recherche réellement vide conservable sur base vierge',()=>readTopic(add(emptyLibrary(),cmd(page('cadence',[]))),'cadence',now).records.length===0);
 await check('R11B : ancienneté descriptive de 30 jours',()=>readTopic(add(),'cadence',now+30*86400000).status==='refresh-suggested');
 await check('R11B : réponse privée ou prescription falsifiée refusée',async()=>await rejects(()=>add(emptyLibrary(),cmd({...page(),personalDataIncludedInQuery:true})))&&await rejects(()=>add(emptyLibrary(),cmd({...page(),activePrescription:true}))));
 await check('R11B : référence promue artificiellement refusée',()=>{let p=page();p.records[0].verification='approved';return rejects(()=>add(emptyLibrary(),cmd(p)))});
 await check('R11B : URL externe arbitraire refusée',()=>{let p=page();p.records[0].url='https://example.com';return rejects(()=>add(emptyLibrary(),cmd(p)))});
 await check('R11B : doublon et thème inconnu refusés',async()=>{let l=add();return await rejects(()=>validateLibrary({...l,revision:2,pages:[...l.pages,...l.pages]},now))&&await rejects(()=>readTopic(l,'toString',now))});
 await check('R11B : mise à jour récente remplace uniquement son thème',()=>{let l=add(emptyLibrary(),cmd(page(),0,now-1000));l=add(l,cmd(page('load'),1));let r=add(l,cmd(page('cadence',[{...entry,title:'New fixture'}]),2));return r.pages.length===2&&readTopic(r,'cadence',now).records[0].title==='New fixture'&&readTopic(r,'load',now).records[0].title==='Fixture only'});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export async function runLibraryStorageTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},name=PREFIX+crypto.randomUUID(),opt={now:()=>now};let db;
 try{db=await openLibrary(name);
 await check('R11B IDB : base vierge',async()=>(await readLibrary(db,now)).revision===0);
 await check('R11B IDB : interruption sans écriture',async()=>await rejects(()=>storePage(db,cmd(),{...opt,active:()=>false}))&&(await readLibrary(db,now)).revision===0);
 await check('R11B IDB : concurrence contrôlée',async()=>{let r=await Promise.allSettled([storePage(db,cmd(),opt),storePage(db,cmd(page('load')),opt)]);return r.filter(x=>x.status==='fulfilled').length===1&&(await readLibrary(db,now)).revision===1});
 await check('R11B IDB : réouverture et lecture exacte',async()=>{let l=await readLibrary(db,now);db.close();db=await openLibrary(name);return JSON.stringify(await readLibrary(db,now))===JSON.stringify(l)});
 await check('R11B IDB : suppression réelle interdite',()=>rejects(()=>dropFixture(REAL)));
 }finally{db?.close();await dropFixture(name)}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
