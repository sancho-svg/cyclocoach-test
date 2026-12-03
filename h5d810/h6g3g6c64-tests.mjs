import {exportPack,readPack,readOSM,mergeMissing} from './h6g3g6c64-pack.mjs';
const z=(b)=>({id:b.join(','),bbox:b}),a=z([49,0,49.01,.01]),b=z([49.005,.005,49.02,.02]),p={zones:[a,b],gaps:[],segmentBreaks:0},raw={elements:[{type:'node',id:1,lat:49.005,lon:.006},{type:'node',id:2,lat:49.009,lon:.009},{type:'way',id:3,nodes:[1,2],tags:{highway:'residential',surface:'asphalt'}}]},rec=(zone,body=raw)=>({zoneId:zone.id,raw:body,bytes:new TextEncoder().encode(JSON.stringify(body)).length});
const clone=x=>JSON.parse(JSON.stringify(x));
export async function runLocalPackTests({Parser=globalThis.DOMParser}={}){const r=[],t=async(n,f)=>{try{await f();r.push(['C64 '+n,true]);}catch(e){r.push(['C64 '+n,false,e.message]);}},eq=(a,b)=>{if(a!==b)throw Error(`${a} != ${b}`);},reject=f=>{try{f();}catch{return;}throw Error('Refus attendu');};const pack=()=>exportPack(p,[rec(a)]);
await t('export/import paquet compatible',()=>{const v=readPack(p,pack());eq(v.length,1);eq(v[0].zoneId,a.id);eq(v[0].raw.elements.length,3);});
await t('import ajoute uniquement la zone manquante',()=>{const v=mergeMissing(p,[rec(a)],[rec(a),rec(b)]);eq(v.add.length,1);eq(v.add[0].zoneId,b.id);eq(v.skipped,1);eq(v.coverage.complete,2);});
await t('réimportation sans remplacement',()=>{const v=mergeMissing(p,[rec(a)],readPack(p,pack()));eq(v.add.length,0);eq(v.skipped,1);});
await t('zone étrangère refusée',()=>reject(()=>readPack({zones:[b]},pack())));
await t('rectangle modifié refusé',()=>{const x=pack();x.zones[0].bbox=[49,0,50,1];reject(()=>readPack(p,x));});
await t('doublon refusé',()=>{const x=pack();x.zones.push(clone(x.zones[0]));reject(()=>readPack(p,x));});
await t('nœud manquant refusé',()=>{const x=pack();x.zones[0].raw=clone(raw);x.zones[0].raw.elements.shift();reject(()=>readPack(p,x));});
await t('absence de routes refusée',()=>{const x=pack();x.zones[0].raw={elements:[]};reject(()=>readPack(p,x));});
await t('format étranger refusé',()=>reject(()=>readPack(p,{zones:[]})));
await t('taille de zone incohérente refusée',()=>reject(()=>mergeMissing(p,[],[{...rec(a),bytes:0}])));
await t('versions incompatibles entre zones refusées',()=>{const other=clone(raw);other.elements[0].lat+=.001;reject(()=>mergeMissing(p,[rec(a)],[rec(b,other)]));});
await t('aucune carte à exporter : refus',()=>reject(()=>exportPack(p,[])));
const xml=`<osm version="0.6"><bounds minlat="49" minlon="0" maxlat="49.02" maxlon="0.02"/><node id="1" lat="49.005" lon="0.006"/><node id="2" lat="49.009" lon="0.009"/><way id="3"><nd ref="1"/><nd ref="2"/><tag k="highway" v="residential"/><tag k="surface" v="asphalt"/></way></osm>`;
if(Parser){await t('XML OSM couvre deux zones déclarées',()=>{const v=readOSM(p,xml,Parser);eq(v.length,2);eq(v[0].raw.elements[2].tags.highway,'residential');});await t('XML sans bounds refusé',()=>reject(()=>readOSM(p,xml.replace(/<bounds[^>]+\/>/,''),Parser)));await t('XML rectangle trop petit refusé',()=>reject(()=>readOSM(p,xml.replace('maxlat="49.02"','maxlat="49.001"'),Parser)));await t('XML dépendance manquante refusée',()=>reject(()=>readOSM(p,xml.replace('<nd ref="2"/>','<nd ref="999"/>'),Parser)));await t('XML DTD refusée',()=>reject(()=>readOSM(p,'<!DOCTYPE osm>'+xml,Parser)));await t('XML mal formé refusé',()=>reject(()=>readOSM(p,xml.replace('</osm>',''),Parser)));}
return r;}
