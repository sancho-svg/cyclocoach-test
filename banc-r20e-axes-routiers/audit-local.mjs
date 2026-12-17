// Local file audit only; does not output coordinates, route details, or publish anything.
import fs from 'node:fs/promises';
import {bindRoadCandidates} from './graph-link.mjs';
import {MAX_BYTES} from './source.mjs';
async function bounded(path,max){const info=await fs.stat(path);if(!info.isFile()||info.size>max)throw Error('input-size-limit');return fs.readFile(path,'utf8');}
const [source,manifest,...packs]=process.argv.slice(2);
if(!source||!manifest||!packs.length||packs.length>16)throw Error('usage: audit-local.mjs source.json manifest.json pack.ccmap.json [...]');
const sizes=await Promise.all(packs.map(p=>fs.stat(p)));if(sizes.some(p=>!p.isFile())||sizes.reduce((n,p)=>n+p.size,0)>32*1024*1024)throw Error('graph-pack-budget');
const result=await bindRoadCandidates(await bounded(source,MAX_BYTES),JSON.parse(await bounded(manifest,32768)),await Promise.all(packs.map(p=>bounded(p,16*1024*1024))));
console.log(JSON.stringify({sourceHash:result.sourceHash,sourceAudit:result.sourceAudit,graphAudit:result.graphAudit},null,2));
