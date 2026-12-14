import {webcrypto} from 'node:crypto';
import {runBinaryTests} from './binary-tests.mjs';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const r=await runBinaryTests();console.log(JSON.stringify(r,null,2));if(r.passed!==r.total)process.exitCode=1;
