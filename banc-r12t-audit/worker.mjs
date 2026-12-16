import {auditGaps} from './batch.mjs';
import {runBatchTests} from './tests.mjs';
self.onmessage=e=>{try{if(e.data?.tests===true){self.postMessage({ok:true,tests:runBatchTests()});return}self.postMessage({ok:true,result:auditGaps(e.data?.item,e.data?.elements)})}catch{self.postMessage({ok:false,code:'audit-error'})}};
