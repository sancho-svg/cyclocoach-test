import {readFile,stat} from 'node:fs/promises';
import {inspectFit} from './fit-energy.mjs';
import {inventory,totals} from './bilan.mjs';

const paths=process.argv.slice(2);
if(!paths.length||paths.length>300)throw Error('Usage: node audit.mjs fichier.fit [...] (maximum 300)');
const files=[];let rejected=0;
for(const path of paths){
 try{
  const s=await stat(path);
  if(!s.isFile()||s.size>8*1024*1024)throw Error('size');
  const bytes=await readFile(path);
  files.push(await inspectFit(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)));
 }catch{rejected++}
}
const items=inventory(files);
console.log(JSON.stringify({files:paths.length,rejected,distinctBytes:new Set(files.map(x=>x.raw)).size,
 groups:items.length,grouped:files.length-items.length,byKind:totals(items)},null,2));
if(rejected)process.exitCode=1;
