import {proposeGap} from './candidate.mjs';
export function runGapTests(){
 const p=(x,y=0)=>({lat:49+y/111194.9266,lon:x/(111194.9266*Math.cos(49*Math.PI/180))}),n=(id,x,y=0,tags={})=>({type:'node',id,...p(x,y),tags}),w=(id,nodes,tags={})=>({type:'way',id,nodes,tags:{highway:'residential',surface:'asphalt',...tags}});
 const a=p(0),b=p(1000),nodes=[n(1,0),n(2,500),n(3,1000)],network=[...nodes,w(10,[1,2,3])],checks=[];
 const test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name:'R12O : '+name,ok})};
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
