import {createWake} from '../gps-velo-v1/gpsvelo-v1-wake.mjs';
export async function runTests(){
 const checks=[],test=async(name,f)=>{let ok=false;try{ok=(await f())===true}catch{}checks.push({name,ok})};
 function fixture({deny=false,hold=false,unsupported=false}={}){
 let time=0,visible=true,calls=0,releases=0,resolve,latest=null,id=0;const timers=new Map();
 function sentinel(){let cb;const s={released:false,addEventListener(n,f){cb=f},async release(){releases++;s.released=true;cb?.()},lose(){s.released=true;cb?.()}};latest=s;return s}
 const w=createWake({request:unsupported?undefined:async()=>{calls++;if(deny)throw Error('refus');if(hold)await new Promise(ok=>resolve=ok);return sentinel()},visible:()=>visible,now:()=>time,later:f=>{timers.set(++id,f);return id},cancel:i=>timers.delete(i)});
 return {w,calls:()=>calls,releases:()=>releases,releaseRequest:()=>resolve?.(),lose:()=>latest?.lose(),advance:n=>time+=n,hide:()=>visible=false,fire:()=>{const f=[...timers.values()];timers.clear();f.forEach(x=>x())},timers:()=>timers.size};
 }
 const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
 await test('aucune demande avant navigation',()=>{const f=fixture();return f.calls()===0&&!f.w.snapshot().held});
 await test('protection confirmée uniquement par verrou réel',async()=>{const f=fixture();await f.w.start();f.advance(2000);return f.w.snapshot().held&&f.w.snapshot().protectedMs===2000});
 await test('arrêt libère écran',async()=>{const f=fixture();await f.w.start();await f.w.stop();return f.releases()===1&&!f.w.snapshot().held&&!f.w.snapshot().cleanupNeeded});
 await test('refus explicite sans fausse protection',async()=>{const f=fixture({deny:true});await f.w.start();return f.w.snapshot().refusals===1&&!f.w.snapshot().held});
 await test('API absente sans faux état actif',async()=>{const f=fixture({unsupported:true});await f.w.start();return !f.w.snapshot().available&&!f.w.snapshot().held});
 await test('perte de verrou entraîne reprise bornée',async()=>{const f=fixture();await f.w.start();f.lose();if(f.w.snapshot().held||f.timers()!==1)return false;f.fire();await flush();return f.calls()===2&&f.w.snapshot().held});
 await test('arrêt pendant demande libère verrou tardif',async()=>{const f=fixture({hold:true});const p=f.w.start();await f.w.stop();f.releaseRequest();await p;return f.releases()===1&&!f.w.snapshot().held&&!f.w.snapshot().pending});
 await test('arrêt annule les nouvelles demandes programmées',async()=>{const f=fixture({deny:true});await f.w.start();await f.w.stop();f.fire();await flush();return f.calls()===1&&f.timers()===0});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
