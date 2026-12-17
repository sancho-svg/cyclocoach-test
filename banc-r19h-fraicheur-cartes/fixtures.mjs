import {PROFILE} from '../banc-r19e-cartes-multizones/policy.mjs';
import {a,b,c,fixtureBundle} from '../banc-r19g-import-catalogue/fixtures.mjs';
import {inspectBundle} from '../banc-r19g-import-catalogue/bundle.mjs';
export const NOW=Date.parse('2026-12-17T02:00:00Z'), DATE='2026-12-17T01:00:00Z', OLD='2026-12-01T00:00:00Z', NEW='2026-12-16T00:00:00Z', SOURCE='2026-12-17T00:00:00Z';
export const makeFixture=async()=>{
 const raw=await fixtureBundle(),previous=await inspectBundle(raw);
 const newer=await fixtureBundle([a(),b()].map(x=>({...x,dataset:'fixture-v2',snapshot:NEW}))),next=await inspectBundle(newer);
 const release={dataset:'fixture-v2',source:a().source,snapshot:NEW,publishedAt:DATE,archiveSha256:[...new Uint8Array(await crypto.subtle.digest('SHA-256',newer))].map(x=>x.toString(16).padStart(2,'0')).join(''),archiveBytes:newer.byteLength,packs:next.records.map(({meta:{id,sha256,bytes}})=>({id,sha256,bytes}))};
 const index={schema:'cyclocoach-map-update-index-v1',profile:PROFILE,generatedAt:DATE,groups:[{id:'group-ab',sourceSnapshot:SOURCE,zones:[a(),b()].map(({id,bbox})=>({id,bbox})),release},{id:'group-c',sourceSnapshot:SOURCE,zones:[{id:c().id,bbox:c().bbox}],release:null}]};
 return {index,previous:previous.records.map(x=>x.meta),next:next.records.map(x=>x.meta),raw,newer};
};
