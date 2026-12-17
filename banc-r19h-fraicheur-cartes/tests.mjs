import test from 'node:test';
import assert from 'node:assert/strict';
import {validateIndex,fetchIndex,makeChecker,classify,trustedEndpoint,DAY,MAX_CATALOG_AGE} from './freshness.mjs';
import {makeFixture,NOW,DATE,NEW,SOURCE} from './fixtures.mjs';
const {index,previous,next}=await makeFixture();
const fresh=()=>structuredClone(index);
const ep='https://example.invalid/catalogue/index.json';
const resp=(data=index,opts={})=>{const r=new Response(typeof data==='string'?data:JSON.stringify(data),{headers:{'Content-Type':'application/json'},...opts});Object.defineProperty(r,'url',{value:ep});return r;};
const store=()=>{let value=null;return {read:async()=>structuredClone(value),write:async v=>{value=structuredClone(v);},exclusive:async f=>f()};};
const state=(ix=index)=>({index:ix,lastSuccess:NOW,lastAttempt:NOW,lastOutcome:'success'});
const cls=(local=previous,ix=index,opts={})=>classify(state(ix),local,{now:NOW,online:true,...opts});
test('index fictif complet et source plus récente',()=>assert.deepEqual(validateIndex(index,NOW),index));
for(const [name,mut,err] of [
 ['profil obsolète',x=>x.profile='old','invalid-index'],
 ['date future',x=>x.generatedAt='2027-01-01T00:00:00Z','invalid-index'],
 ['date impossible',x=>x.generatedAt='2026-02-31T00:00:00Z','invalid-index'],
 ['champ URL non autorisé',x=>x.groups[0].release.url='https://evil.invalid','invalid-release'],
 ['doublon de groupe',x=>x.groups.push(x.groups[0]),'duplicate-index-id'],
 ['doublon de zone dans groupes',x=>x.groups[1].zones=x.groups[0].zones,'duplicate-index-id'],
 ['empreinte invalide',x=>x.groups[0].release.archiveSha256='x','invalid-release'],
 ['taille de lot invalide',x=>x.groups[0].release.archiveBytes=2**40,'invalid-release'],
 ['paquet absent',x=>x.groups[0].release.packs.pop(),'invalid-release'],
 ['paquet étranger',x=>x.groups[0].release.packs[1].id='other','incomplete-release'],
 ['millésime de paquet postérieur à sa source',x=>x.groups[0].sourceSnapshot='2026-01-01T00:00:00Z','invalid-release'],
 ['publication future par rapport au catalogue',x=>x.groups[0].release.publishedAt='2027-01-01T00:00:00Z','invalid-release'],
 ['emprise invalide',x=>x.groups[0].zones[0].bbox=[-200,1,1,2],'invalid-zone']
])test(name,()=>{const x=fresh();mut(x);assert.throws(()=>validateIndex(x,NOW),new RegExp(err));});
test('refus HTTP distant, paramètres et identifiants',()=>{for(const u of ['http://example.invalid/index.json','https://example.invalid/index.json?gps=1','https://a:b@example.invalid/index.json','https://example.invalid/other.json'])assert.throws(()=>trustedEndpoint(u),/invalid-index-endpoint/);});
test('GET limité sans cookie, referrer ni paramètres',async()=>{let n=0;const r=await fetchIndex(ep,{now:NOW,fetcher:async(url,o)=>{n++;assert.equal(url,ep);assert.equal(o.method,'GET');assert.equal(o.credentials,'omit');assert.equal(o.referrerPolicy,'no-referrer');assert.equal(o.redirect,'error');assert.equal(o.cache,'no-store');return resp();}});assert.equal(n,1);assert.deepEqual(r,index);});
test('erreur HTTP',async()=>assert.rejects(fetchIndex(ep,{now:NOW,fetcher:async()=>resp(index,{status:503})}),/index-http-error/));
test('refus HTML',async()=>assert.rejects(fetchIndex(ep,{now:NOW,fetcher:async()=>resp('<html>',{headers:{'Content-Type':'text/html'}})}),/invalid-index-content-type/));
test('refus redirection',async()=>assert.rejects(fetchIndex(ep,{now:NOW,fetcher:async()=>new Response('{}')}),/index-redirect/));
test('limitation du corps lu',async()=>assert.rejects(fetchIndex(ep,{now:NOW,maxBytes:100,fetcher:async()=>resp()}),/index-size-limit/));
test('date du catalogue expirée',async()=>assert.rejects(fetchIndex(ep,{now:NOW+MAX_CATALOG_AGE,fetcher:async()=>resp()}),/index-expired/));
test('aucune requête sans consentement ou sans réseau',async()=>{let n=0;const c=makeChecker(ep,store(),{clock:()=>NOW,fetcher:async()=>{n++;return resp();}});assert.equal((await c.check({online:true})).outcome,'consent-required');assert.equal((await c.check({consent:true})).outcome,'offline');assert.equal(n,0);});
test('vérification automatique au plus une fois par 24 h, manuelle possible',async()=>{let n=0,now=NOW;const c=makeChecker(ep,store(),{clock:()=>now,fetcher:async()=>{n++;return resp();}});const o={consent:true,online:true};assert.equal((await c.check(o)).outcome,'success');assert.equal((await c.check(o)).outcome,'throttled');assert.equal((await c.check({...o,manual:true})).outcome,'success');now+=DAY;assert.equal((await c.check(o)).outcome,'success');assert.equal(n,3);});
test('réseau en panne conserve le dernier index mais pas le statut frais',async()=>{let fail=false;const c=makeChecker(ep,store(),{clock:()=>NOW,fetcher:async()=>{if(fail)throw Error('offline');return resp();}});const o={consent:true,online:true,manual:true};await c.check(o);fail=true;const r=await c.check(o);assert.equal(r.outcome,'error');assert.deepEqual(r.state.index,index);assert.equal(classify(r.state,previous,{now:NOW,online:true}).recent,false);});
test('révision rétrograde et conflit à la même date refusés',async()=>{let data=index;const c=makeChecker(ep,store(),{clock:()=>NOW,fetcher:async()=>resp(data)});const o={consent:true,online:true,manual:true};await c.check(o);data=fresh();data.generatedAt='2026-12-17T00:30:00Z';data.groups[0].release.publishedAt=data.generatedAt;assert.match((await c.check(o)).error,/index-rollback/);data=fresh();data.groups[0].sourceSnapshot=NEW;assert.match((await c.check(o)).error,/index-revision-conflict/);assert.deepEqual((await c.state()).index,index);});
test('mises à jour disponibles pour les deux zones installées',()=>{const r=cls();assert.equal(r.groups[0].updateReady,true);assert.equal(r.groups[0].archiveBytes,index.groups[0].release.archiveBytes);assert.deepEqual(r.zones.map(z=>z.status),['update-available','update-available','source-only']);assert.equal(r.routingAuthorized,false);assert.equal(r.downloadPerformed,false);});
test('à jour selon catalogue avec source plus récente que le paquet',()=>{const r=cls(next);assert.equal(r.zones[0].status,'up-to-date');assert.equal(r.zones[0].sourceNewerThanRelease,true);assert.equal(r.groups[0].updateReady,false);});
test('source plus récente, lot pas encore publié',()=>{const x=fresh();x.groups[0].release=null;assert.equal(cls(previous,x).zones[0].status,'source-newer-no-release');assert.equal(cls(previous,x).groups[0].updateReady,false);});
test('lot complet et zone additionnelle explicite',()=>{const r=cls([previous[0]]);assert.equal(r.groups[0].updateReady,true);assert.deepEqual(r.groups[0].requiresAdditionalZones,['zone-b']);assert.equal(r.zones[1].status,'not-installed');});
test('lot non installé ne déclenche pas une mise à jour',()=>assert.equal(cls([]).groups[0].updateReady,false));
test('une zone locale plus récente bloque le lot entier',()=>{const newer=structuredClone(previous);newer[1].snapshot=SOURCE;const r=cls(newer);assert.equal(r.zones[1].status,'local-newer');assert.equal(r.groups[0].updateReady,false);});
test('emprise changée bloque le lot entier',()=>{const x=fresh();x.groups[0].zones[0].bbox=[45,-1,47,0];assert.equal(cls(previous,x).groups[0].blocked,true);});
test('hors ligne, statut historique seulement',()=>{const r=cls(previous,index,{online:false});assert.equal(r.zones[0].status,'verification-unavailable');assert.equal(r.zones[0].lastKnownStatus,'update-available');assert.equal(r.groups[0].updateReady,false);});
test('contrôle datant de 24 h : non frais',()=>assert.equal(cls(previous,index,{now:NOW+DAY}).recent,false));
test('zone absente du catalogue pas déclarée à jour',()=>{const x=fresh();x.groups.shift();assert.equal(cls(previous,x).zones.find(z=>z.id==='zone-a').status,'not-indexed');});
test('état vide et aucune classification inventée',()=>assert.equal(classify(null,previous,{now:NOW,online:true}).zones[0].status,'verification-unavailable'));
test('empreinte identique mais métadonnées incompatibles',()=>{let x=structuredClone(next);x[0].bytes++;assert.equal(cls(x).zones[0].status,'incompatible');assert.equal(cls(x).groups[0].blocked,true);});
test('expiration bornée du contrôle réseau',async()=>assert.rejects(fetchIndex(ep,{now:NOW,timeoutMs:10,fetcher:async(_url,{signal})=>new Promise((res,rej)=>signal.addEventListener('abort',()=>rej(Error('request-timeout')),{once:true}))}),/request-timeout/));
test('échec automatique ne déclenche pas une boucle réseau',async()=>{let calls=0;const c=makeChecker(ep,store(),{clock:()=>NOW,fetcher:async()=>{calls++;throw Error('offline');}});const o={consent:true,online:true};assert.equal((await c.check(o)).outcome,'error');assert.equal((await c.check(o)).outcome,'throttled');assert.equal(calls,1);});
test('relecture état stocké corrompu refusée',async()=>{const s=store();await s.write({index,unexpected:true});const c=makeChecker(ep,s,{clock:()=>NOW,fetcher:async()=>{throw Error('network not expected');}});await assert.rejects(c.check({consent:true,online:true}),/invalid-check-state/);});
