import {proposeGap,prepareGapNetwork} from './candidate.mjs';
import {inspectPackage,cacheAge,parsePackage,MAX_AGE} from './map-cache.mjs';
import {osmEdgeEvidence as oldEvidence} from '../surface-audit.mjs';
import {osmEdgeEvidence as newEvidence} from './surface.mjs';
function runGapTests(){
 const p=(x,y=0)=>({lat:49+y/111194.9266,lon:x/(111194.9266*Math.cos(49*Math.PI/180))}),n=(id,x,y=0,tags={})=>({type:'node',id,...p(x,y),tags}),w=(id,nodes,tags={})=>({type:'way',id,nodes,tags:{highway:'residential',surface:'asphalt',...tags}});
 const a=p(0),b=p(1000),nodes=[n(1,0),n(2,500),n(3,1000)],network=[...nodes,w(10,[1,2,3])],checks=[];
 const test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name:'R12R : réseau — '+name,ok})};
 test('candidat unique local non validé',()=>{const r=proposeGap(network,a,b);return r.status==='single-candidate-in-package'&&r.edgeCount===2&&r.requiresLocalReview&&!r.routeGuidanceActive&&!r.originalAlignmentProven&&!r.packageCompletenessProven});
 test('sens inverse autorisé si attesté',()=>proposeGap(network,b,a).status==='single-candidate-in-package');
 test('sens interdit refusé',()=>proposeGap([...nodes,w(10,[1,2,3],{oneway:'yes'})],b,a).status==='no-admissible-path');
 test('surface inconnue non supposée',()=>proposeGap([...nodes,w(10,[1,2,3],{surface:undefined})],a,b).status==='endpoint-not-covered');
 test('accès privé refusé',()=>proposeGap([...nodes,w(10,[1,2,3],{access:'private'})],a,b).status==='endpoint-not-covered');
 test('restriction de virage exclue',()=>proposeGap([...network,{type:'relation',id:20,tags:{type:'restriction'},members:[{type:'way',ref:10,role:'from'}]}],a,b).status==='endpoint-not-covered');
 test('barrière refusée',()=>proposeGap([n(1,0),n(2,500,0,{barrier:'gate'}),n(3,1000),w(10,[1,2,3])],a,b).status==='endpoint-not-covered');
 test('deux routes distinctes non départagées',()=>proposeGap([...network,n(4,500,100),w(11,[1,4,3])],a,b).status==='multiple-candidates');
 test('ancrage ambigu refusé',()=>proposeGap([...network,n(4,3),w(11,[4,2])],a,b).status==='ambiguous-endpoint');
 test('aucun raccord si réseau absent',()=>proposeGap([],a,b).status==='endpoint-not-covered');
 test('aucun raccord si écart hors limites',()=>proposeGap(network,a,p(100)).status==='gap-outside-prototype');
 test('aucune liaison entre composantes disjointes',()=>proposeGap([n(1,0),n(2,100),n(3,1000),n(4,900),w(10,[1,2]),w(11,[3,4])],a,b).status==='no-admissible-path');
 test('entrée inchangée et données privées absentes',()=>{const before=JSON.stringify(network),r=proposeGap(network,a,b);return before===JSON.stringify(network)&&!r.coordinatesExported&&!r.originalModified&&!r.continuityProven&&!r.roadRealityVerified&&!('nodes' in r)&&!('length' in r)});
 test('identifiants dupliqués refusés',()=>proposeGap([...network,n(1,3)],a,b).status==='invalid-network');
 test('topologie invalide refusée',()=>proposeGap([...network,w(12,[null,2])],a,b).status==='invalid-network');
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}

