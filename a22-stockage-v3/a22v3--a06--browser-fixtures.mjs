import {createSessionCoach} from './a22v3--a06--session-coach-archive.mjs';
const load=f=>import('./a22v3--historique--'+f);
const bleDeps=await load('h6g3g6c861-v4f-readers.mjs');
const gpsDeps={...await load('h6g3g6c732-gps.mjs'),...await load('h6g3g6c732-motion.mjs')};
const {eligible}=await load('h6g3g6-core-sim6r-voice.mjs');
const {targetKey,correction}=await load('h6g3g6-core-sim6r-core.mjs');
const {createMatcher,point}=await load('h6g3g6c74-match.mjs');
const range=await load('h6g3g6-core-sim6r-range.mjs');
const {controller}=await load('h6g3g6-core-sim6r-integrated.mjs');
const {profile,speedModel}=await load('h6g3g2-profile.mjs');
const {distance}=await load('h6g3g1-routes.mjs');
const map=await load('h6g3g6c44-map.mjs');
const {model}=await load('h6g3g6c453-nav.mjs');
const maneuvers=await load('h6g3g6c45-manoeuvres.mjs');
const local=await load('h6g3g6c45-local.mjs');
const {direction}=local;
const {startReturn}=await load('h6g3g6c453-nav.mjs');
const coords=await load('h6g3g6c45-reroute.mjs');
const navigationDeps={...map,...maneuvers,...local,...coords,model,direction,startReturn};
const options={mode:'simulation',interconnectionDeps:{bleDeps,gpsDeps,voiceDeps:{eligible,targetKey,correction},createMatcher},range,controller,profile,speedModel,distance,navigationDeps};
const config={scenarioOnline:false,browserOnline:false,serviceReachable:false,consent:false,localMap:true,storageOK:true,battery:80,safe:true,localAudioReady:true};
const p=(x,y)=>{const a=point(x,y);return {lat:a.latitude,lon:a.longitude,ele:100+y*.05}};
function fixture({side='left',branch=true,restriction=false,barrier=false,blocked=false,unnamed=false,same=false,straight=false}={}){
 const sign=side==='left'?-1:1, q=(x,y)=>p(x,y), nodes=[[0,0],[0,500],[sign*400,500],[-sign*400,500],[0,800]].map(([x,y],i)=>({type:'node',id:i+1,...q(x,y)}));
 const way=(id,ns,name,tag={})=>({type:'way',id,nodes:ns,tags:{highway:'residential',surface:'asphalt',...(name?{name}:{}),...tag}});
 const elements=[...nodes,way(11,[1,2],'A'),way(12,[2,3],unnamed?null:same?'A':'B',blocked?{oneway:'-1'}:{}),...(branch?[way(13,[2,4],'C')]:[]),...(straight?[way(14,[2,5],'D')]:[])];
 if(restriction)elements.push({type:'relation',id:100,tags:{type:'restriction',restriction:'no_left_turn'},members:[{type:'way',ref:11,role:'from'},{type:'node',ref:2,role:'via'},{type:'way',ref:12,role:'to'}]});
 if(barrier)nodes[1].tags={barrier:'gate'};
 const points=[...Array.from({length:6},(_,i)=>q(0,i*100)),...Array.from({length:4},(_,i)=>straight?q(0,500+(i+1)*75):q(sign*(i+1)*100,500))];
 const item={type:'trace',segments:[points]};
 return {mode:'simulation',origin:'fixture-local-road-map',points:points.map(p=>({latitude:p.lat,longitude:p.lon,ele:p.ele})),records:map.planMap(item).zones.map(z=>({zoneId:z.id,bytes:1000,raw:{elements}}))};
}
const base=1700000000000;
const deps=Object.fromEntries(await Promise.all(['history','performance','learning','load','volume','progression','profile'].map(async k=>[k,await load('h6g3g6-core-sim6r-'+k+'.mjs')])));
const make=()=>createSessionCoach({mode:'simulation',assemblyOptions:options,...deps});
const meta=(id='fixture-1',day='2026-12-08')=>({mode:'simulation',id,createdAt:Date.parse(day+'T08:00:00Z')});
const close=(c,actualSeconds=null,rpe=null)=>c.close({mode:'simulation',actualSeconds,rpe});
function init(c=make(),m=meta(),patch={}){const a=c.open(m,0,{...config,...patch});a.setGuidedProfile(0,fixture({straight:true}));return {c,a,g:a.connectGps(0),b:a.connectBle(0,'cadence'),h:a.connectBle(0,'heart'),id:0,rev:0,ticks:0};}
function feed(x,i,{cad=true,heart=true,gps=true,north=100+i*6,bpm=130}={}){const t=i*1000;if(cad){x.rev++;x.ticks=(x.ticks+683)%65536;let v=new DataView(new ArrayBuffer(5));v.setUint8(0,2);v.setUint16(1,x.rev,true);v.setUint16(3,x.ticks,true);x.a.receiveBle(t,x.b,{mode:'simulation',id:i+1,receivedAt:t,frame:v});}if(heart){const v=new DataView(new Uint8Array([0,bpm]).buffer);x.a.receiveBle(t,x.h,{mode:'simulation',id:i+1,receivedAt:t,frame:v});}if(gps)x.a.receiveGps(t,x.g,{mode:'simulation',id:i+1,receivedAt:t,wallAtReceipt:base+t,position:{timestamp:base+t,coords:{...point(0,north),accuracy:.5,altitude:123,altitudeAccuracy:1,speed:5}}});return x.a.step(t);}
function ride(c=make(),m=meta(),end=50){const x=init(c,m);for(let i=0;i<=end;i++)feed(x,i);x.a.stop(end*1000);return {x,s:close(c,end,3)};}
const request=(patch={})=>({input:{mode:'simulation',week:'2026-12-14',available:[1,3,6],weeklyBaseline:999,fatigue:1,sensations:'bonnes',previousDayRode:false,alert:false},completeWeeks:['2026-11-16','2026-11-23','2026-11-30','2026-12-07'],options:{cycleWeek:1,goalKm:100,goalGain:1500,eventDate:null,cancelDay:null},...patch});

export {make,ride,meta,init,feed,request,close,deps,load};
