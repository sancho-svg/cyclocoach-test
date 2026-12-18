import {verifyLatest} from './lecture.mjs';
self.onmessage=async e=>{
 if(e.data!=='R21M-READ')return;
 let stage='HISTORIQUE';
 try{
  const result=await verifyLatest(s=>{stage=s;self.postMessage({step:s})});
  self.postMessage({result});
 }catch(e){
  self.postMessage({error:['MODIFIE','DECALAGE','DOUBLON','HISTORIQUE','COPIE'].includes(e.message)?e.message:stage});
 }
};
