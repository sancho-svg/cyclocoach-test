// Node 18+ local execution. No external package, no network, no writes.
import {readFile,stat} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';
import {reviewTerrain,JSON_LIMIT,FIT_LIMIT} from './review.mjs';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
async function read(path,max){const info=await stat(path);if(!info.isFile()||info.size>max)throw Error('Fichier invalide ou trop volumineux');const b=await readFile(path);if(b.length>max)throw Error('Fichier trop volumineux');return b;}
try{const [json,fit,...extra]=process.argv.slice(2);if(!json||extra.length)throw Error('Usage : node review-cli.mjs diagnostic.json [sortie.fit]');const data=await read(json,JSON_LIMIT),bytes=fit?new Uint8Array(await read(fit,FIT_LIMIT)):null;console.log(JSON.stringify(await reviewTerrain(data.toString('utf8'),bytes),null,2));}catch(e){console.error(String(e?.message??e));process.exitCode=1;}
