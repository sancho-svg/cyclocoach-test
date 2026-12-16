import {auditGaps} from './batch.mjs';
self.onmessage=e=>{try{self.postMessage({ok:true,result:auditGaps(e.data?.item,e.data?.elements)})}catch{self.postMessage({ok:false,code:'audit-error'})}};
