import {tests as oldTests} from './h6g3g6c23-tests.mjs';
import {VERSION,mapKey,saveLocalMap,readLocalMap,removeLocalMap,permissionState,buttons,autoAllowed,MAP_CACHE,APP_CACHE} from './h6g3g6c24-offline.mjs';
const base='https://example.test/h5d810/h6g3g6c24.html',m={origin:{lat:49,lon:0},edges:[{a:[0,0],b:[0,-1000]}]},m2={...m,origin:{lat:48,lon:1}},data={elements:[{type:'way',id:1,tags:{highway:'residential'},geometry:[{lat:49,lon:0},{lat:49.001,lon:0}]}]};
function memory(){const maps=new Map();return {maps,async open(n){if(!maps.has(n))maps.set(n,new Map());const a=maps.get(n);return {async put(k,r){a.set(k,await r.text());},async match(k){return a.has(k)?new Response(a.get(k)):undefined;},async delete(k){return a.delete(k);}};}};}
export async function tests(){const old=await oldTests(),details=[...old.details];async function check(nom,f){try{if(!await f())throw Error('Résultat inattendu');details.push({nom,ok:true});}catch(e){details.push({nom,ok:false,erreur:e.message});}}
await check('Carte locale : caches séparés',()=>MAP_CACHE!==APP_CACHE);
await check('Carte locale : clé stable',()=>mapKey(m,base)===mapKey(m,base));
await check('Carte locale : zones séparées',()=>mapKey(m,base)!==mapKey(m2,base));
await check('Carte locale : absence explicite',async()=>await readLocalMap(m,base,memory())===null);
await check('Carte locale : sauvegarde et restauration',async()=>{const c=memory();await saveLocalMap(m,data,base,c);return (await readLocalMap(m,base,c)).decoded.roads.length===1;});
await check('Carte locale : autre zone non réutilisée',async()=>{const c=memory();await saveLocalMap(m,data,base,c);return await readLocalMap(m2,base,c)===null;});
await check('Carte locale : carte invalide rejetée sans écraser',async()=>{const c=memory();await saveLocalMap(m,data,base,c);try{await saveLocalMap(m,{elements:[]},base,c);return false;}catch{return (await readLocalMap(m,base,c)).decoded.roads.length===1;}});
await check('Carte locale : suppression ciblée',async()=>{const c=memory();await saveLocalMap(m,data,base,c);await saveLocalMap(m2,data,base,c);return await removeLocalMap(m,base,c)&&await readLocalMap(m,base,c)===null&&!!await readLocalMap(m2,base,c);});
await check('Carte locale : erreur quota propagée',async()=>{try{await saveLocalMap(m,data,base,{open:async()=>({put:async()=>{throw Error('quota');}})});return false;}catch(e){return e.message==='quota';}});
await check('Carte locale : contenu corrompu refusé',async()=>{const c=memory();await (await c.open(MAP_CACHE)).put(mapKey(m,base),new Response('{}'));try{await readLocalMap(m,base,c);return false;}catch{return true;}});
await check('GPS automatique : permission déjà accordée',()=>autoAllowed('granted',true));
await check('GPS automatique : pas de demande spontanée',()=>!autoAllowed('prompt',true));
await check('GPS automatique : refus respecté',()=>!autoAllowed('denied',true));
await check('GPS automatique : page masquée',()=>!autoAllowed('granted',false));
await check('GPS automatique : désactivation respectée',()=>!autoAllowed('granted',true,false));
await check('GPS automatique : API permissions absente',async()=>await permissionState({})==='inconnue');
await check('GPS automatique : lecture autorisation',async()=>await permissionState({permissions:{query:async()=>({state:'granted'})}})==='granted');
await check('GPS boutons : actif',()=>buttons(true).startDisabled&&!buttons(true).stopDisabled);
await check('GPS boutons : arrêté',()=>!buttons(false).startDisabled&&buttons(false).stopDisabled);
await check('GPS boutons : indisponible',()=>buttons(false,false).startDisabled&&buttons(false,false).stopDisabled);
const reussis=details.filter(x=>x.ok).length;return {...old,version:VERSION,tests:details.length,reussis,echecs:details.length-reussis,details};}
