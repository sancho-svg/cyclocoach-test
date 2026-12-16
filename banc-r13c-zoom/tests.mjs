import {createZoom,MIN,MAX,DEFAULT} from './zoom.mjs';
import {runRenderTests} from '../banc-r13b-affichage-local/tests.mjs';
import {makeCamera} from '../banc-r12z-camera/camera.mjs';
export function runAll(){
 const checks=[...runRenderTests().checks],test=(name,fn)=>{let ok=false;try{ok=fn()===true}catch{}checks.push({name,ok})},near=(a,b)=>Math.abs(a-b)<1e-8;
 test('zoom et dézoom réversibles',()=>{const z=createZoom();return z.increase()>DEFAULT&&near(z.decrease(),DEFAULT)});
 test('limites bornées',()=>{const z=createZoom();for(let i=0;i<30;i++)z.increase();if(z.scale!==MAX)return false;for(let i=0;i<30;i++)z.decrease();return z.scale===MIN});
 test('pincement écarter ou rapprocher',()=>{const z=createZoom();z.begin(100);return near(z.move(200),1.4)&&near(z.move(50),.35)});
 test('rotation à distance constante ne modifie pas le zoom',()=>{const z=createZoom();z.begin(100);return z.move(100)===DEFAULT});
 test('annulation du geste',()=>{const z=createZoom();z.begin(100);z.end();return z.move(200)===DEFAULT});
 test('distance invalide ignorée',()=>{const z=createZoom();z.begin(0);z.move(100);z.begin(100);return z.move(NaN)===DEFAULT});
 test('zoom conserve ancrage et sens avant sur tous caps',()=>{const z=createZoom();for(const cap of [0,90,180,270,359]){const a=makeCamera({cap,width:300,height:500,pixelsPerMetre:z.scale}),t=cap*Math.PI/180;z.increase();const b=makeCamera({cap,width:300,height:500,pixelsPerMetre:z.scale}),p=b.project(20*Math.sin(t),20*Math.cos(t));if(!near(a.anchor.x,b.anchor.x)||!near(a.anchor.y,b.anchor.y)||!near(p.x,b.anchor.x)||p.y>=b.anchor.y||b.arrowRotation!==0)return false}return true});
 test('niveau sélectionné indépendant des changements de cap',()=>{const z=createZoom(),v=z.increase();for(const cap of [90,180,270])makeCamera({cap,width:300,height:500,pixelsPerMetre:z.scale});return z.scale===v});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
