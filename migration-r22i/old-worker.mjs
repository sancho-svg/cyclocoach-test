let used=false;
self.onmessage=async({data})=>{
 if(used||data?.type!=='audit')return;used=true;
 try{
  const {auditOld}=await import('./old-reader.mjs');
  const r=await auditOld((phase,n,total)=>self.postMessage({type:'progress',phase,n,total}));self.postMessage({type:'result',status:'OK',...r});
 }catch{self.postMessage({type:'result',status:'REVIEW'})}
};
