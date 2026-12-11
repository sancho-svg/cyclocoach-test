import * as S from './h6g3g6-core-sim6g-store.mjs';
import * as C from './h6g3g6-core-sim6g-session.mjs';
import {input} from './h6g3g6-core-sim6g-input.mjs';
import {plan} from './h6g3g6-core-sim6g-bridge.mjs';
import {replayDB} from './h6g3g6-core-sim6g-long.mjs';
import * as B from './h6g3g6-core-sim6g-blocks.mjs';
import * as P from './h6g3g6-core-sim6g-package.mjs';
import * as Stage from './h6g3g6-core-sim6g-staged.mjs';
export const PASS='CycloCoach-SIM6G-Simulation';
export const SOURCE_PREFIX=S.DB+'.test.stream.trace.external.';
export const FILE='CycloCoach-CORE-SIM6G-sauvegarde-fictive.ccblk';
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b), packet=(at,value)=>({mode:'simulation',at,value});
export async function inspect(db,opts={}){const counts=await S.counts(db);if(!Object.values(counts).some(Boolean))return {empty:true,counts};const scan=await B.scan(db,opts);await Stage.validate(db,scan,opts);let after=null,journals=[];for(;;){const acts=await S.list(db,after,100);if(!acts.length)break;for(const a of acts){const r=await replayDB(S,db,a.id,opts);journals.push({id:a.id,samples:r.samples,gaps:r.gaps,journal:r.journal,phase:r.phase});after=a.id}}return {empty:false,scan,journals}}
export async function source({signal,progress=()=>{},analyze=async()=>null}={}){
 const name=SOURCE_PREFIX+S.uid(),src=await S.open(name);const opts={signal,progress:p=>progress(`Blocs : ${p.blocks??''} · lignes : ${p.rows??p.done??''}`),detail:p=>progress(`${p.subphase} · ${p.done??0}/${p.total??'?'}`)};let wall=1000;const scans=[],packages=[],gens=[],ids=[],journals=[];
 async function append(n){let start=wall,t=0,x=await C.command(src,(await S.state(src)).revision,'start',{wall:start,planInput:plan()}),id=x.activity.id,a=input(),c,h,g,emitted=[];ids.push(id);
 const connect=()=>{a.start(t);c=a.connect('cadence',t);h=a.connect('heart',t);g=a.connect('gps',t)};connect();
 const frame=k=>{let m=k%600;if(m===30)a.disconnect(c,t);if(m===40)c=a.connect('cadence',t);if(m<30||m>=40)a.receive(c,packet(t,m<30?80:m<55?0:m<75?90:m<150?100:90),t);if(m<45||m>=60)a.receive(h,packet(t,136),t);a.receive(g,packet(t,{grade:k%120<60?0:5,speed:k%120<60?24:18,quality:m>=65&&m<70?'bad':'good'}),t);let f=a.sample(t);t+=1000;return f};
 const cmd=async(action,extras={})=>{if(signal?.aborted)throw Error('Annulé');x=await C.command(src,x.meta.revision,action,{wall,...extras});emitted.push(...x.newNotices)};
 while(x.activity.count<n){const k=x.activity.count;if(k===60){a.suspend(t);wall=start+t;await cmd('pause');t+=10000;wall=start+t;await cmd('resume');connect()}let end=k<60?Math.min(n,60):n;let count=Math.min(120,end-k),frames=Array.from({length:count},(_,i)=>frame(k+i));wall=start+t-1000;await cmd('sample',{n:count,frames});if(k%600===60)progress(`Séance ${ids.length} : ${x.activity.count}/${n}`)}
 wall=start+t;await cmd('finish');let archived=await replayDB(S,src,id,{signal});if(archived.samples!==n||archived.gaps!==1||!eq(archived.journal,emitted)||archived.phase!=='ended')throw Error('Scénario de coffre incohérent');journals.push(archived);wall+=1000;
 let scan=await B.scan(src,opts);await Stage.validate(src,scan,opts);return scan;
 }

 try{await append(120);await append(600);const before=await inspect(src,opts);const history=await analyze(src);const pkg=await P.create(src,PASS,PASS,opts);const after=await inspect(src,opts);if(!eq(before,after)||pkg.metrics.manifestSha256!==before.scan.manifestSha256||pkg.metrics.chainEnd!==before.scan.chainEnd)throw Error('Source ou sauvegarde incohérente');return {blob:pkg.blob,report:{bank:'CORE-SIM6G',role:'source',mode:'simulation',file:FILE,metrics:pkg.metrics,source:before,sourceUnchanged:true,history}}}finally{src.close();await S.drop(name)}
}
export async function cleanupSource(){for(const x of await indexedDB.databases())if(x.name?.startsWith(SOURCE_PREFIX))await S.drop(x.name)}
