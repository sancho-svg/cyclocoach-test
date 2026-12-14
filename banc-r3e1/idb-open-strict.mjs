// R3 local candidate. Only explicitly named fixture databases, no enumeration/deletion.
export function openStrict(factory,name,{intent,allowed,stores}){
 if(typeof factory?.open!=='function'||typeof allowed!=='function'||!allowed(name)||!['create','existing'].includes(intent)||!Array.isArray(stores)||!stores.length||new Set(stores).size!==stores.length)throw Error('Ouverture fictive non autorisée');
 return new Promise((resolve,reject)=>{
  let r,settled=false,created=false,failure;
  const rejectOnce=e=>{if(!settled){settled=true;reject(e)}};
  try{r=factory.open(name)}catch(e){rejectOnce(e);return}
  r.onupgradeneeded=e=>{
   try{
    if(settled||intent!=='create'||e.oldVersion!==0||e.newVersion!==1)throw Error('Création exclusive ou ouverture existante refusée');
    for(const store of stores)r.result.createObjectStore(store);
    created=true;
   }catch(err){failure=err;try{r.transaction.abort()}catch(e){rejectOnce(e)}}
  };
  r.onblocked=()=>rejectOnce(Error('Ouverture bloquée'));
  r.onerror=()=>rejectOnce(failure??r.error??Error('Ouverture refusée'));
  r.onsuccess=()=>{
   const db=r.result;
   if(settled){db.close();return}
   if((intent==='create')!==created||db.version!==1||db.objectStoreNames.length!==stores.length||stores.some(s=>!db.objectStoreNames.contains(s))){db.close();rejectOnce(Error('Destination déjà existante ou schéma incompatible'));return}
   settled=true;resolve(db);
  };
 });
}
