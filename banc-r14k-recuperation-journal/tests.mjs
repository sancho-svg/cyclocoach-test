import {reviewWellbeing,publicSummary} from './wellbeing.mjs';
import {empty,change} from '../banc-r10s-wellbeing-journal/journal.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const now=Date.parse('2026-12-16T12:00:00Z'),DAY=86400000,usual={fatigue:'low',legs:'fresh',sleep:'good',stress:'low',health:'usual'};
 function fixture(rows=[]){let j=empty();for(const [age,p] of [...rows].sort((a,b)=>b[0]-a[0])){const t=now-age*DAY;j=change(j,{action:'save',date:localDay(t),expectedRevision:j.revision,explicit:true,feel:{...usual,...p}},t)}return j}
 const run=(rows=[],o={})=>reviewWellbeing({mode:'simulation',journal:fixture(rows),now,...o}),reject=f=>{try{f();return false}catch{return true}};
 test('journal vide : état inconnu',()=>run().caution==='insufficient-context');
 test('ressenti récent du jour seulement',()=>run([[0,{}]]).currentObservation==='recent-today'&&run([[0,{}]]).caution==='no-reported-alert');
 test('ressenti hier non transféré au jour courant',()=>run([[1,{}]]).feel.fatigue==='unknown');
 test('observation du jour trop ancienne non actualisée',()=>run([[0,{}]],{now:now+13*3600000}).currentObservation!=='recent-today');
 test('fatigue répétée déclenche examen malgré bonne sensation du jour',()=>{const r=run([[3,{fatigue:'high'}],[1,{fatigue:'high'}],[0,{}]]);return r.repeated.includes('fatigue')&&r.caution==='review-before-intensity'});
 test('sommeil et stress conservés distincts',()=>{const r=run([[2,{sleep:'poor',stress:'high'}],[1,{sleep:'poor'}]]);return r.repeated.includes('sleep')&&!r.repeated.includes('stress')});
 test('jours inconnus jamais comptés comme favorables',()=>{const r=run([[1,{sleep:'unknown'}]]);return r.recent.reportedDays===1&&r.recent.fields.sleep.known===0});
 test('fenêtres disjointes, aujourd’hui exclu',()=>{const r=run([[28,{}],[8,{}],[7,{}],[1,{}],[0,{}]]);return r.recent.reportedDays===2&&r.previous.reportedDays===2});
 test('symptômes préoccupants aujourd’hui prioritaires',()=>run([[0,{health:'warning'}]]).caution==='stop-and-seek-medical-help');
 test('ancien signal non réévalué requiert examen, sans diagnostic présent',()=>{const r=run([[3,{health:'warning'}]]);return r.historicalWarningNeedsReview&&r.feel.health==='unknown'&&r.caution==='defer-intensity-review'});
 test('nouvelle observation de santé ne prouve pas guérison',()=>{const r=run([[3,{health:'warning'}],[0,{}]]);return !r.historicalWarningNeedsReview&&!r.exerciseClearance&&!r.recoveryEstimated});
 test('aucune autorisation avec fatigue élevée',()=>run([[0,{fatigue:'high'}]]).caution==='defer-intensity-review');
 test('diagnostic public sans ressenti',()=>{const r=run([[0,{fatigue:'high'}]]),s=JSON.stringify(publicSummary(r));return !s.includes('fatigue')&&!s.includes('high')&&!s.includes('health')&&!r.activePrescription});
 test('lecture seule et simulation obligatoire',()=>{const j=fixture([[1,{}]]),b=JSON.stringify(j);run([],{journal:j});return b===JSON.stringify(j)&&reject(()=>run([],{mode:'live'}))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
