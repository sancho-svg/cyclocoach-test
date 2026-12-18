let used=false;
self.onmessage=async({data})=>{
 if(used||data?.type!=='export')return;used=true;
 try{const {buildPatch}=await import('./patch-source.mjs'),{seal,unseal,digest,serialize}=await import('./patch-bundle.mjs');const p=await buildPatch(),blob=await seal(p,data.pass),q=await unseal(blob,data.pass);
 if(await digest(serialize(p))!==await digest(serialize(q)))throw Error('VERIFY');self.postMessage({type:'result',status:'OK',blob});
 }catch(e){self.postMessage({type:'result',status:e?.message==='SCOPE'?'SCOPE':'REVIEW'})}
};
