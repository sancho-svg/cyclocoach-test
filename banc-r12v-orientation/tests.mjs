import {createHeading,lockPortrait} from './orientation.mjs';
export async function runTests(){
 const checks=[],test=async(name,fn)=>{let ok=false;try{ok=(await fn())===true}catch{}checks.push({name,ok})};
 const f=(heading,t=1,extra={})=>({heading,t,valid:true,speed:5,accuracy:5,...extra});
 await test('cap initial 0',()=>createHeading().update(f(0)).angle===0);
 await test('virage droite carte seule',()=>{const h=createHeading();h.update(f(0));return h.update(f(90,2)).angle===-90});
 await test('virage gauche',()=>{const h=createHeading();h.update(f(0));return h.update(f(270,2)).angle===90});
 await test('demi-tour',()=>{const h=createHeading();h.update(f(0));return Math.abs(h.update(f(180,2)).angle)===180});
 await test('359 vers 0 sans tour complet',()=>{const h=createHeading(),a=h.update(f(359));return h.update(f(0,2)).angle-a.angle===-1});
 await test('0 vers 359 sans tour complet',()=>{const h=createHeading(),a=h.update(f(0));return h.update(f(359,2)).angle-a.angle===1});
 await test('arrêt conserve cap',()=>{const h=createHeading();h.update(f(90));return h.update(f(180,2,{speed:0})).cap===90});
 await test('perte GPS conserve cap',()=>{const h=createHeading();h.update(f(90));return h.update(f(180,2,{valid:false})).cap===90});
 await test('précision insuffisante et mesure ancienne',()=>{const h=createHeading();h.update(f(90,5));return h.update(f(180,6,{accuracy:50})).cap===90&&h.update(f(180,4)).cap===90});
 await test('cap inconnu au départ',()=>createHeading().update(f(null)).cap===null);
 await test('verrouillage demandé après plein écran',async()=>{const calls=[],doc={documentElement:{requestFullscreen:async()=>calls.push('fullscreen')}},o={lock:async mode=>calls.push(mode)};return (await lockPortrait(doc,o)).locked&&calls.join(',')==='fullscreen,portrait-primary'});
 await test('API absente ou refusée jamais présentée comme verrouillée',async()=>!(await lockPortrait({},null)).locked&&!(await lockPortrait({fullscreenElement:{}},{lock:async()=>{throw Error()}})).locked);
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
