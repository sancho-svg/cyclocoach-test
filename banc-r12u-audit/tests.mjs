import {runBatchTests as previous} from '../banc-r12t-audit/tests.mjs';
import {TILES,tileQuery,mergeTiles,failureCode} from './tiles.mjs';
export function runBatchTests(){
 const checks=[...previous().checks],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name:'R12U : '+name,ok})};
 const node={type:'node',id:1,lat:49,lon:.2},way={type:'way',id:1,nodes:[1,2],tags:{surface:'asphalt',highway:'residential'}},p=[[node,way],[node],[node],[node]];
 const rejects=(fn,code)=>{try{fn();return false}catch(e){return e.message===code}};
 test('quatre zones fixes sans filtre de surface ni GPX',()=>TILES.length===4&&new Set(TILES).size===4&&TILES.every((b,i)=>tileQuery(i).includes(b)&&tileQuery(i).includes('node(w.roads)')&&!tileQuery(i).includes('["surface"=')));
 test('indice de zone invalide refusé',()=>rejects(()=>tileQuery(4),'invalid-tile'));
 test('doublons identiques fusionnés sans perdre les types',()=>mergeTiles(p).length===2);
 test('ordre des clés sans incidence',()=>mergeTiles([[node,way],[{lon:.2,lat:49,id:1,type:'node'}],[node],[node]]).length===2);
 test('conflit de géométrie refusé',()=>rejects(()=>mergeTiles([[node],[{...node,lat:50}],[node],[node]]),'tile-conflict'));
 test('collection incomplète refusée',()=>rejects(()=>mergeTiles(p.slice(0,3)),'tiles-incomplete')&&rejects(()=>mergeTiles([[node],[],[node],[node]]),'tiles-incomplete'));
 test('motifs réseau distincts et sans données privées',()=>failureCode({name:'TimeoutError'})==='timeout'&&failureCode(Error('http-429'))==='http-429'&&failureCode(Error('http-504'))==='http-504'&&failureCode(Error('private URL'))==='network-error'&&failureCode({name:'SyntaxError'})==='invalid-json');
 test('plafond fusion conservé',()=>rejects(()=>mergeTiles([Array.from({length:50001},(_,i)=>({type:'node',id:i})),[node],[node],[node]]),'package-limit'));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
