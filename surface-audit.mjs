// Strict OSM edge evidence. No inference from road class or GPS proximity.
export function osmEdgeEvidence(elements, edges){
 const ways=new Map(elements.filter(e=>e.type==='way').map(e=>[e.id,e]));
 return edges.map(edge=>{
 const w=ways.get(edge.wayId), t=w?.tags??{}, n=w?.nodes??[];
 const i=n.findIndex((v,i)=>v===edge.fromNode&&n[i+1]===edge.toNode), j=n.findIndex((v,i)=>v===edge.toNode&&n[i+1]===edge.fromNode);
 const forward=i>=0, reverse=j>=0;
 const allowedRoad=['residential','tertiary','secondary','primary','unclassified','living_street','service','cycleway'].includes(t.highway);
 const access=t.bicycle??t.vehicle??t.access;
 // French ordinary public road defaults; unknown access values remain excluded.
 const implicitRoad=['residential','tertiary','secondary','primary','unclassified','living_street'].includes(t.highway);
 const accessOK=access===undefined?implicitRoad:['yes','designated','permissive'].includes(access);
 const restrictedAccess=[t.access,t.vehicle,t.bicycle].some(v=>v!==undefined&&!['yes','designated','permissive'].includes(v));
 const conditional=Object.keys(t).some(k=>k.includes(':conditional')||k.startsWith('barrier'));
 const direction=t['oneway:bicycle']??t.oneway??(t.junction==='roundabout'?'yes':'no');
 const directionOK=direction==='no'||(direction==='yes'||direction==='1'||direction==='true')&&forward||direction==='-1'&&reverse;
 const bicycleAllowed=Boolean(w&&(forward||reverse)&&allowedRoad&&!conditional&&directionOK&&accessOK&&!restrictedAccess);
 return {surface:t.surface??null,bicycleAllowed,verified:Boolean(w&&(forward||reverse)),wayId:edge.wayId,source:'OpenStreetMap',reason:!w?'Voie absente':!(forward||reverse)?'Arête non attestée':t.surface!=='asphalt'?'Asphalte non confirmé':!bicycleAllowed?'Accès ou sens non confirmé':null};
 });
}
export function surfaceCoverage(segments){const total=segments.length,confirmed=segments.filter(s=>s.verified===true&&s.surface==='asphalt'&&s.bicycleAllowed===true).length;return {total,confirmed,rejected:total-confirmed,accepted:total>0&&confirmed===total};}
