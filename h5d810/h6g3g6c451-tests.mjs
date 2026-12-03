import {localFrenchVoices,createVoiceEngine} from './h6g3g6c451-voice.mjs';
export function runVoiceTests(){const out=[];function check(name,fn){try{if(!fn())throw Error('Assertion');out.push([name,true]);}catch(e){out.push([name,false,String(e)]);}}
 const fr={lang:'fr-FR',localService:true,voiceURI:'a'},alt={lang:'fr_FR',localService:true,voiceURI:'b'},ca={lang:'fr-CA',localService:true},remote={lang:'fr-FR',localService:false};
 function fixture(list=[fr]){let current=list,utterance=null,clock=null,hidden=false,resumes=0,cancels=0;const results=[],owner={},other={};const speech={getVoices:()=>current,resume:()=>resumes++,speak:u=>{utterance=u;},cancel:()=>{cancels++;utterance?.onerror?.({error:'canceled'});}};const engine=createVoiceEngine({speech,makeUtterance:text=>({text}),hidden:()=>hidden,schedule:fn=>{clock=fn;return 1;},unschedule:()=>{clock=null;}});return {engine,owner,other,results,play:(o=owner)=>engine.play(o,'Hydratation.',(ok,msg)=>results.push([ok,msg])),end:()=>utterance?.onend(),error:()=>utterance?.onerror({error:'audio'}),expire:()=>clock?.(),hide:()=>{hidden=true;},set:v=>{current=v;},counts:()=>[resumes,cancels],utterance:()=>utterance};}
 check('Voix fr-FR locale',()=>localFrenchVoices([fr]).length===1);
 check('Voix fr_FR locale normalisée',()=>localFrenchVoices([alt]).length===1);
 check('Voix canadienne exclue',()=>localFrenchVoices([ca]).length===0);
 check('Voix distante exclue',()=>localFrenchVoices([remote,{lang:'fr-FR'}]).length===0);
 check('Liste initialement vide puis disponible',()=>{const f=fixture([]);if(f.play().ok)return false;f.set([fr]);return f.play().ok;});
 check('Sélection explicite',()=>{const f=fixture([fr,alt]);f.engine.choose('b');f.play();return f.utterance().voice===alt;});
 check('Sélection disparue : autre voix locale',()=>{const f=fixture([fr,alt]);f.engine.choose('b');f.set([fr]);return f.engine.selected()===fr;});
 check('Réactivation avant lecture',()=>{const f=fixture();f.play();return f.counts()[0]===1&&f.utterance().lang==='fr-FR';});
 check('Fin de lecture confirmée une fois',()=>{const f=fixture();f.play();f.end();f.end();return f.results.length===1&&f.results[0][0]&&!f.engine.busy();});
 check('Erreur conserve annonce',()=>{const f=fixture();f.play();f.error();return f.results.length===1&&!f.results[0][0]&&!f.engine.busy();});
 check('Délai dépassé libère moteur',()=>{const f=fixture();f.play();f.expire();return f.counts()[1]===1&&!f.results[0][0]&&!f.engine.busy();});
 check('Arrêt propriétaire seulement',()=>{const f=fixture();f.play();f.engine.stop(f.other);if(!f.engine.busy())return false;f.engine.stop(f.owner);return !f.engine.busy()&&!f.results[0][0];});
 check('Pas de lectures simultanées',()=>{const f=fixture();return f.play().ok&&!f.play(f.other).ok;});
 check('Page masquée : lecture refusée',()=>{const f=fixture();f.hide();return !f.play().ok&&f.counts()[0]===0;});
 check('Interruption générale sans acquittement',()=>{const f=fixture();f.play();f.engine.stopAll();f.end();return f.results.length===1&&!f.results[0][0];});
 check('Relance après erreur',()=>{const f=fixture();f.play();f.error();f.play();f.end();return f.results.length===2&&!f.results[0][0]&&f.results[1][0];});return out;}
