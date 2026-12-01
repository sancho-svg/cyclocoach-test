import {tests as previous,browserSmoke} from './h6g3g52-tests.mjs';
export {browserSmoke};
import {detectClimbs,safeClimbs} from './h6g3g53a-climbs.mjs';
import {offset} from './h6g3g1-routes.mjs';
import {band} from './h6g3g2-profile.mjs';
const start=Date.UTC(2026,11,3,9),base={lat:49,lon:0};
function fixture(grades){let p={...base,ele:100};return {segments:grades.map((g,i)=>{const a=p,b={...offset(base,0,(i+1)*100),ele:p.ele+(g??0)};p=b;return {a,b,path:[a,b],grade:g,band:band(g),metres:100,kmStart:i/10,kmEnd:(i+1)/10,start:start+i*30000,end:start+(i+1)*30000};})};}
const near=(a,b)=>Math.abs(a-b)<1e-7;
export async function tests(){const old=await previous(),details=[...old.details];const check=(nom,fn)=>{try{if(!fn())throw Error('Résultat inattendu');details.push({nom,ok:true});}catch(e){details.push({nom,ok:false,erreur:e.message});}};
check('Montée de 300 m, D+ 15 m, bornes inclusives',()=>{const [c]=detectClimbs(fixture([3,5,7]));return c.metres===300&&c.gain===15&&c.mean===5&&c.maxGrade===7&&c.altEnd===115;});
check('Côte trop courte non détectée',()=>!detectClimbs(fixture([10,10])).length);
check('D+ insuffisant non détecté',()=>!detectClimbs(fixture([4,4,4])).length);
check('Pente moyenne insuffisante malgré le D+',()=>!detectClimbs(fixture(Array(15).fill(1))).length);
check('Pente douce incluse, cadence par pente conservée',()=>{const [c]=detectClimbs(fixture([1,6,8]));return c.cadence.map(x=>x.cadence).join(',')==='93–96,89–91,89'&&c.cadence.reduce((n,x)=>n+x.metres,0)===300;});
check('Plat, descente et pente inconnue séparent les montées',()=>[0,-3,null].every(g=>{const c=detectClimbs(fixture([5,5,5,g,6,6,6]));return c.length===2&&near(c[0].kmEnd,.3)&&near(c[1].kmStart,.4);}));
check('Altitude manquante non inventée',()=>{const p=fixture([5,5,5]);p.segments[1].b={...p.segments[1].b,ele:null};return !detectClimbs(p).length;});
check('Discontinuité kilométrique ou géographique non raccordée',()=>{const p=fixture([5,5,5]),q=fixture([5,5,5]);p.segments[1].kmStart+=.01;q.segments[1].a={...q.segments[1].a,lat:48};return !detectClimbs(p).length&&!detectClimbs(q).length;});
check('Heures et altitudes exactes, sommet en fin de parcours',()=>{const c=detectClimbs(fixture([-3,5,5,5]))[0];return c.start===start+30000&&c.end===start+120000&&c.altStart===97&&c.altEnd===112&&near(c.kmEnd,.4);});
check('Sens inverse descendant sans montée fictive',()=>!detectClimbs(fixture([-7,-5,-3])).length);
check('Profil non modifié et diagnostic sans coordonnées',()=>{const p=fixture([3,5,7]),before=JSON.stringify(p),c=detectClimbs(p),s=JSON.stringify(safeClimbs(c));return JSON.stringify(p)===before&&!/"(?:lat|lon|path|a|b)"/.test(s)&&safeClimbs(c)[0].penteMaxPortion===7;});
check('Profil vide ou non documenté : aucune montée',()=>!detectClimbs(null).length&&!detectClimbs(fixture([null,null,null])).length);
const reussis=details.filter(x=>x.ok).length;return {...old,version:'H6-G3G5.3.A',tests:details.length,reussis,echecs:details.length-reussis,details};}
