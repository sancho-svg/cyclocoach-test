let used=false;
self.onmessage=async({data})=>{
 if(used||data?.type!=='audit')return;used=true;
 try{const {parseToken}=await import('./delta-proof.mjs'),prior=parseToken(data.token);if(!prior)throw Error('TOKEN');
 const {auditDelta}=await import('./delta-reader.mjs');const r=await auditDelta(prior,(phase,n,total)=>self.postMessage({type:'progress',phase,n,total}));self.postMessage({type:'result',...r});
 }catch{self.postMessage({type:'result',status:'REVIEW'})}
};
