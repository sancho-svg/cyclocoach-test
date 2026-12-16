import {screenScene,paintScene} from '../banc-r13b-affichage-local/render.mjs';
export function paintWithRoads(svg,frame){
 const scene=screenScene(frame);paintScene(svg,scene);
 const lines=frame?.roadLines,valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
 const ok=scene.arrow&&Array.isArray(lines)&&lines.length<=20000&&lines.every(l=>Array.isArray(l)&&l.length===2&&l.every(valid));
 const path=ok?lines.map(l=>'M '+l[0].x.toFixed(2)+' '+l[0].y.toFixed(2)+' L '+l[1].x.toFixed(2)+' '+l[1].y.toFixed(2)).join(' '):'';
 svg.querySelector('#roads').setAttribute('d',path);return scene;
}
