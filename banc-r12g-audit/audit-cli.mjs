import {readFile,stat} from 'node:fs/promises';import {auditR12F} from './audit.mjs';import {names} from './tests.mjs';
try{const p=process.argv[2];if(!p||(await stat(p)).size>2000000)throw Error('file');const r=auditR12F(JSON.parse(await readFile(p,'utf8')),names());console.log(JSON.stringify(r,null,2))}catch(e){console.error('Diagnostic refusé.');process.exitCode=1}
