import {parseGPX,summary,saveGPX,listGPX,clearTestDB} from './h6g3g6c46-gpx.mjs';
import {analyzeRelief} from './h6g3g6c42-relief.mjs';
import {prepareStrategy} from './h6g3g6c43-strategy.mjs';
import {planMap,prepareMap,coverage,loadZones} from './h6g3g6c44-map.mjs';
import {prepare,initial,step,pause,announce,acknowledge,current,deviation,candidateLocal,candidateOnline,startReturn,rejoin,nextManeuver,mapScale} from './h6g3g6c453-nav.mjs';
import {demoFixture,turnsFixture} from './h6g3g6c453-tests.mjs';
const hex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
export async function snapshot(){const entries=await listGPX();return Promise.all(entries.sort((a,b)=>a.id.localeCompare(b.id)).map(async e=>{const bytes=await e.original.arrayBuffer(),digest=hex(await crypto.subtle.digest('SHA-256',bytes));return {id:e.id,digest,valid:digest===e.id,name:e.name,size:bytes.byteLength,parsed:JSON.stringify(e.parsed)};}));}
export async function auditMaps(){const entries=await listGPX(),out=[];for(const e of entries){for(let i=0;i<e.parsed.items.length;i++){try{const plan=planMap(e.parsed.items[i]),r=coverage(plan,await loadZones(plan));out.push(`${e.name} / ${i+1} : ${r.complete}/${r.total} zones ; ${r.empty} sans route ; ${r.invalid} invalides ; ${r.bytes} octets ; ${r.readyForSimulation?'cartes compatibles simulation':'préparation incomplète'} ; aucune validation GPS réelle.`);}catch(e2){out.push(`${e.name} / ${i+1} : ${e2.message}`);}}}return out;}
export async function runChain(){
 const out=[],db='CycloCoach-GPX-C41-test-'+crypto.randomUUID();const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(`${JSON.stringify(a)} != ${JSON.stringify(b)}`);};const ok=x=>{if(!x)throw Error('Assertion');};const close=(a,b,t=.01)=>ok(Math.abs(a-b)<t);const reject=async f=>{let failed=false;try{await f();}catch{failed=true;}ok(failed);};async function t(name,fn){try{await fn();out.push(['Chaîne · '+name,true]);}catch(e){out.push(['Chaîne · '+name,false,String(e)]);}}
 const fixture=demoFixture();const xml='<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1"><trk><name>Audit fictif 10 km</name><trkseg>'+fixture.item.segments[0].map((p,i)=>`<trkpt lat="${p.lat.toFixed(12)}" lon="${p.lon.toFixed(12)}"><ele>${i<=50?100+i*5:350-(i-50)*5}</ele></trkpt>`).join('')+'</trkseg></trk></gpx>';
 const bytes=new TextEncoder().encode(xml),item=parseGPX(bytes).items[0],original=JSON.stringify(item),relief=analyzeRelief(item),strategy=prepareStrategy(relief,{fatigue:2}),plan=planMap(item);const raw=fixture.records[0].raw,records=[];const opts={load:async()=>records.slice(),save:async r=>records.push(r),download:async z=>({zoneId:z.id,bytes:1024,raw}),pause:async()=>{}};
 try{
 await t('XML → stockage temporaire et dédoublonnage',async()=>{const a=await saveGPX(new File([xml],'audit.gpx'),db),b=await saveGPX(new File([xml],'copie.gpx'),db);eq(a.id,b.id);ok(b.duplicate);eq((await listGPX(db)).length,1);close(summary(item).distanceMetres,10000,1);});
 await t('Relief +250 m / −250 m',()=>{close(relief.gainM,250);close(relief.lossM,250);});
 await t('Stratégie provisoire montée et descente',()=>{eq(strategy.segments[0].target,[89,91]);eq(strategy.segments[0].source,'provisoire');eq(strategy.segments.at(-1).target,null);eq(strategy.voiceHR,false);eq(strategy.durationMinutes,null);});
 await t('Consentement obligatoire, zéro appel',async()=>{let calls=0;await reject(()=>prepareMap(plan,{...opts,download:async()=>{calls++;}}));eq(calls,0);});
 await t('Interruption puis reprise des cartes fictives',async()=>{ok(plan.zones.length>=2);let n=0;await reject(()=>prepareMap(plan,{...opts,consent:true,download:async z=>{if(++n===2)throw Error('Panne fictive');return opts.download(z);}}));eq(records.length,1);ok(!coverage(plan,records).readyForSimulation);await prepareMap(plan,{...opts,consent:true});eq(records.length,plan.zones.length);});
 await t('Cartes présentes sans téléchargement',async()=>{let calls=0;const r=await prepareMap(plan,{...opts,consent:true,download:async()=>{calls++;}});eq(calls,0);ok(r.readyForSimulation&&!r.navigationValidated);});
 await t('Refus carte absente et douleur',async()=>{await reject(()=>prepare(item,strategy,1000,[]));await reject(()=>prepare(item,prepareStrategy(relief,{fatigue:2,pain:true}),1000,records));});
 const ctx=prepare(item,strategy,1000,records);let s=initial();
 await t('Départ simulation, cible de montée',()=>{ok(ctx.simulationOnly&&!ctx.navigationValidated);eq(current(ctx,s).target,[89,91]);});
 await t('Écart au départ sans cadence',()=>{s=deviation(ctx,s);eq(s.mode,'off');eq(current(ctx,s).target,null);});
 await t('Réseau interdit sans consentement ou hors ligne',async()=>{let calls=0;const fetcher=()=>{calls++;throw Error('Appel interdit');};await reject(()=>candidateOnline(ctx,s,{consent:false,fetcher}));await reject(()=>candidateOnline(ctx,s,{consent:true,online:false,fetcher}));eq(calls,0);});
 const r=candidateLocal(ctx,s);
 await t('Raccordement local 250 m, même km',()=>{close(r.meters,250,1);eq(r.targetKm,0);});
 await t('Refus raccourci et confirmation prématurée',async()=>{await reject(()=>startReturn(ctx,s,{...r,targetKm:1}));await reject(()=>rejoin(startReturn(ctx,s,r)));});
 await t('Raccordement 60 s sans cadence',()=>{s=startReturn(ctx,s,r);eq(current(ctx,s).target,null);s=step(ctx,s,60);eq(s.mode,'attente-retour');eq(s.activeSec,60);});
 await t('Retour vocal unique sans remise à zéro',()=>{s=rejoin(s);const a=announce(ctx,s);eq(a.kind,'rejoin');s=acknowledge(s,a);eq(announce(ctx,s),null);eq(s.activeSec,60);eq(current(ctx,s).nextHydrationSec,540);});
 await t('Pause 5 min et seuil exact 600 s',()=>{s=step(ctx,s,539);s=pause(s,300);eq(s.activeSec,599);eq(s.pending,0);s=step(ctx,s,1);eq(s.activeSec,600);eq(announce(ctx,s).kind,'water');eq(s.pauseSec,300);});
 await t('Hydratation acquittée, second seuil intact',()=>{s=acknowledge(s,announce(ctx,s));eq(s.pending,0);eq(s.nextHydration,1200);s=step(ctx,s,600);eq(s.pending,1);eq(s.activeSec,1200);s=acknowledge(s,announce(ctx,s));});
 await t('Arrivée, descente sans cadence, temps limité',()=>{s=step(ctx,s,300);eq(current(ctx,s).target,null);for(let n=0;s.mode==='trace'&&n<6;n++)s=step(ctx,s,600);eq(s.mode,'arrivee');eq(current(ctx,s).target,null);close(s.activeSec,2460,.1);});
 await t('Original stocké et données inchangés',async()=>{const a=(await listGPX(db))[0];eq(await a.original.text(),xml);eq(JSON.stringify(item),original);eq(JSON.stringify(a.parsed.items[0]),original);});
 await t('Altitude absente : aucune cible inventée',()=>{const a=analyzeRelief(parseGPX(new TextEncoder().encode(xml.replace(/<ele>.*?<\/ele>/g,''))).items[0]);eq(a.gainM,null);ok(prepareStrategy(a,{fatigue:2}).segments.every(x=>x.target===null));});
 await t('Segments séparés : départ refusé',async()=>{await reject(()=>prepare({...item,segments:[item.segments[0].slice(0,20),item.segments[0].slice(20)]},strategy,1000,records));});
 await t('Virage : affichage conservé après annonce et zoom',()=>{const f=turnsFixture(),c=prepare(f.item,f.strategy,1000,f.records),i=step(c,initial(),90),a=announce(c,i),j=acknowledge(i,a);close(nextManeuver(c,j).distanceM,125,.1);ok(mapScale(nextManeuver(c,j))>mapScale(null));eq(nextManeuver(c,step(c,j,55)),null);});
 }catch(e){out.push(['Chaîne · interruption',false,String(e)]);}finally{await t('Nettoyage de la seule base fictive',()=>clearTestDB(db));}
 return out;
}
