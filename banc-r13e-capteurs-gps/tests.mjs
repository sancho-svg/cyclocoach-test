import {sensorIndicator,createSensorControls} from './indicators.mjs';
export async function runTests(){
 const checks=[],test=async(name,fn)=>{let ok=false;try{ok=(await fn())===true}catch{}checks.push({name,ok})};
 const v={linked:true,valid:true,value:92};
 await test('GATT absent prioritaire',()=>sensorIndicator('cadence',{...v,linked:false},{live:true}).status==='disconnected');
 await test('mesure valide réelle',()=>sensorIndicator('cadence',v,{live:true}).valid);
 await test('simulation jamais verte',()=>!sensorIndicator('cadence',v).valid&&sensorIndicator('cadence',v).status==='simulated');
 await test('roue libre liée sans mesure',()=>sensorIndicator('cadence',{linked:true,valid:false,detail:'aucun tour récent'},{live:true}).status==='waiting');
 await test('mesure périmée sans déconnexion',()=>sensorIndicator('heart',{linked:true,valid:false,detail:'signal perdu'},{live:true}).status==='waiting');
 await test('mesure invalide non verte',()=>!sensorIndicator('heart',{...v,value:NaN},{live:true}).valid);
 await test('cadence hors plage',()=>sensorIndicator('cadence',{...v,value:0},{live:true}).status==='waiting');
 await test('FC hors plage',()=>sensorIndicator('heart',{...v,value:251},{live:true}).status==='waiting');
 await test('attente reconnexion prioritaire',()=>sensorIndicator('heart',v,{live:true,pending:true}).status==='connecting');
 await test('arrêt prioritaire',()=>sensorIndicator('heart',v,{live:true,pending:true,active:false}).status==='stopped');
 function fixture(safe=true){let a={linked:false,valid:false},b={...v},calls=0,other=0,resolve,signal;const ports={cadence:{view:()=>a,reconnect:s=>{calls++;signal=s;return new Promise(ok=>resolve=ok)}},heart:{view:()=>b,reconnect:async()=>{other++;return 'failed'}}};const m=createSensorControls({ports,live:true,isSafeStop:()=>safe});return {m,calls:()=>calls,other:()=>other,signal:()=>signal,done:(x='ok',next=v)=>{a=next;resolve(x)},setA:x=>a=x}}
 await test('appui ciblé ne touche pas le cœur',async()=>{const f=fixture(),p=f.m.press('cadence');if(f.m.snapshot().cadence.status!=='connecting'||!f.m.snapshot().heart.valid)return false;f.done();return await p==='measured'&&f.calls()===1&&f.other()===0});
 await test('double appui neutralisé',async()=>{const f=fixture(),p=f.m.press('cadence');const x=await f.m.press('cadence');f.done();await p;return x==='busy'&&f.calls()===1});
 await test('appui connecté ouvre détail',async()=>{const f=fixture();return await f.m.press('heart')==='detail'&&f.other()===0});
 await test('pas de commande en mouvement',async()=>{const f=fixture(false);return await f.m.press('cadence')==='safe-stop-required'&&f.calls()===0});
 await test('liaison sans notification en attente',async()=>{const f=fixture(),p=f.m.press('cadence');f.done('ok',{linked:true,valid:false});return await p==='waiting'&&f.m.snapshot().cadence.status==='waiting'});
 await test('permission nécessaire explicite',async()=>{const f=fixture(),p=f.m.press('cadence');f.done('permission-required',{linked:false});return await p==='permission-required'});
 await test('délai dépassé explicite',async()=>{const f=fixture(),p=f.m.press('cadence');f.done('timeout',{linked:false});return await p==='timeout'});
 await test('annulation bloque doublons jusqu’au règlement natif',async()=>{const f=fixture(),p=f.m.press('cadence');if(!f.m.cancel('cadence')||!f.signal().aborted||await f.m.press('cadence')!=='busy')return false;f.done('failed',{linked:false});return await p==='cancelled'&&f.m.snapshot().cadence.lastResult==='cancelled'});
 await test('fin navigation interdit relance',async()=>{const f=fixture(),p=f.m.press('cadence');f.m.stop();f.done();return await p==='cancelled'&&await f.m.press('cadence')==='inactive'&&f.m.snapshot().heart.status==='stopped'});
 await test('perte de fraîcheur réévaluée sans action',()=>{const f=fixture();f.setA(v);if(!f.m.snapshot().cadence.valid)return false;f.setA({linked:true,valid:false});return !f.m.snapshot().cadence.valid&&f.m.snapshot().heart.valid});
 await test('diagnostic sans valeurs ni identifiants',()=>{const f=fixture();return !JSON.stringify(f.m.snapshot()).includes('"value"')&&!JSON.stringify(f.m.snapshot()).includes('"device"')});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
