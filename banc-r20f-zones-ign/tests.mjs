import test from 'node:test';
import assert from 'node:assert/strict';
import {collectPages,prepareZones} from './pages.mjs';
import {replay,auditBatch} from './replay.mjs';
import {inverse} from '../banc-r20e-axes-routiers/lambert93.mjs';
import {hashText} from '../banc-r20e-axes-routiers/source.mjs';
import {sealPack} from '../banc-r19e-cartes-multizones/package.mjs';

const X=700100,Y=6600100,ts='2026-12-17T00:00:00Z',bbox=[700000,6600000,704000,6604000];
function url(offset){
 const u=new URL('https://data.geopf.fr/wfs/ows');
 u.search=new URLSearchParams({SERVICE:'WFS',REQUEST:'GetFeature',VERSION:'2.0.0',TYPENAMES:'BDTOPO_V3:troncon_de_route',SRSNAME:'EPSG:2154',SORTBY:'cleabs',BBOX:[...bbox,'EPSG:2154'].join(','),OUTPUTFORMAT:'application/json',COUNT:'2',STARTINDEX:String(offset)});
 return u.href;
}
const coords=(dy=0)=>Array.from({length:61},(_,i)=>[X+i*5,Y+dy,100+i*.25]);
function feature(id){
 return {type:'Feature',id:'troncon_de_route.'+id,geometry:{type:'LineString',coordinates:coords((id-1)*100)},properties:{cleabs:'TRONROUT'+id,nature:'Route à 1 chaussée',precision_altimetrique:1.5,precision_planimetrique:2.5,methode_d_acquisition_altimetrique:'Photogrammétrie',position_par_rapport_au_sol:'0',date_modification:ts,etat_de_l_objet:'En service',fictif:false,prive:false,acces_vehicule_leger:'Libre',acces_pieton:null}};
}
async function pages(edit=()=>{}){
 const a=[];
 for(const start of [0,2]){
  const features=(start?[3]:[1,2]).map(feature);
  const j={type:'FeatureCollection',crs:{type:'name',properties:{name:'urn:ogc:def:crs:EPSG::2154'}},timeStamp:ts,numberMatched:3,totalFeatures:3,numberReturned:features.length,features,links:[{rel:start?'previous':'next',href:url(start?0:2)}]};
  edit(j,start);const raw=JSON.stringify(j);a.push({raw,url:url(start),sha256:await hashText(raw)});
 }
 return a;
}
const points=coords().map(([x,y,alt])=>({...inverse(x,y),alt}));
const rows=points.map((p,i)=>({...p,time:i+1,distance:i*5}));
const zones=[{core:bbox,chains:[{points,axisId:'A'}]}];
async function pack(surface='concrete'){
 const ns=[0,20,40,60].map((n,i)=>({type:'node',id:i+1,tags:{},...inverse(X+n*5,Y)}));
 return sealPack({schema:'cyclocoach-map-pack-v1',profile:'road-exclusion-v3',id:'demo',dataset:'demo',snapshot:ts,source:'test',bbox:[46,2,47,4],elements:[...ns,{type:'way',id:10,nodes:[1,2,3,4],tags:{highway:'residential',surface}}],elevations:[]});
}
test('pagination, partial last page, virtual views and retained original hashes',async()=>{
 const p=await pages(),b=await prepareZones(p);assert.equal(b.summary.features,3);assert.equal(b.zones.length,4);assert.equal(b.zones[0].audit.features,3);assert.equal(b.zones[0].manifest.originalPages[1].sha256,p[1].sha256);assert.equal(b.summary.snapshotGuaranteed,false);assert.equal(b.summary.coverageProven,false);
});
test('partial transfer, reversed order, duplicate or mutated page rejected',async()=>{
 const p=await pages();for(const q of [[p[0]],[p[1],p[0]],[...p,p[1]],[p[0],{...p[1],raw:p[1].raw.slice(0,-1)}]])await assert.rejects(collectPages(q));
});
test('changing totals and wrong counts',async()=>{for(const k of ['totalFeatures','numberMatched','numberReturned'])await assert.rejects(collectPages(await pages((j,i)=>{if(i)j[k]++})));});
test('link fields, host, filter scope and box checked on each page',async()=>{
 for(const bad of [url(2).replace('data.geopf.fr','example.org'),url(0),url(2)+'&COUNT=2',url(2)+'&other=x',url(2).replace('704000','705000')])await assert.rejects(collectPages(await pages((j,i)=>{if(!i)j.links[0].href=bad})));
});
test('no simultaneous use of incompatible CRS and mixed times',async()=>{
 for(const edit of [j=>j.crs.properties.name='EPSG:4326',j=>j.timeStamp='2026-12-17T03:00:00Z',j=>j.timeStamp='2026-12-16T23:59:59Z',j=>j.timeStamp='2026-02-31T00:00:00Z'])await assert.rejects(collectPages(await pages((j,i)=>{if(i)edit(j)})));
});
test('cleabs duplicates and changed order rejected across pages',async()=>{
 for(const edit of [f=>f.id='troncon_de_route.1',f=>f.properties.cleabs='TRONROUT2',f=>f.properties.cleabs='TRONROUT0'])await assert.rejects(collectPages(await pages((j,i)=>{if(i)edit(j.features[0])})));
});
test('geometry format, cell budget and halo validated',async()=>{
 await assert.rejects(collectPages(await pages(j=>j.features[0].geometry.coordinates[0]=[0,0])));for(const opts of [{rows:0},{halo:1},{cols:100},{halo:1000}])await assert.rejects(prepareZones(await pages(),opts));
});
test('no altitude promotion despite real-looking heights',async()=>{const p=await pages(j=>{for(const f of j.features)f.properties.precision_altimetrique=9999});const b=await prepareZones(p);assert.equal(b.zones[0].audit.rawFlags.altitudeUnavailable,3);assert.equal(b.zones[0].audit.productionApproved,false);});
test('constant incline, signed direction, aggregate only',()=>{
 const r=replay(zones,rows);assert.ok(r.local>20);assert.ok(r.window40.medianAbsolutePoints<.02);assert.equal(r.bothBands,r.local);assert.equal(r.target,null);assert.equal(r.productionApproved,false);assert.ok(!/lat"|lon"|axisId"/.test(JSON.stringify(r)));assert.equal(replay(zones,rows.map((p,i)=>({...points.at(-1-i),distance:p.distance,time:p.time}))).local,0);
});
test('unknown coords, clock gaps, stationary, nonmonotone distances and missing FIT heights',()=>{
 for(const v of [{lat:null},{time:1},{distance:0},{lon:null},{alt:null}])assert.equal(replay(zones,rows.map(p=>({...p,...v}))).window40.comparisons,0);
 assert.ok(replay(zones,rows.map((p,i)=>({...p,time:p.time+(i>=30?10:0)}))).window40.comparisons<replay(zones,rows).window40.comparisons);
});
test('parallel candidates suppressed',()=>{const r=replay([{core:bbox,chains:[...zones[0].chains,{points:coords(2).map(([x,y,alt])=>({...inverse(x,y),alt})),axisId:'B'}]}],rows);assert.ok(r.ambiguous>20);assert.equal(r.local,0);});
test('simultaneous margin areas count each position only once',()=>{
 const z=[{core:[700000,6600000,X+150,6604000],chains:zones[0].chains},{core:[X+150,6600000,704000,6604000],chains:structuredClone(zones[0].chains)}];
 const r=replay(z,rows);assert.equal(r.inside,rows.length);assert.ok(r.continuous<replay(zones,rows).continuous);
});
test('D47 end-to-end concrete accepted for observation, gravel and unknown surfaces blocked',async()=>{
 for(const surface of ['concrete','gravel','unknown']){
  const r=await auditBatch(await pages(),[await pack(surface)],rows);assert.equal(r.scenarios.length,3);for(const s of r.scenarios){assert.equal(s.local>0,surface==='concrete');assert.equal(s.target,null);assert.equal(s.qualified,false);}
 }
});
test('a coordinate gap blocks FIT endpoints across that gap',()=>{
 const gapped=rows.map((p,i)=>i===30?{...p,lon:null}:p);
 assert.ok(replay(zones,gapped).window100.comparisons<replay(zones,rows).window100.comparisons-5);
});
