import {createGhostView} from './view.mjs';
import {prepareGhost} from '../banc-r17a-fantome-chronologie/timeline.mjs';
import {roadFixture} from '../banc-r14j-preuves-environnements/road-fixture.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
const $=id=>document.getElementById(id);
let trace;
function draw(v){
 $('route').setAttribute('points',v.route.map(p=>p.x.toFixed(3)+','+p.y.toFixed(3)).join(' '));
 for(const k of ['cyclist','ghost']){const el=$(k),p=v[k];el.setAttribute('visibility',p?'visible':'hidden');if(p){el.setAttribute('cx',p.x);el.setAttribute('cy',p.y)}}
 $('cadence').textContent=v.cadenceLabel;$('comparison').textContent=v.comparisonLabel;
}
const sample=(i,elapsedS=i,extra={})=>({...trace.points[i],elapsedS,accuracy:2,...extra});
function scenario(kind){
 const v=createGhostView({mode:'simulation',trace,cadence:[89,91]});
 draw(v.start(sample(0)));
 // Move to the middle of the illustrative route with sequential qualified samples.
 for(let i=1;i<=140;i++)drawStep(v,i);
 if(kind==='ahead')draw(v.observe(sample(148,144)));
 if(kind==='behind')draw(v.observe(sample(142,145)));
 if(kind==='equal')draw(v.observe(sample(144,144)));
 if(kind==='loss')draw(v.observe(sample(144,144,{accuracy:40})));
 if(kind==='reset')draw(v.observe(sample(141)));
}
function drawStep(v,i){v.observe(sample(i))}
try{
 const raw=roadFixture({elapsed:300,grade:0}),r=await prepareGhost({raw,expectedHash:await hash(raw)});
 if(!r.fullElapsedReplayCandidate)throw Error('fixture non qualifiée');
 trace=r.trace;scenario('reset');
 for(const k of ['ahead','behind','equal','loss','reset']){$(k).disabled=false;$(k).onclick=()=>scenario(k)}
 $('status').textContent='R17H-P1 prêt.';
}catch(e){$('status').textContent='Simulation indisponible.'}
