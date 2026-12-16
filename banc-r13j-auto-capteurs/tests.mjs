import {mountSensors} from './sensor-panel.mjs';
export async function runTests(){
 const checks=[],test=async(name,f)=>{let ok=false;try{ok=(await f())===true}catch{}checks.push({name,ok})};
 function fixture({allowed=true,fail=false,hold=false}={}){
 let eligible=allowed,opens=0,stops=0,ticks=0,confirms=0,resolve,finish;
 const elements=new Map(),node=()=>({dataset:{},disabled:false,hidden:false,textContent:'',querySelector:()=>({textContent:''}),setAttribute(){}});
 const document={getElementById(id){if(!elements.has(id))elements.set(id,node());return elements.get(id)}};
 const owner={ports:Object.fromEntries(['cadence','heart'].map(k=>[k,{view:()=>({linked:true,valid:true,value:90})}])),tick(){ticks++},stop:async()=>{stops++},summary:()=>({active:true})};
 const m=mountSensors({document,allowed:()=>eligible,confirmStop:()=>{confirms++;return true},open:async()=>{opens++;if(fail)throw Error('refused');if(hold)await new Promise(ok=>resolve=ok);return owner}});
 return {m,document,opens:()=>opens,stops:()=>stops,ticks:()=>ticks,confirms:()=>confirms,setAllowed:x=>eligible=x,release:()=>resolve?.()};
 }
 const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
 await test('aucune ouverture avant préparation',async()=>{const f=fixture({allowed:false});f.m.tick();await flush();return f.opens()===0});
 await test('ouverture automatique unique sans dialogue',async()=>{const f=fixture();f.m.tick();f.m.tick();await flush();f.m.tick();return f.opens()===1&&f.confirms()===0&&f.m.summary().active});
 await test('échec sans répétition automatique',async()=>{const f=fixture({fail:true});f.m.tick();await flush();f.m.tick();await flush();return f.opens()===1&&!f.m.summary().active});
 await test('arrêt volontaire empêche reprise automatique',async()=>{const f=fixture();f.m.tick();await flush();await f.m.stop();f.m.tick();await flush();return f.opens()===1&&f.stops()===1&&!f.m.summary().active});
 await test('réactivation manuelle possible',async()=>{const f=fixture();f.m.tick();await flush();await f.m.stop();f.document.getElementById('sensor-enable').onclick();await flush();return f.opens()===2&&f.confirms()===1&&f.m.summary().active});
 await test('arrêt pendant ouverture native libère résultat tardif',async()=>{const f=fixture({hold:true});f.m.tick();await flush();await f.m.stop();f.release();await flush();return f.stops()===1&&!f.m.summary().active&&!f.m.summary().opening});
 await test('page indisponible arrête propriétaire et ne relance pas',async()=>{const f=fixture();f.m.tick();await flush();f.setAllowed(false);f.m.tick();await flush();f.setAllowed(true);f.m.tick();await flush();return f.opens()===1&&f.stops()===1&&!f.m.summary().active});
 await test('ouverture tardive après préparation',async()=>{const f=fixture({allowed:false});f.m.tick();f.setAllowed(true);f.m.tick();await flush();return f.opens()===1&&f.m.summary().active});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
