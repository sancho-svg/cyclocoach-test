import {tests as previous,browserSmoke} from './h6g3g6b-tests.mjs';
import {repeatStyles,REPEAT_PANE,REPEAT_Z} from './h6g3g6b1-layer.mjs';
export {browserSmoke};
export async function tests(){const old=await previous(),details=[...old.details];const check=(nom,fn)=>{try{if(!fn())throw Error('Résultat inattendu');details.push({nom,ok:true});}catch(e){details.push({nom,ok:false,erreur:e.message});}};
check('Couche dédiée au-dessus des tracés et sous les repères et infobulles',()=>REPEAT_Z>400&&REPEAT_Z<600&&REPEAT_PANE==='ccRepeatPane');
check('Deux catégories distinctes, turquoise et magenta',()=>repeatStyles('raccord_potentiel').core.color==='#008a99'&&repeatStyles('repetition_non_exemptee').core.color==='#c02574');
check('Contour blanc fin et non interactif',()=>{const {halo,core}=repeatStyles('raccord_potentiel');return halo.color==='#ffffff'&&halo.weight===8&&core.weight===5&&!halo.interactive&&core.interactive;});
check('Contour et tirets alignés, extrémités plates, géométrie intacte',()=>{const {halo,core}=repeatStyles('repetition_non_exemptee');return [halo,core].every(s=>s.pane===REPEAT_PANE&&s.dashArray==='10 5'&&s.lineCap==='butt'&&s.smoothFactor===0);});
check('Épaisseurs identiques pour les deux catégories',()=>{const a=repeatStyles('raccord_potentiel'),b=repeatStyles('repetition_non_exemptee');return a.halo.weight===b.halo.weight&&a.core.weight===b.core.weight;});
check('Options indépendantes à chaque appel, aucun changement de style partagé',()=>{const a=repeatStyles('raccord_potentiel');a.core.weight=99;return repeatStyles('raccord_potentiel').core.weight===5;});
const reussis=details.filter(x=>x.ok).length;return {...old,version:'H6-G3G6.B1',tests:details.length,reussis,echecs:details.length-reussis,details};}