import {auditGaps,publicQuery,PUBLIC_BBOX} from './batch.mjs';
export function runBatchTests(){
 const base=runGapTests(),checks=[...base.checks];
 const p=(x,y=0)=>({lat:49+y/111194.9266,lon:x/(111194.9266*Math.cos(49*Math.PI/180)),ele:null}),n=(id,x,y=0)=>({type:'node',id,...p(x,y)}),w=(id,nodes,tags={})=>({type:'way',id,nodes,tags:{highway:'residential',surface:'asphalt',...tags}});
 const network=[n(1,0),n(2,1000),n(3,1100),n(4,2100),w(10,[1,2],{oneway:'yes'}),w(11,[3,4])],item={type:'trace',segments:[[p(0),p(1000),p(1100),p(2100)]]};
 const test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name:'R12R : '+name,ok})};
 test('audit de deux lacunes dans les deux sens',()=>{const r=auditGaps(item,network);return r.status==='audit-complete'&&r.checkedGaps===2&&r.modes.forward['single-candidate-in-package']===2&&r.modes.reverse['single-candidate-in-package']===1&&r.modes.reverse['no-admissible-path']===1});
 test('totaux cohérents',()=>{const r=auditGaps(item,network);return Object.values(r.modes).every(x=>Object.values(x).reduce((a,b)=>a+b,0)===r.checkedGaps)});
 test('pas de simulation pour une trace fine',()=>auditGaps({type:'trace',segments:[[p(0),p(100)]]},network).status==='not-applicable');
 test('réseau invalide signalé',()=>auditGaps(item,[...network,n(1,0)]).status==='invalid-network');
 test('original inchangé et export sans coordonnées',()=>{const before=JSON.stringify(item),r=auditGaps(item,network);return before===JSON.stringify(item)&&r.coordinatesExported===false&&r.originalModified===false&&r.routeGuidanceActive===false&&r.continuityProven===false&&r.networkCompletenessProven===false&&!('points' in r)});
 test('requête publique fixe indépendante du GPX',()=>publicQuery()===publicQuery(item)&&publicQuery().includes(PUBLIC_BBOX)&&!publicQuery().includes('0.000'));
 test('budget lacunes explicite',()=>{const a=[];for(let i=0;i<66;i++)a.push(p(i%2?1000:0));return auditGaps({type:'trace',segments:[a]},network).status==='gap-budget-limit'});
 test('index directionnel identique à la référence sur voies répétées et restrictions',()=>{const ways=[w(10,[1,2,1,3],{oneway:'yes'}),w(11,[1,3],{access:'private'}),w(12,[1,3],{'oneway:bicycle':'-1'}),w(13,[1,3],{surface:undefined})];const edges=ways.flatMap(x=>[1,2,3].flatMap(a=>[1,2,3].map(b=>({wayId:x.id,fromNode:a,toNode:b}))));return JSON.stringify(newEvidence(ways,edges))===JSON.stringify(oldEvidence(ways,edges))});
 test('plus de 20 000 arêtes et voie de plus de 1 000 points prises en charge',()=>{const nodes=Array.from({length:11001},(_,i)=>n(10000+i,10000+i,10000));const large=[...network,...nodes,w(99,nodes.map(x=>x.id))];const r=auditGaps(item,large);return r.status==='audit-complete'&&r.checkedGaps===2&&r.networkStats.rawDirectedEdges>20000&&r.modes.forward['single-candidate-in-package']===2});
 test('limite des éléments explicitement distinguée',()=>prepareGapNetwork(new Array(50001)).limitReason==='element-count');
 test('limite de longueur de voie explicitement distinguée',()=>prepareGapNetwork([w(1,new Array(20001).fill(1))]).limitReason==='way-node-count');
 test('limite globale des arêtes explicitement distinguée',()=>prepareGapNetwork(Array.from({length:11},(_,i)=>w(i+1,new Array(10001).fill(1)))).limitReason==='directed-edge-count');
 test('index spatial conserve ancrage près du bord de cellule',()=>{const a=p(0),b=p(1000),r=proposeGap([n(1,1),n(2,999),w(1,[1,2])],a,b);return r.status==='single-candidate-in-package'});
 test('requête nommée récupère explicitement les nœuds de chaque route',()=>publicQuery().includes('node(w.roads)')&&publicQuery().includes('rel(bw.roads)')&&!publicQuery().includes(';>;'));
 test('paquet avec géométrie complète admis',()=>{const r=parsePackage(JSON.stringify({elements:network}));return r.stats.missingNodeReferences===0&&r.stats.wayNodeReferences===4});
 test('paquet sans nœud de route refusé avant mise en cache',()=>{try{parsePackage(JSON.stringify({elements:[w(1,[1,2]),n(1,0)]}));return false}catch(e){return e.message==='missing-road-nodes'}});
 test('réponse Overpass partielle refusée',()=>{try{parsePackage(JSON.stringify({elements:network,remark:'timeout'}));return false}catch(e){return e.message==='incomplete-response'}});
 test('fraîcheur du cache bornée',()=>cacheAge(1000,1000+MAX_AGE)&&!cacheAge(1000,1001+MAX_AGE)&&!cacheAge(1001,1000));
 test('motifs de rejet routier agrégés',()=>{const r=auditGaps(item,[...network,n(5,3000),n(6,3100),w(12,[5,6],{access:'private'})]);return r.networkStats.rejected.access===3&&r.networkStats.missingNodeReferences===0});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
