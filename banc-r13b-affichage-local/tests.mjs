import {screenScene,paintScene} from './render.mjs';
export function runRenderTests(){
 const checks=[],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name,ok})};
 const f={status:'current',lines:[[{x:100,y:300},{x:100,y:200}],[{x:20,y:80},{x:30,y:50}]],arrow:{x:150,y:325,rotation:0,current:true}};
 test('deux fragments : deux déplacements SVG, aucun raccord',()=>{const s=screenScene(f);return (s.path.match(/M /g)||[]).length===2&&(s.path.match(/ L /g)||[]).length===2});
 test('flèche au point GPS et non sur la trace',()=>screenScene(f).arrow.x===150);
 test('cap retenu affiché non actuel',()=>screenScene({...f,arrow:{...f.arrow,current:false}}).message.includes('non actuel'));
 test('cap inconnu sans fausse flèche',()=>screenScene({status:'no-course',lines:[],arrow:null}).arrow===null);
 test('rotation de flèche interdite en cap en haut',()=>screenScene({...f,arrow:{...f.arrow,rotation:180}}).arrow===null);
 test('coordonnée écran invalide refusée',()=>screenScene({...f,lines:[[{x:NaN,y:0},{x:0,y:0}]]}).path==='');
 test('dessin ne fait tourner ni le cadre ni la flèche',()=>{const a={},b={},el=o=>({setAttribute:(k,v)=>o[k]=v,removeAttribute:k=>delete o[k]}),svg={querySelector:s=>s==='#trace'?el(a):el(b)};paintScene(svg,screenScene(f));return b.transform==='translate(150 325)'&&b.visibility==='visible'&&a.d.includes('M ')});
 test('perte de signal retire le dessin et la flèche',()=>{const a={},b={},el=o=>({setAttribute:(k,v)=>o[k]=v,removeAttribute:k=>delete o[k]}),svg={querySelector:s=>s==='#trace'?el(a):el(b)};paintScene(svg,screenScene(f));paintScene(svg,screenScene({status:'no-position',lines:[],arrow:null}));return a.d===''&&b.visibility==='hidden'&&!b.transform});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
