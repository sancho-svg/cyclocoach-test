import {partialReplay} from './partial.mjs';
export function runPartialTests(){
 const p=lon=>({lat:49,lon,ele:null}),t=(...s)=>({type:'trace',segments:s}),s=t([p(0),p(.001),p(.002),p(.02),p(.021),p(.022)]),checks=[];
 const test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name:'R12M : '+name,ok})};
 test('deux fragments indépendants',()=>{const r=partialReplay(s);return r.status==='partial-complete'&&r.fragments===2&&r.testedFragments===2&&r.testedEdges===4&&r.omittedSparseEdges===1&&r.omittedShortEdges===0});
 test('aucun franchissement de lacune',()=>{const r=partialReplay(s),a=partialReplay(t([p(0),p(.02)]));return a.testedEdges===0&&a.status==='no-eligible-fragment'&&a.modes===null&&r.modes.forward.observations<100});
 test('sens et comptages agrégés',()=>Object.values(partialReplay(s).modes).every(x=>x.expectedDirection>0&&x.oppositeDirection===0&&x.observations===x.expectedDirection+x.oppositeDirection+x.undeterminedMatched+x.unmatched));
 test('aucune simulation partielle sur trace fine ou multisegment',()=>partialReplay(t([p(0),p(.001)])).status==='not-applicable'&&partialReplay(t([p(0),p(.001)],[p(.02),p(.021)])).status==='not-applicable');
 test('doublons ne créent pas de liaison testée',()=>partialReplay(t([p(0),p(0),p(.001),p(.02)])).testedEdges===1);
 test('original inchangé et confidentialité',()=>{const before=JSON.stringify(s),r=partialReplay(s);return before===JSON.stringify(s)&&!r.originalModified&&!r.coordinatesExported&&!r.routeGuidanceActive&&!r.directionProven&&!r.crossFragmentAmbiguityValidated});
 test('limite de fragments explicite sans résultat partiel caché',()=>{const pts=[];for(let i=0;i<257;i++)pts.push(p(i%2===0?0:.02),p(i%2===0?.001:.021));const r=partialReplay(t(pts));return r.status==='budget-limit'&&r.testedFragments===0&&r.modes===null});
 test('résultat déterministe',()=>JSON.stringify(partialReplay(s))===JSON.stringify(partialReplay(s)));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
