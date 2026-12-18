let started=false;
self.onmessage=async({data})=>{
 if(started||data?.type!=='audit')return;started=true;let phase='LOAD';
 try{const {audit}=await import('./audit.mjs');const r=await audit(p=>{phase=p;self.postMessage({type:'progress',phase:p})});self.postMessage({type:'result',status:'OK',...r})}
 catch{self.postMessage({type:'result',status:'REVIEW-'+phase})}
};
