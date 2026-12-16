// Dedicated offline read worker. Never performs a network request or writes an original.
import {createInventorySession} from '../banc-r18n-fantome-lecture-worker/session.mjs';
import {preparePrivateReview} from '../banc-r18k-fantome-preparation-locale/prepare.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const session=createInventorySession();let busy=false;
self.onmessage=async({data})=>{
 const {job,kind,id}=data??{};
 if(!Number.isSafeInteger(job)||!['run','prepare'].includes(kind)||busy)return;
 busy=true;const day=localDay(Date.now()),active=()=>!navigator.onLine&&localDay(Date.now())===day;
 const phase=(stage,i,n)=>{if(active())self.postMessage({job,type:'phase',stage,i,n})};
 const progress=(i,n)=>phase('inventaire',i,n);
 try{
  if(!active())throw Error('offline-required');
  let value;
  if(kind==='run'){
   const r=await session.review({explicit:true,active,progress,phase});
   value={summary:r.summary,candidates:r.privateReview?.candidates??[]};
  }else{
   const original=await session.resolve(id,{explicit:true,active,progress,phase});
   phase('trace');
   value=await preparePrivateReview(original,{active});
  }
  if(!active())throw Error('interrupted');
  self.postMessage({job,type:'result',value});
 }catch(e){session.clear();self.postMessage({job,type:'error'});}
 finally{busy=false}
};
