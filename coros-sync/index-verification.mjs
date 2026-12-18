import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
const dir=new URL('./verification/',import.meta.url);
const items=[],seen=new Set(),sha=b=>createHash('sha256').update(b).digest('hex');
async function walk(path){
 const u=new URL(path,dir);
 if(seen.has(u.href))return;
 seen.add(u.href);
 const bytes=await readFile(u);items.push([path,sha(bytes)]);
 for(const m of bytes.toString().matchAll(/from\s*['"]([.][^'"]+\.mjs)['"]/g)){
  const {relative}=await import('node:path');
  await walk(relative(dir.pathname,new URL(m[1],u).pathname));
 }
}
await walk('index.html');await walk('page.mjs');await walk('worker.mjs');
const version=sha(JSON.stringify(items)).slice(0,14);
const content='self.inventory='+JSON.stringify({version,items},null,1)+';\n';
if(process.argv.includes('--write'))await writeFile(new URL('liste.js',dir),content);
else if(await readFile(new URL('liste.js',dir),'utf8')!==content)throw Error('Rebuild with node index-verification.mjs --write');
console.log(items.length,version);
