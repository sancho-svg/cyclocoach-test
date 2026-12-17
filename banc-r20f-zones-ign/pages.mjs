// Validation locale de pages WFS 2.0. Aucun téléchargement ni écriture réseau.
import {hashText,importRoadSource} from '../banc-r20e-axes-routiers/source.mjs';
import {validXY} from '../banc-r20e-axes-routiers/lambert93.mjs';
const utf8=new TextEncoder(), size=s=>utf8.encode(s).length;
const check=(v,why)=>{if(!v)throw Error(why)};
const base={SERVICE:'WFS',VERSION:'2.0.0',REQUEST:'GetFeature',TYPENAMES:'BDTOPO_V3:troncon_de_route',SRSNAME:'EPSG:2154',OUTPUTFORMAT:'application/json',SORTBY:'cleabs'};
const natural=v=>typeof v==='string'&&/^(0|[1-9]\d*)$/.test(v)&&Number.isSafeInteger(+v);
function describe(url){
 check(typeof url==='string'&&url.length<2048,'url');
 const u=new URL(url),q=u.searchParams;
 check(u.origin==='https://data.geopf.fr'&&!u.hash&&!u.username&&!u.password&&['/wfs/wfs','/wfs/ows'].includes(u.pathname),'origin');
 check(q.size===10&&[...q.keys()].every(k=>q.getAll(k).length===1)&&Object.entries(base).every(([k,v])=>q.get(k)===v),'query');
 const n=q.get('COUNT'),offset=q.get('STARTINDEX'),box=q.get('BBOX')?.split(',')??[];
 check(natural(n)&&+n>=1&&+n<=5000&&natural(offset)&&+offset%+n===0,'paging');
 check(box.length===5&&box[4]==='EPSG:2154'&&box.slice(0,4).every(s=>/^-?\d+(\.\d+)?$/.test(s)),'bounds');
 const b=box.slice(0,4).map(Number);
 check(validXY(b[0],b[1])&&validXY(b[2],b[3])&&[0,1].every(i=>b[i+2]>b[i]&&b[i+2]-b[i]<=20000),'bounds');
 return {n:+n,offset:+offset,b,identity:JSON.stringify([+n,b])};
}
function stamp(t){
 check(typeof t==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/.test(t)&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString().slice(0,19)===t.slice(0,19),'invalid-time');return Date.parse(t);
}
const keep=['cleabs','precision_altimetrique','precision_planimetrique','methode_d_acquisition_altimetrique','nature','date_modification','position_par_rapport_au_sol','etat_de_l_objet','fictif','prive','acces_vehicule_leger','acces_pieton'];
export async function collectPages(pages){
 check(Array.isArray(pages)&&pages.length&&pages.length<=64,'page-count');
 let first,identity,b,total,offset=0,prev='',lastTime,bytes=0,coords=0;
 const features=[],ids=new Set(),proofs=[];
 for(const page of pages){
  const {url,raw,sha256}=page, q=describe(url);
  check(q.offset===offset&&(!identity||q.identity===identity),'wrong-order-or-query');
  check(typeof raw==='string'&&raw.length<=16777216&&size(raw)<=16777216&&(bytes+=size(raw))<=100663296,'byte-budget');
  check(await hashText(raw)===sha256,'page-digest');
  const j=JSON.parse(raw),t=stamp(j.timeStamp);
  if(!identity){identity=q.identity;b=q.b;total=j.numberMatched;first=t;}
  check((lastTime===undefined||t>=lastTime)&&t-first<=3600000,'time-window');lastTime=t;
  check(j.type==='FeatureCollection'&&j.crs?.type==='name'&&j.crs?.properties?.name==='urn:ogc:def:crs:EPSG::2154','crs');
  check(Number.isSafeInteger(total)&&total>0&&total<=50000&&j.numberMatched===total&&j.totalFeatures===total&&offset<total&&j.numberReturned===Math.min(q.n,total-offset)&&Array.isArray(j.features)&&j.features.length===j.numberReturned,'incomplete-or-changing-page');
  const links=j.links??[];check(Array.isArray(links),'links');
  for(const [rel,idx] of [['previous',offset-q.n],['next',offset+q.n]]){
   const selected=links.filter(l=>l.rel===rel);
   check(selected.length===(idx>=0&&idx<total?1:0),'link-count');
   if(selected.length){const target=describe(selected[0].href);check(target.identity===identity&&target.offset===idx,'link-mismatch');}
  }
  for(const f of j.features){
   const p=f?.properties,k=p?.cleabs,c=f?.geometry?.coordinates;
   check(f?.type==='Feature'&&typeof f.id==='string'&&/^troncon_de_route\.[A-Za-z0-9_-]+$/.test(f.id)&&!ids.has(f.id)&&typeof k==='string'&&/^TRONROUT[A-Z0-9]+$/.test(k)&&k>prev,'duplicate-or-sort');
   ids.add(f.id);prev=k;
   check(f.geometry?.type==='LineString'&&Array.isArray(c)&&c.length>=2&&(coords+=c.length)<=750000&&c.every(v=>Array.isArray(v)&&[2,3].includes(v.length)&&validXY(v[0],v[1])),'geometry');
   const bounds=[Infinity,Infinity,-Infinity,-Infinity];
   for(const v of c)for(let a=0;a<2;a++){bounds[a]=Math.min(bounds[a],v[a]);bounds[a+2]=Math.max(bounds[a+2],v[a]);}
   features.push({bounds,f:{type:'Feature',id:f.id,geometry:f.geometry,properties:Object.fromEntries(keep.map(name=>[name,p[name]]))}});
  }
  proofs.push({url,sha256,offset,returned:j.numberReturned,timeStamp:j.timeStamp});offset+=j.numberReturned;
 }
 check(offset===total,'missing-pages');
 return {features,bbox:b,proofs,bytes,coords,declaredCount:total,snapshotGuaranteed:false,productionApproved:false};
}
// Dérivation locale de petites vues de travail avec marges. La provenance reste celle des pages.
export async function prepareZones(pages,{rows=2,cols=2,halo=500}={}){
 check([rows,cols].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=8)&&Number.isInteger(halo)&&halo>=10&&halo<=1000,'zone-settings');
 const c=await collectPages(pages),[x,y,X,Y]=c.bbox,w=(X-x)/cols,h=(Y-y)/rows;
 check(Math.min(w,h)>2*halo,'halo');
 const zones=[],timeStamp=c.proofs.at(-1).timeStamp;
 let memberships=0,zoneBytes=0;
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const core=[x+i*w,y+j*h,x+(i+1)*w,y+(j+1)*h];
  const box=core.map((v,k)=>k<2?Math.max(c.bbox[k],v-halo):Math.min(c.bbox[k],v+halo));
  const fs=c.features.filter(({bounds:t})=>t[0]<=box[2]&&t[2]>=box[0]&&t[1]<=box[3]&&t[3]>=box[1]).map(a=>a.f);
  check(fs.length<=10000&&(memberships+=fs.length)<=150000,'subdivide-zone');
  const raw=JSON.stringify({type:'FeatureCollection',features:fs,numberMatched:fs.length,numberReturned:fs.length,totalFeatures:fs.length,timeStamp,crs:{type:'name',properties:{name:'urn:ogc:def:crs:EPSG::2154'}}});
  check((zoneBytes+=size(raw))<=100663296,'zone-byte-budget');
  const u=new URL('https://data.geopf.fr/wfs/ows');
  for(const [k,v] of Object.entries(base))if(k!=='SORTBY')u.searchParams.set(k,v);
  u.searchParams.set('BBOX',[...box,'EPSG:2154'].join(','));u.searchParams.set('COUNT','10000');
  const manifest={schema:'bdtopo-wfs-road-source-v1',sha256:await hashText(raw),sourceUrl:u.href,retrievedDate:timeStamp.slice(0,10),crs:'EPSG:2154',product:'BD TOPO',publisher:'IGN',license:'Licence Ouverte v2.0',sourceVersionKnown:false,verticalReferenceKnown:false,responseTimestamp:timeStamp,sourceAuthenticityCryptographicallyProven:false,derivedLocally:true,sourceUrlIsVirtual:true,originalPages:c.proofs};
  const source=await importRoadSource(raw,manifest);
  zones.push({core,box,raw,manifest,audit:source.audit});
 }
 return {zones,summary:{pages:c.proofs.length,features:c.declaredCount,coordinates:c.coords,sourceBytes:c.bytes,bbox:c.bbox,rows,cols,halo,memberships,zoneBytes,snapshotGuaranteed:false,coverageProven:false,productionApproved:false,target:null}};
}
