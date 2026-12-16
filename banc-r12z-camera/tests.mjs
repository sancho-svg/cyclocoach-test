import {makeCamera} from './camera.mjs';
export function runCameraTests(){
 const checks=[],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name,ok})};
 const cam=cap=>makeCamera({cap,width:300,height:500,pixelsPerMetre:2}),near=(a,b)=>Math.abs(a-b)<1e-8;
 for(const cap of [0,45,90,135,180,225,270,315,359]){
 test('direction '+cap+' degrés toujours vers le haut',()=>{const m=cam(cap),t=cap*Math.PI/180,p=m.project(20*Math.sin(t),20*Math.cos(t));return near(p.x,m.anchor.x)&&near(p.y,m.anchor.y-40)&&m.arrowRotation===0});
 }
 test('route derrière toujours vers le bas',()=>{const m=cam(180),p=m.project(0,20);return near(p.x,m.anchor.x)&&near(p.y,m.anchor.y+40)});
 test('direction à droite toujours à droite',()=>{const m=cam(90),p=m.project(0,-20);return near(p.x,m.anchor.x+40)&&near(p.y,m.anchor.y)});
 test('direction à gauche toujours à gauche',()=>{const m=cam(90),p=m.project(0,20);return near(p.x,m.anchor.x-40)&&near(p.y,m.anchor.y)});
 test('demi-tour ne déplace pas le cycliste à écran',()=>{const a=cam(0),b=cam(180);return JSON.stringify(a.anchor)===JSON.stringify(b.anchor)&&a.project(0,0).y===b.project(0,0).y});
 test('cap inconnu ne produit aucune fausse orientation',()=>cam(null)===null&&cam(NaN)===null&&cam(360)===null);
 test('échelle invalide rejetée',()=>makeCamera({cap:0,width:300,height:500,pixelsPerMetre:0})===null);
 test('position invalide rejetée',()=>cam(0).project(NaN,0)===null);
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
