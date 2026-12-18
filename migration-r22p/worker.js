let started=false;
self.onmessage=async({data})=>{
 if(started||data?.type!=='audit')return;started=true;let phase='LOAD';
 try{const m=await import('./audit.mjs');const r=await m.audit(p=>{phase=p;self.postMessage({type:'progress',phase:p})});self.postMessage({type:'result',code:m.line(r)})}
 catch{self.postMessage({type:'result',code:'R22P · REVIEW-'+phase+' · NON-ACTIVE'})}
};
