// R13F: single-owner adapter for G4 handshakes. All connections explicitly authorized.
import {AutoChannel,SerialGate,readRoles,findKnown} from '../terrain-guide-g4/h6g3g6c861-v4f-core.mjs';
import {acquireLease} from '../terrain-guide-g4/unified.mjs';
const roles=['cadence','heart'],delays=[3000,8000,15000,60000,120000,300000];
export function createOwner({devices,lease,clock=()=>performance.now(),makeChannel=(kind,gate)=>new AutoChannel(kind,{gate,clock}),makeGate=()=>new SerialGate()}){
 if(!lease||typeof lease.release!=='function')throw Error('lease-required');
 const gate=makeGate(),channels={},slots={},ports={};let active=true,stopTask=null;
 for(const k of roles){
  channels[k]=makeChannel(k,gate);
  slots[k]={device:devices[k]??null,task:null,ctl:null,failures:0,next:0,owned:false,result:null};
 }
 if(slots.cadence.device&&slots.cadence.device===slots.heart.device)throw Error('duplicate-device');
 function view(k){
  const s=slots[k],c=channels[k],v=s.owned?c.view():{linked:false,valid:false,value:null};
  return {...v,connecting:active&&!!s.task,result:s.result};
 }
 function connect(k,signal){
  const s=slots[k],c=channels[k];
  if(!active||signal?.aborted)return Promise.resolve('cancelled');
  if(s.task)return s.task;
  if(!s.device)return Promise.resolve('permission-required');
  if(view(k).linked)return Promise.resolve('linked');
  const ctl=new AbortController();s.ctl=ctl;
  const abort=()=>ctl.abort();signal?.addEventListener('abort',abort,{once:true});
  if(signal?.aborted)ctl.abort();
  // Native GATT operations retain the gate until actually settled, even after cancellation.
  const task=gate.run(async()=>{
   if(!active||ctl.signal.aborted)return 'cancelled';
   if(!s.owned&&s.device.gatt.connected)return 'external-link';
   c.clean();c.device=s.device;s.owned=true;
   const ok=await c.handshake(s.device,ctl.signal);
   if(!active||ctl.signal.aborted){c.clean();s.owned=false;return 'cancelled'}
   if(!ok){s.owned=false;return 'failed'}
   return view(k).linked?'linked':'failed';
  },ctl.signal).then(result=>{
   s.result=result===false?'cancelled':result;
   if(s.result==='linked'){s.failures=0;s.next=0}
   else{s.next=clock()+delays[Math.min(s.failures++,delays.length-1)]}
   return s.result;
  }).catch(()=>{if(s.owned){c.clean();s.owned=false}s.result='failed';s.next=clock()+delays[Math.min(s.failures++,delays.length-1)];return 'failed'})
  .finally(()=>{signal?.removeEventListener('abort',abort);if(s.task===task){s.task=null;s.ctl=null}});
  s.task=task;return task;
 }
 for(const k of roles)ports[k]={view:()=>view(k),reconnect:signal=>connect(k,signal)};
 function tick(){
  if(!active)return;
  for(const k of roles){const s=slots[k];if(s.device&&!s.task&&!view(k).linked&&clock()>=s.next)void connect(k)}
 }
 function stop(){
  if(stopTask)return stopTask;
  active=false;
  for(const k of roles)slots[k].ctl?.abort();
  stopTask=Promise.allSettled(roles.map(k=>slots[k].task)).then(()=>{
   for(const k of roles){if(slots[k].owned)channels[k].clean();slots[k].owned=false}
   lease.release();
  });return stopTask;
 }
 return {ports,tick,stop,summary:()=>({active,pending:roles.filter(k=>!!slots[k].task).length,roles:Object.fromEntries(roles.map(k=>[k,{authorized:!!slots[k].device,linked:view(k).linked,valid:view(k).valid,result:slots[k].result}]))})};
}
export async function openAuthorizedOwner({bluetooth,storage,locks,...options}){
 if(typeof bluetooth?.getDevices!=='function')throw Error('authorization-unavailable');
 const lease=await acquireLease(locks);
 try{const saved=readRoles(storage),list=await bluetooth.getDevices(),devices=Object.fromEntries(roles.map(k=>[k,findKnown(list,saved[k])]));
 return createOwner({...options,devices,lease})
 }catch(e){lease.release();throw e}
}
