// R5: local read-only FIT provenance. No write, link, scoring or training decision.
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
const require=(x,m)=>{if(!x)throw Error(m)};
const integer=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
export const MAX_BYTES=8*1024*1024;
export async function inspectLocalFit(bytes,{active=()=>true}={}){
 require(bytes instanceof Uint8Array&&bytes.length<=MAX_BYTES&&bytes.length>=14,'Taille FIT hors périmètre pilote');
 const guard=()=>require(active(),'Lecture interrompue');guard();const raw=bytes.slice().buffer,env=checkEnvelope(raw),m=readFIT(raw),rs=records(m),sessions=m.filter(x=>x.global===18);
 require(sessions.length===1&&rs.length>0,'Une session avec relevés requise');const s=sessions[0].fields;
 require(s[5]===2&&integer(s[2],0,0x7fffffff)&&integer(s[7],1000,86400000)&&integer(s[8],1,s[7]),'Session cycliste ou durée non qualifiable');
 const start=s[2],end=start+Math.ceil(s[7]/1000);let last=-1,missing=0,duplicates=0;
 for(const row of rs){if(row.time===null){missing++;continue}require(integer(row.time,start,end)&&row.time>=last,'Chronologie FIT incohérente');if(row.time===last)duplicates++;last=row.time;}
 require(last!==-1,'Aucun relevé horodaté');const type=classifyActivity(m).type;
 const sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))].map(x=>x.toString(16).padStart(2,'0')).join('');guard();
 return {schema:'R5-fit-preview-v1',scope:'local-read-only',sha256,crcVerified:env.crcVerified,kind:type,startMs:(start+631065600)*1000,endMs:(start+631065600)*1000+s[7],elapsedSeconds:s[7]/1000,timerSeconds:s[8]/1000,recordCount:rs.length,missingTime:missing,duplicates,distanceMeters:integer(s[9],0,300000000)?s[9]/100:null,metadataSource:'decoded-fit',associationAuthorized:false,phaseAttributionAuthorized:false,officialScore:null,learningEligible:false,persisted:false};
}
