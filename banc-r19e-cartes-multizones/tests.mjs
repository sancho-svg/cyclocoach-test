import assert from 'node:assert/strict';
import {test} from 'node:test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {qualify,PROFILE} from './policy.mjs';
import {Catalog,SCHEMA,sealPack,verifyPack,segmentCovered,reachable} from './package.mjs';
const N=(id,lat,lon,tags={})=>({type:'node',id,lat,lon,tags});
const W=(id,nodes,tags={highway:'residential',surface:'asphalt'})=>({type:'way',id,nodes,tags});
const R=(id,members,tags={type:'restriction',restriction:'no_left_turn'})=>({type:'relation',id,members,tags});
const body=(id,bbox,elements,elevations=[],extra={})=>({schema:SCHEMA,profile:PROFILE,id,dataset:'fixture-national',snapshot:'2026-12-01T00:00:00Z',source:'Fictitious synthetic map',bbox,elements,elevations,...extra});
const aBox=[46,-1,47,0],bBox=[46,0,47,1],n1=N(1,46.5,-.5),n2=N(2,46.5,0),n3=N(3,46.5,.5);
const a=()=>body('zone-a',aBox,[n1,n2,W(101,[1,2])],[[1,10],[2,20]]);
const b=()=>body('zone-b',bBox,[n2,n3,W(102,[2,3],{highway:'residential',surface:'concrete'})],[[2,20],[3,40]]);
const cat=()=>new Catalog();
const install=async(c,body,options)=>c.install(await sealPack(body),options);
const two=async()=>{const c=cat();await install(c,a());await install(c,b());return c;};
test('Parité Python R19D / JavaScript sur matrice de revêtements et restrictions',()=>{
 const rows=JSON.parse(execFileSync('python3',[fileURLToPath(new URL('./parity.py',import.meta.url))],{maxBuffer:10*1024*1024}).toString());
 for(const row of rows)assert.deepEqual(qualify(row.tags,{officialCyclewayConfirmed:row.official}),row.expected,JSON.stringify(row));
 assert.ok(rows.length>1500);console.log('PARITY_CASES='+rows.length);
});
test('Mêmes deux paquets, passage A vers B et retour par identité exacte du nœud',async()=>{
 const c=await two(),l=await c.acquire(['zone-a','zone-b']);
 assert.equal(l.graph.edges.length,4);assert.ok(reachable(l.graph,1,3));assert.ok(reachable(l.graph,3,1));
 assert.equal(l.graph.edges.find(e=>e.from===2&&e.to===3).elevationGain,20);assert.equal(l.graph.routingAuthorized,false);l.release();
});
test('Un seul paquet ne donne pas accès à la zone absente',async()=>{const c=await two(),l=await c.acquire(['zone-a']);assert.equal(reachable(l.graph,1,3),false);l.release();});
test('Traversée d’une frontière par un segment unique, extrait halo identique dédoublonné',async()=>{
 const c=cat(),w=W(200,[1,3]);await install(c,body('zone-a',aBox,[n1,n3,w]));await install(c,body('zone-b',bBox,[n1,n3,w]));
 const l=await c.acquire(['zone-a','zone-b']);assert.equal(l.graph.edges.length,2);assert.ok(reachable(l.graph,1,3));l.release();
});
test('Un halo ne suffit pas à autoriser un segment hors emprise',async()=>{
 const c=cat();await install(c,body('zone-a',aBox,[n1,n3,W(200,[1,3])]));const l=await c.acquire(['zone-a']);assert.equal(l.graph.edges.length,0);assert.equal(l.graph.rejected['zone-gap'],1);l.release();
});
test('Deux extrémités couvertes ne suffisent pas si trou entre emprises',()=>{
 assert.equal(segmentCovered({lat:46.5,lon:-.5},{lat:46.5,lon:.5},[[46,-1,47,-.1],[46,.1,47,1]]),false);
 assert.equal(segmentCovered({lat:46.5,lon:-.5},{lat:46.5,lon:.5},[aBox,bBox]),true);
});
test('Ne pas joindre deux identités distinctes au même point',async()=>{
 const c=cat();await install(c,a());await install(c,body('zone-b',bBox,[N(9,46.5,0),n3,W(102,[9,3])]));
 const l=await c.acquire(['zone-a','zone-b']);assert.equal(reachable(l.graph,1,3),false);l.release();
});
test('Données contradictoires pour le même nœud : échec, leases libérées',async()=>{
 const c=cat();await install(c,a());const m=await install(c,body('zone-b',bBox,[N(2,46.51,0),n3,W(102,[2,3])]));
 await assert.rejects(c.acquire(['zone-a','zone-b']),/same-id-conflicting-data/);c.remove('zone-b',{expectedSha:m.sha256});assert.equal(c.list().length,1);
});
test('Voie identique mais tags contradictoires : échec',async()=>{
 const c=cat();await install(c,body('zone-a',aBox,[n1,n2,W(101,[1,2])]));await install(c,body('zone-b',bBox,[n1,n2,W(101,[1,2],{highway:'residential',surface:'gravel'})]));
 await assert.rejects(c.acquire(['zone-a','zone-b']),/same-id-conflicting-data/);
});
test('Altitudes contradictoires entre paquets : échec',async()=>{
 const c=cat();await install(c,a());await install(c,body('zone-b',bBox,[n2,n3,W(102,[2,3])],[[2,21]]));
 await assert.rejects(c.acquire(['zone-a','zone-b']),/same-id-conflicting-data/);
});
test('Deux millésimes non compatibles ne sont pas joints',async()=>{
 const c=cat();await install(c,a());await install(c,{...b(),snapshot:'2026-12-02T00:00:00Z'});
 await assert.rejects(c.acquire(['zone-a','zone-b']),/incompatible-source-snapshots/);
});
test('Restriction relationnelle provenant du paquet voisin appliquée à A',async()=>{
 const c=cat();await install(c,a());await install(c,body('zone-b',bBox,[n2,n3,W(102,[2,3]),R(1000,[{type:'way',ref:101,role:'from'},{type:'node',ref:2,role:'via'},{type:'way',ref:102,role:'to'}])]));
 const l=await c.acquire(['zone-a','zone-b']);assert.equal(l.graph.edges.length,0);l.release();
});
test('Restriction imbriquée inconnue bloque la fusion',async()=>{
 const c=cat();await install(c,body('zone-a',aBox,[n1,n2,W(101,[1,2]),R(1000,[{type:'relation',ref:999,role:'via'}])]));
 await assert.rejects(c.acquire(['zone-a']),/nested-restriction-unresolved/);
});
test('Sens unique respecté lors de la fusion',async()=>{
 const c=cat();await install(c,a());await install(c,body('zone-b',bBox,[n2,n3,W(102,[2,3],{highway:'residential',surface:'concrete',oneway:'yes'})]));
 const l=await c.acquire(['zone-a','zone-b']);assert.ok(reachable(l.graph,1,3));assert.equal(reachable(l.graph,3,1),false);l.release();
});
test('Route incertaine, gravier ordinaire et piste incertaine non confirmée exclus',async()=>{
 const c=cat();await install(c,body('zone-a',aBox,[n1,n2,W(1,[1,2],{highway:'residential'}),W(2,[1,2],{highway:'residential',surface:'gravel'}),W(3,[1,2],{highway:'cycleway'})]));
 const l=await c.acquire(['zone-a']);assert.equal(l.graph.edges.length,0);assert.equal(l.graph.rejected['uncertain-cycleway-official-proof-missing'],1);l.release();
});
test('Piste cyclable gravier déclarée et béton connus admis comme candidats',async()=>{
 const c=cat();await install(c,body('zone-a',aBox,[n1,n2,W(1,[1,2],{highway:'cycleway',surface:'gravel'}),W(2,[1,2],{highway:'residential',surface:'concrete'})]));
 const l=await c.acquire(['zone-a']);assert.equal(l.graph.edges.length,4);assert.ok(l.graph.edges.some(e=>e.qualification==='cycleway-loose-exception'));assert.equal(l.graph.edges[0].elevationGain,null);l.release();
});
test('Un tag officiel autoproclamé ne prouve pas une piste à surface incertaine',async()=>{
 const c=cat();await install(c,body('zone-a',aBox,[n1,n2,W(1,[1,2],{highway:'cycleway',official:'yes',bicycle:'designated'})]));
 const l=await c.acquire(['zone-a']);assert.equal(l.graph.edges.length,0);l.release();
});
test('Barrière et nœud absent non contournés',async()=>{
 const c=cat();await install(c,body('zone-a',aBox,[n1,N(2,46.5,0,{barrier:'gate'}),W(1,[1,2]),W(2,[1,3])]));
 const l=await c.acquire(['zone-a']);assert.equal(l.graph.edges.length,0);assert.equal(l.graph.rejected['node-restriction'],1);assert.equal(l.graph.rejected['missing-way-node'],1);l.release();
});
test('Emprises fictives réparties continent, Corse et outre-mer, sans limites Calvados',async()=>{
 const c=cat(),zones=[['ouest',48,-4],['est',48,7],['sud',43,3],['corse',42,9],['guadeloupe',16,-61],['guyane',4,-52],['reunion',-21,55],['mayotte',-13,45],['pacifique',-22,166]];
 let i=1000;for(const [id,lat,lon] of zones){const n=N(i++,lat+.01,lon+.01),m=N(i++,lat+.02,lon+.02);await install(c,body(id,[lat,lon,lat+.1,lon+.1],[n,m,W(i++,[n.id,m.id])]));}
 assert.equal(c.list().length,zones.length);
 for(const [id,lat,lon] of zones){assert.deepEqual(c.find([lat+.01,lon+.01,lat+.02,lon+.02]).map(m=>m.id),[id]);const l=await c.acquire([id]);assert.equal(l.graph.edges.length,2);l.release();}
});
test('Paquet altéré ne remplace pas l’original',async()=>{
 const c=cat(),m=await install(c,a()),bad=JSON.parse(await sealPack(a()));bad.body.source='tampered';
 await assert.rejects(c.install(JSON.stringify(bad),{expectedSha:m.sha256}),/digest-mismatch/);assert.equal(c.list()[0].sha256,m.sha256);
});
test('Paquet dépassant limite indépendante rejeté',async()=>{
 const raw=await sealPack(a()),c=new Catalog({maxPackBytes:raw.length-1});await assert.rejects(c.install(raw),/pack-size-limit/);assert.equal(c.totalBytes,0);
});
test('Quota catalogue, installation échouée n’efface rien',async()=>{
 const raw=await sealPack(a()),c=new Catalog({maxTotalBytes:raw.length+10});await c.install(raw);await assert.rejects(install(c,b()),/catalog-quota/);assert.equal(c.list().length,1);
});
test('Budget de lecture ne force pas de charger toutes les zones',async()=>{
 const max=(await sealPack(a())).length+20,c=new Catalog({maxLoadBytes:max});await install(c,a());await install(c,b());
 const l=await c.acquire(['zone-a']);l.release();await assert.rejects(c.acquire(['zone-a','zone-b']),/working-set-limit/);
});
test('Remplacement versionné et protection contre version périmée',async()=>{
 const c=cat(),m=await install(c,a());await assert.rejects(install(c,a()),/stale-replacement/);
 const n=await install(c,{...a(),snapshot:'2026-12-02T00:00:00Z'},{expectedSha:m.sha256});assert.notEqual(n.sha256,m.sha256);
 await assert.rejects(install(c,a(),{expectedSha:m.sha256}),/stale-replacement/);assert.equal(c.list()[0].sha256,n.sha256);
});
test('Paquet actif protégé contre suppression et remplacement',async()=>{
 const c=cat(),m=await install(c,a()),l=await c.acquire(['zone-a']);
 assert.throws(()=>c.remove('zone-a',{expectedSha:m.sha256}),/pack-in-use/);await assert.rejects(install(c,a(),{expectedSha:m.sha256}),/pack-in-use/);
 l.release();l.release();c.remove('zone-a',{expectedSha:m.sha256});assert.equal(c.list().length,0);
});
test('Les métadonnées retournées ne modifient pas le catalogue',async()=>{
 const c=cat(),m=await install(c,a());m.bbox[0]=-90;c.list()[0].bbox[0]=-90;assert.equal(c.list()[0].bbox[0],46);
});
test('Pas de promotion d’un ancien profil ni d’un format inconnu',async()=>{
 await assert.rejects(sealPack({...a(),profile:'road-exclusion-v2'}),/obsolete-profile/);await assert.rejects(sealPack({...a(),schema:'foo'}),/obsolete-profile/);
});
test('Refus emprise, identités dupliquées et coordonnées malformées',async()=>{
 await assert.rejects(sealPack({...a(),bbox:[47,1,46,2]}),/invalid-zone-payload/);
 await assert.rejects(sealPack({...a(),elements:[n1,n1]}),/duplicate-in-pack/);
 await assert.rejects(sealPack({...a(),elements:[N(1,100,0)]}),/invalid-node/);
});
test('Refus source absente ou date incohérente',async()=>{
 await assert.rejects(sealPack({...a(),source:''}),/missing-provenance/);await assert.rejects(sealPack({...a(),snapshot:'inconnu'}),/invalid-source-version/);
});
test('Zone inconnue et sélection vide refusées, pas de guidage fictif',async()=>{
 const c=cat();await assert.rejects(c.acquire(['absente']),/missing-pack/);await assert.rejects(c.acquire([]),/invalid-pack-selection/);
});
test('Vérification d’intégrité explicite et version des métadonnées',async()=>{
 const raw=await sealPack(a()),v=await verifyPack(raw);assert.equal(v.meta.profile,PROFILE);assert.equal(v.meta.id,'zone-a');assert.equal(v.meta.elementCount,3);
});
