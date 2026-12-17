// Exécution locale, seuls des compteurs et écarts agrégés sont écrits sur stdout.
import fs from 'node:fs';
import {predict,fitInputs,phoneInputs,joinFit,compare} from './evaluate.mjs';
import {readFIT,records} from '../fit.mjs';
import {scenarios} from './latency.mjs';
const [file,diagnostic]=process.argv.slice(2);
function limited(path,mb){
 const stat=fs.statSync(path);if(!stat.isFile()||stat.size>mb*1024**2)throw Error('file-budget');return fs.readFileSync(path);
}
if(!file)throw Error('audit.mjs trajet.fit [diagnostic.json]');
const b=limited(file,8),rows=records(readFIT(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)));
if(!rows.length||rows.length>100000||rows.some((r,i)=>!Number.isFinite(r.time)||i&&r.time<=rows[i-1].time))throw Error('invalid-fit-time');
let inputs=fitInputs(rows);
if(diagnostic){
 const g=JSON.parse(limited(diagnostic,32));
 if(!Array.isArray(g.rows)||!g.rows.length||g.rows.length>20000||g.rows.some((r,i)=>!Number.isFinite(r?.utcMs)||i&&r.utcMs<=g.rows[i-1].utcMs))throw Error('invalid-diagnostic');
 inputs=phoneInputs(g.rows);
}
const analysis=compare(joinFit(predict(inputs),rows,diagnostic?631065600:0));
if(diagnostic&&!analysis.comparable)throw Error('no-comparable-timestamps');
console.log(JSON.stringify({mode:diagnostic?'phone-vs-fit':'same-fit-retrospective',analysis,synthetic:scenarios()},null,2));
