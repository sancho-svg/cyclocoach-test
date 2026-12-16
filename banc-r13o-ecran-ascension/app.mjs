import {createAscentDisplay} from '../banc-r13n-ascension/ascent.mjs';import {plan,stages,input} from './fixture.mjs';import {paintAscent} from './view.mjs';import {runTests} from './tests.mjs';
let engine=createAscentDisplay(plan),index=0,now=0;
const $=id=>document.getElementById(id);
function draw(){const stage=stages[index];paintAscent(document,engine.update(input(stage,now+=1000)));$('stage').textContent=stage.label;$('next').disabled=index===stages.length-1;}
$('next').onclick=()=>{if(index<stages.length-1){index++;draw()}};$('reset').onclick=()=>{engine=createAscentDisplay(plan);index=0;now=0;draw()};
const t=runTests();$('status').textContent=t.passed+'/'+t.total+' contrôles réussis.';draw();
