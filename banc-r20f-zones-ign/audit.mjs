// Exécution locale uniquement, les coordonnées restent en mémoire, sortie agrégée.
import fs from 'node:fs/promises';
import {join} from 'node:path';
import {readFIT,records} from '../fit.mjs';
import {auditBatch} from './replay.mjs';
const [src,map,fit]=process.argv.slice(2);
if(!src||!map||!fit)throw Error('usage: node audit.mjs dossier-pages dossier-paquets sortie.fit');
async function load(path,limit){
 const info=await fs.stat(path);
 if(!info.isFile()||info.size>limit)throw Error('file-budget');
 return fs.readFile(path);
}
const mb=1024**2;
const manifest=JSON.parse(await load(join(src,'hashes.json'),128*1024));
if(!Array.isArray(manifest)||manifest.length<1||manifest.length>64)throw Error('source-count');
const pages=[];let total=0;
for(const {url,sha256} of manifest){
 const start=new URL(url).searchParams.get('STARTINDEX');
 if(!/^(0|[1-9]\d{0,5})$/.test(start))throw Error('offset');
 const b=await load(join(src,'page-'+start+'.json'),16*mb);
 if((total+=b.length)>96*mb)throw Error('source-budget');
 pages.push({url,sha256,raw:new TextDecoder('utf-8',{fatal:true}).decode(b)});
}
const packs=[];total=0;
for(const n of (await fs.readdir(map)).filter(n=>n.endsWith('.ccmap.json')).sort()){
 const b=await load(join(map,n),16*mb);
 if(packs.length>=16||(total+=b.length)>32*mb)throw Error('pack-budget');
 packs.push(new TextDecoder('utf-8',{fatal:true}).decode(b));
}
const f=await load(fit,8*mb);
const rows=records(readFIT(f.buffer.slice(f.byteOffset,f.byteOffset+f.length)));
console.log(JSON.stringify(await auditBatch(pages,packs,rows),null,2));
