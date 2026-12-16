import {prepareTrace,createMatcher} from './matching.mjs';
import {prepareTrace as prepareBaseline,createMatcher as baselineMatcher} from '../banc-r12a-gps/matching.mjs';
import {replayDirections} from './replay.mjs';
import {partialReplay} from './partial.mjs';
export function runRecoveryTests(){
 const p=(x,y=0)=>({lat:49+y/111194.9266,lon:x/(111194.9266*Math.cos(49*Math.PI/180)),ele:null});
 const track={type:'trace',segments:[[p(0),p(300),p(300,100),p(60,100),p(60,4),p(130,4),p(130,100)]]};
 const simulate=(candidate,interrupt='')=>{
  const inner=candidate?createMatcher(prepareTrace(track)):baselineMatcher(prepareBaseline(track)),rows=[];
  for(let i=0;i<=37;i++){
   const t=1700000000000+i*1000;
   if(i===12&&interrupt==='gap')inner.gap();
   const fix={...p(i*8, i===12&&interrupt==='offtrace'?70:0),t,accuracy:4,speed:i>=19&&interrupt==='stationary'?0:8};
   if(i===12&&interrupt==='invalid')fix.accuracy=50;
   rows.push(inner.observe(fix,t));
  }
  return {rows,summary:inner.summary()};
 };
 const tests=[],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}tests.push({name:'R12N : '+name,ok})};
 test('reproduction du verrouillage puis reprise locale',()=>{const a=simulate(false),b=simulate(true);return a.summary.review>b.summary.review&&b.summary.localReacquisitions===1&&b.rows.at(-1).kind==='matched-shadow'});
 test('aucune position confirmée pendant ambiguïté ou reset',()=>simulate(true).rows.filter(r=>r.kind==='ambiguous'||r.localReacquisitionReset).every(r=>!('approximateAlongM' in r)&&r.positionProven===false));
 test('trois nouvelles observations après reset',()=>{const a=simulate(true).rows,i=a.findIndex(r=>r.localReacquisitionReset);return i>=0&&a[i+1].kind==='acquiring'&&a[i+2].kind==='acquiring'&&a[i+3].kind==='matched-shadow'});
 test('aucune reprise lointaine automatique après interruption GPS',()=>simulate(true,'gap').summary.localReacquisitions===0);
 test('aucune reprise lointaine après observation invalide',()=>simulate(true,'invalid').summary.localReacquisitions===0);
 test('aucune reprise lointaine après sortie de trace ou saut',()=>simulate(true,'offtrace').summary.localReacquisitions===0);
 test('pas de reprise sans mouvement mesuré',()=>simulate(true,'stationary').summary.localReacquisitions===0);
 test('replay déterministe sans mutation ni guidage',()=>{const before=JSON.stringify(track),a=replayDirections(track),b=replayDirections(track);return JSON.stringify(track)===before&&JSON.stringify(a)===JSON.stringify(b)&&a.continuityAcrossResetsProven===false&&a.routeGuidanceActive===false&&a.coordinatesExported===false});
 test('simulation partielle sans raccord et confidentialité',()=>{const t={type:'trace',segments:[[p(0),p(100),p(1000),p(1100)]]},a=partialReplay(t);return a.status==='partial-complete'&&a.testedEdges===2&&a.omittedSparseEdges===1&&a.continuityAcrossResetsProven===false&&a.coordinatesExported===false});
 return {checks:tests,passed:tests.filter(t=>t.ok).length,total:tests.length};
}
