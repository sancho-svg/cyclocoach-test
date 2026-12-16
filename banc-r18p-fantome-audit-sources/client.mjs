export function createReader({onPhase=()=>{},onTick=()=>{}}={}){
 let worker=null,pending=null,seq=0;
 function clear(){worker?.terminate();worker=null;const p=pending;pending=null;if(p){clearInterval(p.timer);p.reject(Error('interrupted'))}}
 function run(kind,id){
  if(pending)return Promise.reject(Error('busy'));
  if(navigator.onLine||document.hidden)return Promise.reject(Error('offline-required'));
  return new Promise((resolve,reject)=>{
   const job=++seq,start=performance.now();let last=start;
   const finish=(error,value)=>{const p=pending;if(!p||p.job!==job)return;clearInterval(p.timer);pending=null;if(error){worker?.terminate();worker=null;reject(error)}else resolve(value)};
   try{
    if(!worker)worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{
     if(data?.job!==job||pending?.job!==job)return;
     if(data.type==='phase'){last=performance.now();onPhase(data.stage,data.i,data.n)}
     if(data.type==='result')finish(null,data.value);
     if(data.type==='error')finish(Error('read-refused'));
    };
    worker.onerror=()=>finish(Error('worker-error'));
    worker.onmessageerror=()=>finish(Error('worker-message-error'));
    const timer=setInterval(()=>{const now=performance.now();if(now-last>300000||now-start>1200000){finish(Error('timeout'));return}onTick(Math.floor((now-start)/1000))},1000);
    pending={job,timer,reject};onPhase('demarrage');worker.postMessage({job,kind,id});
   }catch(e){if(pending)finish(e);else{worker?.terminate();worker=null;reject(e)}}
  })
 }
 return {run:()=>run('run'),prepare:id=>run('prepare',id),clear};
}
