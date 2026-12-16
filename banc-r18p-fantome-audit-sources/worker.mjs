import {runStoredAudit} from './audit.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
let busy=false;
self.onmessage=async({data})=>{
 const {job,kind}=data??{};
 if(!Number.isSafeInteger(job)||kind!=='run'||busy)return;
 busy=true;const day=localDay(Date.now()),active=()=>!navigator.onLine&&localDay(Date.now())===day;
 const phase=(stage,i,n)=>{if(active())self.postMessage({job,type:'phase',stage,i,n})};
 try{
  const value=await runStoredAudit({active,phase});
  if(!active())throw Error('interrupted');
  self.postMessage({job,type:'result',value});
 }catch{self.postMessage({job,type:'error'})}
 finally{busy=false}
};
