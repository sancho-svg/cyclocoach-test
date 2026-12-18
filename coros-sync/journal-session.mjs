// R21N: experimental metadata journal, NOT a credential store or OAuth transport.
// Adapter contract: exclusive(job) serializes ALL operations (including recovery),
// read() returns the last record or null, compareAndSet(expectedRevision, record)
// atomically commits or returns false. Never use these functions with live tokens.
import {initial,decide} from './session.mjs';
const schema='R21N-session-journal-v1';
const keys=['accessUntil','at','generation','phase','refreshUntil'];
const phases=['off','ended','uncertain','connecting','ready','reading','rotating'];
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const clean=s=>s&&Object.keys(s).sort().join()===keys.join()&&phases.includes(s.phase)&&
 ['at','generation','accessUntil','refreshUntil'].every(k=>nat(s[k]))&&
 (['ready','reading','rotating'].includes(s.phase)?
  s.accessUntil>0&&s.refreshUntil>0:s.accessUntil===0&&s.refreshUntil===0);
const valid=r=>r&&Object.keys(r).sort().join()==='revision,schema,state'&&
 r.schema===schema&&nat(r.revision)&&clean(r.state);
const blocked=action=>({action});
function checked(state){if(!clean(state))throw Error('state');return state}
function recover(state,now){
 if(!nat(now)||now<state.at)return {action:'CHECK_CLOCK',state};
 if(state.phase==='reading')return {action:'LOCAL_ONLY',state:checked({...state,phase:'ready',at:now,generation:state.generation+1})};
 if(['connecting','rotating'].includes(state.phase))return {action:'REVIEW',state:checked({...initial(),phase:'uncertain',at:now,generation:state.generation+1})};
 return {action:state.phase==='uncertain'?'REVIEW':'NONE',state};
}
export function journal(adapter){
 async function transition(transform){
  try{
    const stored=await adapter.read();
    if(stored!==null&&!valid(stored))return blocked('STORAGE_REVIEW');
    const before=stored??{schema,revision:0,state:initial()};
    const result=transform(before.state);
    checked(result.state);
    if(same(result.state,before.state))return result;
    if(before.revision===Number.MAX_SAFE_INTEGER)return blocked('STORAGE_REVIEW');
    const next={schema,revision:before.revision+1,state:result.state};
    if(await adapter.compareAndSet(stored?.revision??null,next)!==true)return blocked('STORAGE_REVIEW');
    if(!same(await adapter.read(),next))return blocked('STORAGE_REVIEW');
    return result;
  }catch{return blocked('STORAGE_REVIEW')}
 }
 async function apply(transform){
  try{return await adapter.exclusive(()=>transition(transform))}catch{return blocked('STORAGE_REVIEW')}
 }
 return Object.freeze({
  // Only after acquiring the exclusive lock and proving there is no active
  // operation in this tab or another tab. Read interruptions use a new generation.
  recover:now=>apply(s=>recover(s,now)),
  step:(event,now)=>apply(s=>decide(s,event,now)),
  // Fixture orchestration: hold the shared lock for the entire simulated operation.
  // Never send real requests here: completion is metadata-only, not a token commit.
  async simulateOpen(event,clock,fixture){
   try{return await adapter.exclusive(async()=>{
    if(!['OPEN','MANUAL'].includes(event.type))return blocked('STORAGE_REVIEW');
    const start=await transition(s=>decide(s,event,clock()));
    if(!['READ','ROTATE'].includes(start.action))return start;
    let end;
    try{end=await fixture(start.action,start.state.generation)}catch{}
    const allowed=start.action==='READ'?['DONE','DENIED','INTERRUPTED']:['ROTATED','INVALID_GRANT','INTERRUPTED'];
    if(!allowed.includes(end?.type)||end.generation!==start.state.generation)
     end={type:'INTERRUPTED',generation:start.state.generation};
    return transition(s=>decide(s,end,clock()));
   })}catch{return blocked('STORAGE_REVIEW')}
  }
 });
}
