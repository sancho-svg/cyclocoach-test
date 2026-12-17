// Local import, independent of GPS routes. No network, no production qualification.
import {validXY} from './lambert93.mjs';
const enc=new TextEncoder(),finite=Number.isFinite,ok=(x,m)=>{if(!x)throw Error(m);};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const isoDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const timestamp=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(s)&&isoDate(s.slice(0,10))&&Number.isFinite(Date.parse(s));
const mPrec=new Map([['Fichier numérique décimétrique',.1],['Lidar',.5],['Lidar HD',.5],['Corrélation',1],['BDTopo',1.5],['Levé GPS',1.5],['Photogrammétrie',1.5],['Fichier numérique',2],['Plan coté',2],['Photogrammétrie longue focale',2.5],['Z corrigé',2.5],['Interpolation bâti BDTopo',2.5],['BDAlti',5],['Radar',5],['Pas de Z',9999]]);
const roadNature=new Set(['Route à 1 chaussée','Route à 2 chaussées','Rond-point']);
export const MAX_BYTES=16*1024*1024,MAX_FEATURES=10000,MAX_COORDS=250000;
export async function hashText(raw){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(raw))),v=>v.toString(16).padStart(2,'0')).join('');}
function manifestBox(m){
 ok(obj(m)&&m.schema==='bdtopo-wfs-road-source-v1'&&/^[a-f0-9]{64}$/.test(m.sha256)&&m.crs==='EPSG:2154'&&m.product==='BD TOPO'&&m.publisher==='IGN'&&m.license==='Licence Ouverte v2.0'&&m.sourceVersionKnown===false&&m.verticalReferenceKnown===false&&m.sourceAuthenticityCryptographicallyProven===false&&isoDate(m.retrievedDate)&&timestamp(m.responseTimestamp)&&m.responseTimestamp.slice(0,10)<=m.retrievedDate,'invalid-provenance');
 const u=new URL(m.sourceUrl);ok(u.protocol==='https:'&&u.hostname==='data.geopf.fr'&&!u.port&&!u.username&&!u.password&&u.pathname==='/wfs/ows'&&!u.hash,'invalid-source-url');
 const allowed=new Set(['SERVICE','VERSION','REQUEST','TYPENAMES','BBOX','SRSNAME','OUTPUTFORMAT','COUNT']),params=new Map();
 for(const [k,v] of u.searchParams){ok(allowed.has(k)&&!params.has(k),'unexpected-query');params.set(k,v);}
 for(const [k,v] of [['SERVICE','WFS'],['VERSION','2.0.0'],['REQUEST','GetFeature'],['TYPENAMES','BDTOPO_V3:troncon_de_route'],['SRSNAME','EPSG:2154'],['OUTPUTFORMAT','application/json']])ok(params.get(k)===v,'invalid-source-query');
 const fields=params.get('BBOX')?.split(',')??[];ok(fields.length===5&&fields[4]==='EPSG:2154'&&fields.slice(0,4).every(v=>/^-?\d+(\.\d+)?$/.test(v)),'invalid-source-bbox');
 const b=fields.slice(0,4).map(Number);ok(validXY(b[0],b[1])&&validXY(b[2],b[3])&&b[0]<b[2]&&b[1]<b[3]&&b[2]-b[0]<=20000&&b[3]-b[1]<=20000,'invalid-source-bbox');
 const count=params.get('COUNT');ok(/^\d+$/.test(count)&&+count>=1&&+count<=MAX_FEATURES,'invalid-source-count');return {bbox:b,count:+count};
}
function assess(p,coords,retrievedDate){
 if(p.methode_d_acquisition_altimetrique==='Pas de Z'||p.precision_altimetrique===9999)return 'altitude-unavailable';
 if(!mPrec.has(p.methode_d_acquisition_altimetrique)||!finite(p.precision_altimetrique)||mPrec.get(p.methode_d_acquisition_altimetrique)!==p.precision_altimetrique)return 'inconsistent-altitude-metadata';
 if(!finite(p.precision_planimetrique)||p.precision_planimetrique<=0||p.precision_planimetrique>10)return 'horizontal-metadata-unusable';
 if(coords.some(c=>!finite(c[2])||c[2]<=-1000||c[2]>5000))return 'invalid-altitude';
 if(p.etat_de_l_objet!=='En service'||p.fictif!==false||p.prive!==false)return 'not-public-in-service';
 if(p.position_par_rapport_au_sol!=='0')return 'structure-or-ground-unknown';
 if(p.acces_vehicule_leger!=='Libre'||p.acces_pieton!=='Libre'&&p.acces_pieton!==null)return 'access-unconfirmed';
 if(!roadNature.has(p.nature))return 'nonordinary-axis-no-road-proof';
 if(!timestamp(p.date_modification)||p.date_modification.slice(0,10)>retrievedDate)return 'unknown-object-update';
 return 'candidate-axis-unreviewed';
}
function segmentIntersects(a,b,box){let lo=0,hi=1;for(let i=0;i<2;i++){const d=b[i]-a[i];if(d===0){if(a[i]<box[i]||a[i]>box[i+2])return false;continue;}const t1=(box[i]-a[i])/d,t2=(box[i+2]-a[i])/d;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));if(lo>hi)return false;}return true;}
export async function importRoadSource(raw,m){
 ok(typeof raw==='string'&&raw.length<=MAX_BYTES&&enc.encode(raw).length<=MAX_BYTES,'source-size-limit');const {bbox,count}=manifestBox(m);ok(await hashText(raw)===m.sha256,'source-digest-mismatch');
 const d=JSON.parse(raw);ok(obj(d)&&d.type==='FeatureCollection'&&d.crs?.type==='name'&&d.crs.properties?.name==='urn:ogc:def:crs:EPSG::2154'&&d.timeStamp===m.responseTimestamp,'invalid-collection-or-crs');
 ok(Array.isArray(d.features)&&d.features.length<=count&&Number.isSafeInteger(d.numberMatched)&&d.numberMatched===d.numberReturned&&d.numberReturned===d.features.length&&d.totalFeatures===d.numberMatched,'incomplete-collection');
 const features=[],ids=new Set(),cleabs=new Set(),counts={},rawFlags={altitudeUnavailable:0,nonordinaryNature:0,objectUpdateUnknown:0};let total=0,outsideGeometryCount=0,outsideBoundsCount=0;
 for(const f of d.features){const p=f?.properties,c=f?.geometry?.coordinates;ok(f?.type==='Feature'&&typeof f.id==='string'&&/^troncon_de_route\.[A-Za-z0-9_-]+$/.test(f.id)&&!ids.has(f.id)&&obj(p)&&typeof p.cleabs==='string'&&/^TRONROUT[A-Z0-9]+$/.test(p.cleabs)&&!cleabs.has(p.cleabs),'invalid-or-duplicate-feature');ids.add(f.id);cleabs.add(p.cleabs);if(p.methode_d_acquisition_altimetrique==='Pas de Z'||p.precision_altimetrique===9999)rawFlags.altitudeUnavailable++;if(!roadNature.has(p.nature))rawFlags.nonordinaryNature++;if(!timestamp(p.date_modification)||p.date_modification.slice(0,10)>m.retrievedDate)rawFlags.objectUpdateUnknown++;
  ok(f.geometry?.type==='LineString'&&Array.isArray(c)&&c.length>=2&&c.every(v=>Array.isArray(v)&&v.length>=2&&v.length<=3&&validXY(v[0],v[1])),'invalid-horizontal-geometry');total+=c.length;ok(total<=MAX_COORDS,'coordinate-limit');
  const geomIntersects=c.some((a,i)=>i>0&&segmentIntersects(c[i-1],a,bbox));let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;for(const a of c){minX=Math.min(minX,a[0]);minY=Math.min(minY,a[1]);maxX=Math.max(maxX,a[0]);maxY=Math.max(maxY,a[1]);}if(!(minX<=bbox[2]&&maxX>=bbox[0]&&minY<=bbox[3]&&maxY>=bbox[1]))outsideBoundsCount++;if(!geomIntersects)outsideGeometryCount++;
  let reason=geomIntersects?assess(p,c,m.retrievedDate):'outside-actual-query-geometry';if(c.some((v,i)=>i>0&&Math.hypot(v[0]-c[i-1][0],v[1]-c[i-1][1])<.01&&v[2]!==c[i-1][2]))reason='conflicting-coincident-heights';const segments=[];let chain=0;for(let i=1;i<c.length;i++){const a=c[i-1],b=c[i],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);if(len<.01){continue;}segments.push({a:[a[0],a[1],finite(a[2])?a[2]:null],b:[b[0],b[1],finite(b[2])?b[2]:null],dx,dy,len,s:chain});chain+=len;}
  ok(segments.length>0,'degenerate-feature');counts[reason]=(counts[reason]??0)+1;
  features.push({id:p.cleabs,reason,segments,lengthM:chain,declaredVerticalPrecisionM:finite(p.precision_altimetrique)?p.precision_altimetrique:null,declaredHorizontalPrecisionM:finite(p.precision_planimetrique)?p.precision_planimetrique:null,method:typeof p.methode_d_acquisition_altimetrique==='string'?p.methode_d_acquisition_altimetrique:null});
 }
 return {source:'cartographic-unreviewed',sourceHash:m.sha256,bbox,features,audit:{features:features.length,vertices:total,counts,rawFlags,outsideGeometryCount,outsideBoundsCount,sourceVersionKnown:false,verticalReferenceKnown:false,sourceAuthenticityCryptographicallyProven:false,coverageProven:false,roadEligibilityProven:false,productionApproved:false,target:null}};
}
